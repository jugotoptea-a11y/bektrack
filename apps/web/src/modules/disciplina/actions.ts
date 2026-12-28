'use server';
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { fechaYmdBogota, parseFechaBogota } from '@/lib/fechas';
import { normalizarHora24 } from '@/modules/solicitudes-staff/queries';
import { requireModule } from '@/lib/guards';
import { obtenerPeriodoActivo } from '@/lib/periodo';
import {
  MAX_BYTES_ARCHIVO,
  MIMES_PERMITIDOS_SOPORTE,
  eliminarObjetoR2,
  r2Configurado,
  sanitizarNombreArchivo,
  subirObjetoR2,
  verificarMagicBytes,
} from '@/lib/r2';
import {
  MAX_BYTES_DISCIPLINA,
  obtenerUsoDisciplinaR2,
  reservarCuotaR2,
  CuotaR2ExcedidaError,
} from '@/lib/r2-quota';
import { detalleEvento } from '@/modules/asistencia/queries';
import {
  WHERE_ACTA_EMITIDA_ACTIVA,
  asegurarExtensionPdf,
  calcularVersionActa,
} from './reglas';

const RUTA = '/dashboard/disciplina';
const RUTA_CRM = '/dashboard/crm';
const FECHA_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

async function soloAdminDisciplina() {
  const usuario = await requireModule('disciplina');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A puede realizar esta acción disciplinaria.');
  }
  return usuario;
}

async function bloquearActas(
  tx: Prisma.TransactionClient,
  becarioId: string,
  periodoId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acta:${becarioId}:${periodoId}`}))`;
}

class LlamadoVinculadoError extends Error {
  constructor() {
    super('Revoca primero el acta emitida vinculada a este llamado.');
  }
}

class EmisionActaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'EmisionActaError';
  }
}

async function comprobarLlamadosLibres(
  tx: Prisma.TransactionClient,
  where: Prisma.LlamadoAtencionWhereInput,
) {
  const vinculo = await tx.actaLlamado.findFirst({
    where: { llamado: where, acta: WHERE_ACTA_EMITIDA_ACTIVA },
    select: { id: true },
  });
  if (vinculo) throw new LlamadoVinculadoError();
}

async function reconciliarActasEnTx(
  tx: Prisma.TransactionClient,
  becarioId: string,
  periodoId: string,
  motivoAnulacion = 'Disminuyó el número de llamados vigentes libres.',
) {
  await bloquearActas(tx, becarioId, periodoId);
  const libres = await tx.llamadoAtencion.count({
    where: {
      becarioId,
      periodoId,
      estado: 'VIGENTE',
      actasVinculadas: { none: { acta: WHERE_ACTA_EMITIDA_ACTIVA } },
    },
  });
  const actas = await tx.actaCompromiso.findMany({
    where: { becarioId, periodoId },
    orderBy: { numeroCiclo: 'asc' },
    include: { _count: { select: { llamadosVinculados: true } } },
  });
  // Partición disjunta: actas FIRMADA sin filas en ActaLlamado (legacy) descuentan 3 vía cupoLegacy.
  const actasLegacyFirmadas = actas.filter(
    (a) =>
      a.estado === 'FIRMADA' &&
      !a.revocadaEn &&
      (a._count?.llamadosVinculados ?? 0) === 0,
  );
  const requeridos = Math.floor(
    Math.max(0, libres - actasLegacyFirmadas.length * 3) / 3,
  );
  const borradores = actas.filter(
    (a) =>
      !a.emitidaEn &&
      !a.archivoStorageKey &&
      !a.revocadaEn &&
      a.estado !== 'FIRMADA',
  );
  const pendientes = borradores.filter((a) => a.estado === 'PENDIENTE');
  const anulados = borradores.filter((a) => a.estado === 'ANULADA');
  for (const a of pendientes
    .slice()
    .reverse()
    .slice(0, Math.max(0, pendientes.length - requeridos))) {
    await tx.actaCompromiso.update({
      where: { id: a.id },
      data: {
        estado: 'ANULADA',
        visibleBecario: false,
        motivoAnulacion,
        anuladaEn: new Date(),
      },
    });
  }
  let faltan = requeridos - pendientes.length;
  for (const a of anulados) {
    if (faltan <= 0) break;
    await tx.actaCompromiso.update({
      where: { id: a.id },
      data: {
        estado: 'PENDIENTE',
        visibleBecario: false,
        motivoAnulacion: null,
        anuladaEn: null,
      },
    });
    faltan--;
  }
  let ciclo = Math.max(0, ...actas.map((a) => a.numeroCiclo));
  while (faltan-- > 0) {
    await tx.actaCompromiso.create({
      data: {
        becarioId,
        periodoId,
        numeroCiclo: ++ciclo,
        estado: 'PENDIENTE',
        visibleBecario: false,
      },
    });
  }
}

function extensionPorMime(mime: string): string {
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export async function radicarExcusa(
  _prev: string | undefined,
  formData: FormData,
) {
  const usuario = await requireModule('disciplina');
  if (usuario.rol !== 'BECARIO') {
    return 'Solo los becarios pueden radicar excusas desde este formulario.';
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: usuario.id },
    select: { id: true },
  });
  if (!becario) return 'No se encontró tu ficha de becario.';

  const motivo = String(formData.get('motivo') ?? '').trim();
  if (motivo.length < 10) {
    return 'Describe el motivo de la excusa (mínimo 10 caracteres).';
  }

  const eventoIdRaw = String(formData.get('eventoId') ?? '').trim() || null;
  const jornadaStaffIdRaw =
    String(formData.get('jornadaStaffId') ?? '').trim() || null;
  if (eventoIdRaw && jornadaStaffIdRaw) {
    return 'Selecciona solo una reunión o una jornada Staff, no ambas.';
  }
  if (eventoIdRaw) {
    const eventoValido = await db.evento.findFirst({
      where: {
        id: eventoIdRaw,
        estado: 'ACTIVA',
        OR: [
          { convocados: { none: {} }, criterioConvocatoria: null },
          { convocados: { some: { becarioId: becario.id } } },
        ],
      },
      select: { id: true },
    });
    if (!eventoValido) {
      return 'La reunión seleccionada no existe o no estás convocado en ella.';
    }
  }
  if (jornadaStaffIdRaw) {
    const jornadaValida = await db.solicitudStaffJornada.findFirst({
      where: {
        id: jornadaStaffIdRaw,
        solicitud: { estado: 'APROBADA' },
        becarios: { some: { becarioId: becario.id } },
      },
      select: { id: true },
    });
    if (!jornadaValida) {
      return 'La jornada Staff seleccionada no existe o no estás asignado a ella.';
    }
  }

  const archivo = formData.get('soporte');
  if (!(archivo instanceof File) || archivo.size === 0) {
    return 'Debes adjuntar un archivo de soporte (PDF o imagen).';
  }
  if (archivo.size > MAX_BYTES_ARCHIVO) {
    return 'El archivo supera el límite máximo de 3 MB.';
  }
  if (
    !MIMES_PERMITIDOS_SOPORTE.includes(
      archivo.type as (typeof MIMES_PERMITIDOS_SOPORTE)[number],
    )
  ) {
    return 'Formato no permitido. Usa PDF, JPG, PNG o WEBP.';
  }

  const buffer = Buffer.from(await archivo.arrayBuffer());
  if (!verificarMagicBytes(buffer, archivo.type)) {
    return 'El contenido del archivo no coincide con su formato declarado.';
  }

  // Pre-chequeo rápido (no atómico) de la partición compartida de Disciplina (Excusa + Acta).
  const bytesUsados = await obtenerUsoDisciplinaR2(db);
  if (bytesUsados + archivo.size > MAX_BYTES_DISCIPLINA) {
    return 'Se alcanzó el límite de almacenamiento seguro para archivos de Disciplina (2 GB). Contacta a Directiva OP-A.';
  }

  const periodo = await obtenerPeriodoActivo();
  const ext = extensionPorMime(archivo.type);
  const storageKey = `excusas/${periodo.codigo}/${becario.id}/${crypto.randomUUID()}.${ext}`;
  const nombreSeguro =
    sanitizarNombreArchivo(archivo.name, 120) || `soporte.${ext}`;

  try {
    await subirObjetoR2(storageKey, buffer, archivo.type);
  } catch (err) {
    return err instanceof Error
      ? err.message
      : 'No se pudo subir el soporte a Cloudflare R2.';
  }

  try {
    await db.$transaction(async (tx) => {
      // Reserva atómica de cuota (pg_advisory_xact_lock) antes de insertar.
      await reservarCuotaR2(tx, 'EXCUSA', archivo.size);
      await tx.excusa.create({
        data: {
          becarioId: becario.id,
          periodoId: periodo.id,
          eventoId: eventoIdRaw,
          jornadaStaffId: jornadaStaffIdRaw,
          motivo,
          estado: 'PENDIENTE',
          soporteNombre: nombreSeguro || `soporte.${ext}`,
          soporteMime: archivo.type,
          soporteTamano: archivo.size,
          soporteStorageKey: storageKey,
        },
      });
    });
  } catch (err) {
    await eliminarObjetoR2(storageKey);
    if (err instanceof CuotaR2ExcedidaError) return err.message;
    throw err;
  }

  revalidatePath(RUTA);
  return 'Excusa radicada correctamente. Queda pendiente de revisión por Directiva OP-A.';
}

export async function revisarExcusa(
  excusaId: string,
  decision: 'APROBADA' | 'RECHAZADA',
  observacion?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const excusa = await db.excusa.findUnique({ where: { id: excusaId } });
  if (!excusa) return { ok: false, mensaje: 'Excusa no encontrada.' };

  const resuelta = await db
    .$transaction(async (tx) => {
      if (decision === 'APROBADA') {
        await bloquearActas(tx, excusa.becarioId, excusa.periodoId);
        if (excusa.eventoId || excusa.jornadaStaffId) {
          await comprobarLlamadosLibres(tx, {
            becarioId: excusa.becarioId,
            periodoId: excusa.periodoId,
            estado: 'VIGENTE',
            ...(excusa.eventoId
              ? { eventoId: excusa.eventoId }
              : { jornadaStaffId: excusa.jornadaStaffId }),
          });
        }
      }
      const updated = await tx.excusa.updateMany({
        where: { id: excusaId, estado: 'PENDIENTE' },
        data: {
          estado: decision,
          observacionAdmin: observacion?.trim() || null,
          revisadoPorId: admin.id,
          revisadoEn: new Date(),
        },
      });
      if (updated.count === 0) return false;

      if (
        decision === 'APROBADA' &&
        (excusa.eventoId || excusa.jornadaStaffId)
      ) {
        await tx.llamadoAtencion.updateMany({
          where: {
            becarioId: excusa.becarioId,
            periodoId: excusa.periodoId,
            estado: 'VIGENTE',
            ...(excusa.eventoId
              ? { eventoId: excusa.eventoId }
              : { jornadaStaffId: excusa.jornadaStaffId }),
          },
          data: {
            estado: 'ANULADO',
            excusaId: excusa.id,
            motivoAnulacion: 'Excusa aprobada por Directiva OP-A',
            anuladoPorId: admin.id,
            anuladoEn: new Date(),
          },
        });
        await reconciliarActasEnTx(
          tx,
          excusa.becarioId,
          excusa.periodoId,
          'Excusa aprobada retroactivamente por Directiva OP-A',
        );
      }
      return true;
    })
    .catch((error: unknown) => {
      if (error instanceof LlamadoVinculadoError) return error;
      throw error;
    });

  if (resuelta instanceof LlamadoVinculadoError) {
    return { ok: false, mensaje: resuelta.message };
  }
  if (!resuelta) {
    return { ok: false, mensaje: 'Esta excusa ya fue revisada anteriormente.' };
  }

  revalidatePath(RUTA);
  return {
    ok: true,
    mensaje:
      decision === 'APROBADA'
        ? 'Excusa aprobada (llamado y acta recalculados automáticamente).'
        : 'Excusa rechazada.',
  };
}

export async function cerrarAsistenciaYEmitirLlamados(
  eventoId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  await soloAdminDisciplina();
  const detalle = await detalleEvento(eventoId);
  if (!detalle) return { ok: false, mensaje: 'Reunión no encontrada.' };
  if (detalle.evento.estado === 'CANCELADA') {
    return {
      ok: false,
      mensaje: 'No se emiten llamados para reuniones canceladas.',
    };
  }

  const periodo = detalle.evento.periodoId
    ? { id: detalle.evento.periodoId }
    : await obtenerPeriodoActivo();

  const ausentes = detalle.filas.filter((f) => f.estado === 'AUSENTE');
  if (ausentes.length === 0) {
    return { ok: true, mensaje: 'No hay convocados ausentes en esta reunión.' };
  }

  let creados = 0;
  await db.$transaction(
    async (tx) => {
      const excusasAprobadas = await tx.excusa.findMany({
        where: {
          eventoId,
          estado: 'APROBADA',
          becarioId: { in: ausentes.map((a) => a.becarioId) },
        },
        select: { becarioId: true },
      });
      const setExcusados = new Set(excusasAprobadas.map((e) => e.becarioId));

      for (const a of ausentes) {
        if (setExcusados.has(a.becarioId)) continue;
        const yaExiste = await tx.llamadoAtencion.findUnique({
          where: {
            becarioId_eventoId: { becarioId: a.becarioId, eventoId },
          },
          select: { id: true },
        });
        if (yaExiste) continue;

        try {
          await tx.llamadoAtencion.create({
            data: {
              becarioId: a.becarioId,
              periodoId: periodo.id,
              eventoId,
              motivo: `Inasistencia a reunión: ${detalle.evento.nombre}`,
              estado: 'VIGENTE',
            },
          });
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === 'P2002'
          ) {
            continue;
          }
          throw e;
        }
        creados += 1;
        await reconciliarActasEnTx(tx, a.becarioId, periodo.id);
      }
    },
    { timeout: 20_000 },
  );

  revalidatePath(RUTA);
  revalidatePath(`/dashboard/eventos/${eventoId}`);
  return {
    ok: true,
    mensaje: `Asistencia cerrada: se emitieron ${creados} llamado(s) de atención.`,
  };
}

/** Directiva confirma las ausencias de una jornada de Staff asignada. */
export async function cerrarJornadaStaff(
  _prev: string | undefined,
  form: FormData,
): Promise<string> {
  await soloAdminDisciplina();
  const jornadaId = String(form.get('jornadaId') ?? '');
  const ausentes = [...new Set(form.getAll('ausentes').map(String))];
  const jornada = await db.solicitudStaffJornada.findUnique({
    where: { id: jornadaId },
    include: {
      solicitud: true,
      becarios: { select: { becarioId: true } },
    },
  });
  if (!jornada || jornada.solicitud.estado !== 'APROBADA') {
    return 'La jornada no existe o la solicitud no está aprobada.';
  }
  const fin = fechaYmdBogota(jornada.fecha);
  const horaFin24 = normalizarHora24(jornada.horaFin);
  if (!horaFin24) {
    return 'La hora de finalización de la jornada no es válida.';
  }
  const finIso = parseFechaBogota(`${fin}T${horaFin24}`);
  if (Number.isNaN(finIso.getTime()) || finIso > new Date()) {
    return 'Solo se puede cerrar una jornada que ya terminó.';
  }
  const asignados = new Set(jornada.becarios.map((b) => b.becarioId));
  if (ausentes.some((id) => !asignados.has(id))) {
    return 'Hay becarios que no pertenecen a la jornada.';
  }
  const periodo = jornada.solicitud.periodoId
    ? { id: jornada.solicitud.periodoId }
    : await obtenerPeriodoActivo();
  let creados = 0;
  await db.$transaction(
    async (tx) => {
      const excusas = await tx.excusa.findMany({
        where: {
          jornadaStaffId: jornadaId,
          estado: 'APROBADA',
          becarioId: { in: ausentes },
        },
        select: { becarioId: true },
      });
      const excusados = new Set(excusas.map((e) => e.becarioId));
      for (const becarioId of ausentes) {
        if (excusados.has(becarioId)) continue;
        const existente = await tx.llamadoAtencion.findFirst({
          where: { becarioId, jornadaStaffId: jornadaId },
          select: { id: true },
        });
        if (existente) continue;
        try {
          await tx.llamadoAtencion.create({
            data: {
              becarioId,
              jornadaStaffId: jornadaId,
              periodoId: periodo.id,
              motivo: `Inasistencia a apoyo Staff: ${jornada.solicitud.nombreEvento}`,
            },
          });
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === 'P2002'
          ) {
            continue;
          }
          throw e;
        }
        creados++;
        await reconciliarActasEnTx(tx, becarioId, periodo.id);
      }
    },
    { timeout: 20_000 },
  );
  revalidatePath(RUTA);
  revalidatePath('/dashboard/solicitudes-staff');
  return `Se emitieron ${creados} llamado(s) de atención.`;
}

const LlamadoManualSchema = z.object({
  becarioId: z.string().min(1, 'Selecciona un becario.'),
  motivo: z.string().trim().min(5, 'Describe el motivo del llamado.'),
});

export async function emitirLlamadoManual(
  _prev: string | undefined,
  formData: FormData,
) {
  await soloAdminDisciplina();
  const parsed = LlamadoManualSchema.safeParse({
    becarioId: formData.get('becarioId') ?? '',
    motivo: formData.get('motivo') ?? '',
  });
  if (!parsed.success) {
    return parsed.error.issues[0]?.message ?? 'Datos inválidos.';
  }

  const periodo = await obtenerPeriodoActivo();
  const creado = await db.$transaction(async (tx) => {
    const becarioActivo = await tx.becario.findFirst({
      where: { id: parsed.data.becarioId, usuario: { activo: true } },
      select: { id: true },
    });
    if (!becarioActivo) return false;
    await tx.llamadoAtencion.create({
      data: {
        becarioId: parsed.data.becarioId,
        periodoId: periodo.id,
        motivo: parsed.data.motivo,
        estado: 'VIGENTE',
      },
    });
    await reconciliarActasEnTx(tx, parsed.data.becarioId, periodo.id);
    return true;
  });

  if (!creado) {
    return 'El becario seleccionado no existe o no está activo.';
  }

  revalidatePath(RUTA);
  return 'Llamado de atención emitido y actas evaluadas.';
}

export async function levantarLlamado(
  llamadoId: string,
  motivoAnulacion: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const motivo = motivoAnulacion.trim();
  if (motivo.length < 3) {
    return { ok: false, mensaje: 'Indica el motivo para levantar el llamado.' };
  }

  const llamado = await db.llamadoAtencion.findUnique({
    where: { id: llamadoId },
  });
  if (!llamado) return { ok: false, mensaje: 'Llamado no encontrado.' };

  const levantado = await db
    .$transaction(async (tx) => {
      await bloquearActas(tx, llamado.becarioId, llamado.periodoId);
      await comprobarLlamadosLibres(tx, { id: llamadoId, estado: 'VIGENTE' });
      const updated = await tx.llamadoAtencion.updateMany({
        where: { id: llamadoId, estado: 'VIGENTE' },
        data: {
          estado: 'ANULADO',
          motivoAnulacion: motivo,
          anuladoPorId: admin.id,
          anuladoEn: new Date(),
        },
      });
      if (updated.count === 0) return false;
      await reconciliarActasEnTx(
        tx,
        llamado.becarioId,
        llamado.periodoId,
        `Llamado levantado por Directiva OP-A: ${motivo}`,
      );
      return true;
    })
    .catch((error: unknown) => {
      if (error instanceof LlamadoVinculadoError) return error;
      throw error;
    });

  if (levantado instanceof LlamadoVinculadoError) {
    return { ok: false, mensaje: levantado.message };
  }
  if (!levantado) {
    return { ok: false, mensaje: 'Este llamado ya fue anulado anteriormente.' };
  }

  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Llamado levantado y actas recalculadas.' };
}

/**
 * Directiva OP-A carga el PDF del acta en R2 (máx. 3 MB), vincula exactamente 3 llamados vigentes libres,
 * fija la fecha y define si el acta queda visible para el becario.
 * También permite editar un acta emitida que esté oculta al becario (`visibleBecario === false`).
 */
export async function emitirActaCompromiso(
  formData: FormData,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();

  const actaId = String(formData.get('actaId') ?? '').trim();
  const fechaGeneracionStr = String(formData.get('fechaGeneracion') ?? '').trim();
  const llamadoIdsRaw = formData
    .getAll('llamadoIds')
    .map((v) => String(v).trim())
    .filter(Boolean);
  const llamadoIds = [...new Set(llamadoIdsRaw)];
  const visibleRaw = String(formData.get('visibleBecario') ?? '').toLowerCase();
  const visibleBecario =
    visibleRaw === 'true' || visibleRaw === 'on' || visibleRaw === '1';

  if (!actaId) {
    return { ok: false, mensaje: 'Acta inválida.' };
  }
  if (!FECHA_YMD_REGEX.test(fechaGeneracionStr)) {
    return { ok: false, mensaje: 'La fecha de emisión debe tener formato YYYY-MM-DD.' };
  }
  const fecha = parseFechaBogota(fechaGeneracionStr);
  if (Number.isNaN(fecha.getTime())) {
    return { ok: false, mensaje: 'La fecha de emisión es inválida.' };
  }
  if (llamadoIdsRaw.length !== 3 || llamadoIds.length !== 3) {
    return {
      ok: false,
      mensaje: 'Debes seleccionar exactamente 3 llamados vigentes distintos.',
    };
  }

  const archivoRaw = formData.get('archivo');
  const archivo =
    archivoRaw instanceof File && archivoRaw.size > 0 ? archivoRaw : null;

  // Pre-validación previa a cualquier subida a Cloudflare R2.
  const actaPre = await db.actaCompromiso.findUnique({
    where: { id: actaId },
    include: { periodo: { select: { codigo: true } } },
  });
  if (!actaPre) {
    return { ok: false, mensaje: 'Acta no encontrada.' };
  }
  if (actaPre.estado !== 'PENDIENTE' || actaPre.revocadaEn) {
    return {
      ok: false,
      mensaje: 'Solo se pueden emitir o actualizar actas vigentes en estado PENDIENTE.',
    };
  }
  if (actaPre.visibleBecario) {
    return {
      ok: false,
      mensaje:
        'Oculta el acta al becario antes de modificar el PDF o los llamados vinculados.',
    };
  }
  if (!archivo && !actaPre.archivoStorageKey) {
    return { ok: false, mensaje: 'Debes adjuntar el archivo PDF del acta.' };
  }

  const llamadosPre = await db.llamadoAtencion.findMany({
    where: {
      id: { in: llamadoIds },
      becarioId: actaPre.becarioId,
      periodoId: actaPre.periodoId,
      estado: 'VIGENTE',
      actasVinculadas: {
        none: {
          actaId: { not: actaPre.id },
          acta: WHERE_ACTA_EMITIDA_ACTIVA,
        },
      },
    },
    select: { id: true },
  });
  if (llamadosPre.length !== 3) {
    return {
      ok: false,
      mensaje:
        'Los 3 llamados deben estar vigentes, libres y pertenecer al mismo becario y periodo.',
    };
  }

  let nuevaKey: string | null = null;
  let nuevoNombre: string | null = null;

  if (archivo) {
    if (!r2Configurado()) {
      return {
        ok: false,
        mensaje:
          'Cloudflare R2 no está configurado. Define las credenciales R2 en el servidor.',
      };
    }
    if (archivo.size > MAX_BYTES_ARCHIVO) {
      return { ok: false, mensaje: 'El archivo PDF supera el límite máximo de 3 MB.' };
    }
    if (archivo.type !== 'application/pdf') {
      return { ok: false, mensaje: 'Solo se permiten archivos en formato PDF.' };
    }
    const buffer = Buffer.from(await archivo.arrayBuffer());
    if (!verificarMagicBytes(buffer, 'application/pdf')) {
      return {
        ok: false,
        mensaje: 'El contenido del archivo no corresponde a un PDF válido.',
      };
    }

    const deltaPre = Math.max(0, archivo.size - (actaPre.archivoTamano ?? 0));
    const bytesUsados = await obtenerUsoDisciplinaR2(db);
    if (deltaPre > 0 && bytesUsados + deltaPre > MAX_BYTES_DISCIPLINA) {
      return {
        ok: false,
        mensaje:
          'Se alcanzó el límite de almacenamiento seguro para archivos de Disciplina (2 GB). Contacta a Directiva OP-A.',
      };
    }

    nuevaKey = `actas/${actaPre.periodo.codigo}/${actaPre.becarioId}/${crypto.randomUUID()}.pdf`;
    nuevoNombre = asegurarExtensionPdf(
      archivo.name,
      `acta-ciclo-${actaPre.numeroCiclo}`,
    );

    try {
      await subirObjetoR2(nuevaKey, buffer, 'application/pdf');
    } catch (err) {
      return {
        ok: false,
        mensaje:
          err instanceof Error
            ? err.message
            : 'No se pudo subir el PDF del acta a Cloudflare R2.',
      };
    }
  }

  let anteriorKey: string | null = null;

  try {
    await db.$transaction(
      async (tx) => {
        const ref = await tx.actaCompromiso.findUnique({
          where: { id: actaId },
          select: { id: true, becarioId: true, periodoId: true },
        });
        if (!ref) throw new EmisionActaError('Acta no encontrada.');

        // Orden estricto de locks: siempre bloquearActas -> reservarCuotaR2 (anti-deadlock).
        await bloquearActas(tx, ref.becarioId, ref.periodoId);

        const actaActual = await tx.actaCompromiso.findUnique({
          where: { id: actaId },
        });
        if (!actaActual) throw new EmisionActaError('Acta no encontrada.');
        if (actaActual.estado !== 'PENDIENTE' || actaActual.revocadaEn) {
          throw new EmisionActaError(
            'Solo se pueden emitir o actualizar actas vigentes en estado PENDIENTE.',
          );
        }
        if (actaActual.visibleBecario) {
          throw new EmisionActaError(
            'Oculta el acta al becario antes de modificar el PDF o los llamados vinculados.',
          );
        }
        if (!archivo && !actaActual.archivoStorageKey) {
          throw new EmisionActaError('Debes adjuntar el archivo PDF del acta.');
        }

        const llamadosTx = await tx.llamadoAtencion.findMany({
          where: {
            id: { in: llamadoIds },
            becarioId: actaActual.becarioId,
            periodoId: actaActual.periodoId,
            estado: 'VIGENTE',
            actasVinculadas: {
              none: {
                actaId: { not: actaActual.id },
                acta: WHERE_ACTA_EMITIDA_ACTIVA,
              },
            },
          },
          select: { id: true },
        });
        if (llamadosTx.length !== 3) {
          throw new EmisionActaError(
            'Los 3 llamados deben estar vigentes, libres y pertenecer al mismo becario y periodo.',
          );
        }

        if (archivo && nuevaKey) {
          const delta = Math.max(
            0,
            archivo.size - (actaActual.archivoTamano ?? 0),
          );
          await reservarCuotaR2(tx, 'ACTA', delta);
          anteriorKey = actaActual.archivoStorageKey ?? null;
        }

        await tx.actaLlamado.deleteMany({ where: { actaId: actaActual.id } });
        await tx.actaLlamado.createMany({
          data: llamadoIds.map((llamadoId) => ({
            actaId: actaActual.id,
            llamadoId,
          })),
        });

        await tx.actaCompromiso.update({
          where: { id: actaActual.id },
          data: {
            fechaGeneracion: fecha,
            emitidaEn: actaActual.emitidaEn ?? new Date(),
            emitidaPorId: admin.id,
            visibleBecario,
            ...(archivo && nuevaKey && nuevoNombre
              ? {
                  archivoNombre: nuevoNombre,
                  archivoMime: 'application/pdf',
                  archivoTamano: archivo.size,
                  archivoStorageKey: nuevaKey,
                }
              : {}),
          },
        });

        await reconciliarActasEnTx(tx, actaActual.becarioId, actaActual.periodoId);
      },
      { timeout: 20_000 },
    );
  } catch (err) {
    if (nuevaKey) await eliminarObjetoR2(nuevaKey);
    if (err instanceof EmisionActaError || err instanceof CuotaR2ExcedidaError) {
      return { ok: false, mensaje: err.message };
    }
    throw err;
  }

  // Tras COMMIT exitoso, limpiar el PDF anterior reemplazado (best-effort).
  if (anteriorKey && anteriorKey !== nuevaKey) {
    await eliminarObjetoR2(anteriorKey);
  }

  revalidatePath(RUTA);
  revalidatePath(RUTA_CRM);
  return {
    ok: true,
    mensaje: visibleBecario
      ? 'Acta emitida y visible para el becario.'
      : 'Acta emitida correctamente (oculta para el becario).',
  };
}

export async function cambiarVisibilidadActa(
  actaId: string,
  visible: boolean,
): Promise<{ ok: boolean; mensaje: string }> {
  await soloAdminDisciplina();

  const resultado = await db.$transaction(async (tx) => {
    const ref = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      select: { id: true, becarioId: true, periodoId: true },
    });
    if (!ref) return { ok: false, mensaje: 'Acta no encontrada.' };

    await bloquearActas(tx, ref.becarioId, ref.periodoId);

    const acta = await tx.actaCompromiso.findUnique({ where: { id: actaId } });
    if (!acta || acta.estado === 'ANULADA' || acta.revocadaEn) {
      return {
        ok: false,
        mensaje: 'No se puede cambiar la visibilidad de un acta anulada o revocada.',
      };
    }
    if (visible && !acta.archivoStorageKey && acta.estado !== 'FIRMADA') {
      return {
        ok: false,
        mensaje: 'Debes cargar el PDF del acta antes de hacerla visible al becario.',
      };
    }
    if (visible && acta.estado === 'PENDIENTE' && !acta.emitidaEn) {
      return {
        ok: false,
        mensaje: 'Debes emitir el acta antes de hacerla visible al becario.',
      };
    }

    await tx.actaCompromiso.update({
      where: { id: acta.id },
      data: { visibleBecario: visible },
    });

    return {
      ok: true,
      mensaje: visible
        ? 'Acta visible para el becario.'
        : 'Acta ocultada para el becario.',
    };
  });

  if (resultado.ok) {
    revalidatePath(RUTA);
  }
  return resultado;
}

export async function firmarActaBecario(
  actaId: string,
  aceptacion: boolean,
  versionDocumento: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('disciplina');
  if (usuario.rol !== 'BECARIO') {
    return {
      ok: false,
      mensaje: 'Solo el becario titular puede firmar el acta desde este flujo.',
    };
  }
  if (aceptacion !== true) {
    return {
      ok: false,
      mensaje: 'Debes confirmar que leíste y aceptas el acta de compromiso.',
    };
  }
  const versionLimpia = versionDocumento.trim();
  if (!versionLimpia) {
    return {
      ok: false,
      mensaje: 'No se pudo verificar la versión del documento. Recarga la página.',
    };
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: usuario.id },
    select: { id: true },
  });
  if (!becario) {
    return { ok: false, mensaje: 'No se encontró tu ficha de becario.' };
  }

  const resultado = await db.$transaction(async (tx) => {
    const ref = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      select: { id: true, becarioId: true, periodoId: true },
    });
    if (!ref || ref.becarioId !== becario.id) {
      return { ok: false, mensaje: 'No autorizado para firmar esta acta.' };
    }

    await bloquearActas(tx, ref.becarioId, ref.periodoId);

    const actaActual = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      include: { periodo: { select: { visibleBecario: true } } },
    });
    if (!actaActual || actaActual.becarioId !== becario.id) {
      return { ok: false, mensaje: 'No autorizado para firmar esta acta.' };
    }
    if (actaActual.estado === 'FIRMADA' && !actaActual.revocadaEn) {
      return { ok: false, mensaje: 'Esta acta ya fue firmada anteriormente.' };
    }
    if (
      actaActual.estado !== 'PENDIENTE' ||
      !actaActual.emitidaEn ||
      !actaActual.archivoStorageKey ||
      !actaActual.visibleBecario ||
      actaActual.revocadaEn !== null ||
      !actaActual.periodo.visibleBecario
    ) {
      return {
        ok: false,
        mensaje: 'Esta acta no está disponible para firma en este momento.',
      };
    }

    const versionActual = calcularVersionActa({
      archivoStorageKey: actaActual.archivoStorageKey,
      actualizadoEn: actaActual.actualizadoEn,
    });
    if (versionActual !== versionLimpia) {
      return {
        ok: false,
        mensaje:
          'El documento del acta cambió recientemente. Recarga la página y revísalo antes de firmar.',
      };
    }

    await tx.actaCompromiso.update({
      where: { id: actaActual.id },
      data: {
        estado: 'FIRMADA',
        firmadaEn: new Date(),
        firmadaPorId: usuario.id,
      },
    });

    return { ok: true, mensaje: 'Acta firmada digitalmente.' };
  });

  if (resultado.ok) {
    revalidatePath(RUTA);
    revalidatePath(RUTA_CRM);
  }
  return resultado;
}

export async function marcarActaFirmada(
  actaId: string,
  observaciones?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const obs = observaciones?.trim() || null;
  if (obs && obs.length > 1000) {
    return {
      ok: false,
      mensaje: 'Las observaciones no pueden superar 1000 caracteres.',
    };
  }

  const marcada = await db.$transaction(async (tx) => {
    const ref = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      select: { id: true, becarioId: true, periodoId: true },
    });
    if (!ref) return false;
    await bloquearActas(tx, ref.becarioId, ref.periodoId);
    const updated = await tx.actaCompromiso.updateMany({
      where: {
        id: actaId,
        estado: 'PENDIENTE',
        emitidaEn: { not: null },
        archivoStorageKey: { not: null },
        revocadaEn: null,
      },
      data: {
        estado: 'FIRMADA',
        firmadaEn: new Date(),
        firmadaPorId: admin.id,
        observaciones: obs,
      },
    });
    return updated.count === 1;
  });

  if (!marcada) {
    return {
      ok: false,
      mensaje:
        'Solo se pueden firmar actas emitidas con PDF, vigentes y en estado PENDIENTE.',
    };
  }

  revalidatePath(RUTA);
  revalidatePath(RUTA_CRM);
  return { ok: true, mensaje: 'Acta marcada como firmada.' };
}

export async function revocarActaCompromiso(
  actaId: string,
  motivo: string,
  recrearBorrador = false,
): Promise<{ ok: boolean; mensaje: string }> {
  await soloAdminDisciplina();
  const razon = motivo.trim();
  if (razon.length < 3 || razon.length > 1000) {
    return { ok: false, mensaje: 'Indica un motivo de 3 a 1000 caracteres.' };
  }

  const revocada = await db.$transaction(async (tx) => {
    const acta = await tx.actaCompromiso.findUnique({ where: { id: actaId } });
    if (!acta) return false;
    await bloquearActas(tx, acta.becarioId, acta.periodoId);
    const ahora = new Date();
    const cambio = await tx.actaCompromiso.updateMany({
      where: {
        id: actaId,
        revocadaEn: null,
        OR: [
          { estado: 'FIRMADA' },
          {
            estado: 'PENDIENTE',
            emitidaEn: { not: null },
            archivoStorageKey: { not: null },
          },
        ],
      },
      data: {
        estado: 'ANULADA',
        visibleBecario: false,
        revocadaEn: ahora,
        anuladaEn: ahora,
        motivoRevocacion: razon,
        motivoAnulacion: razon,
      },
    });
    if (cambio.count === 1 && recrearBorrador) {
      await reconciliarActasEnTx(tx, acta.becarioId, acta.periodoId);
    }
    return cambio.count === 1;
  });

  if (!revocada) {
    return {
      ok: false,
      mensaje: 'Solo se pueden revocar actas emitidas o firmadas vigentes.',
    };
  }

  revalidatePath(RUTA);
  revalidatePath(RUTA_CRM);
  return { ok: true, mensaje: 'Acta revocada.' };
}

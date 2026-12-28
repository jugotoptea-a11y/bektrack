'use server';
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { fechaYmdBogota, parseFechaBogota } from '@/lib/fechas';
import {
  obtenerDatosActa,
  PlantillaActaSchema,
  PlantillaActaUpdateSchema,
  SolicitudActaSchema,
} from './plantillas';
import { verificarCabeEnUnaPagina } from './acta-pdf';
import { normalizarHora24 } from '@/modules/solicitudes-staff/queries';
import { requireModule } from '@/lib/guards';
import { obtenerPeriodoActivo } from '@/lib/periodo';
import {
  MAX_BYTES_ARCHIVO,
  MIMES_PERMITIDOS_SOPORTE,
  eliminarObjetoR2,
  sanitizarNombreArchivo,
  subirObjetoR2,
  verificarMagicBytes,
} from '@/lib/r2';
import {
  MAX_BYTES_EXCUSAS,
  reservarCuotaR2,
  CuotaR2ExcedidaError,
} from '@/lib/r2-quota';
import { detalleEvento } from '@/modules/asistencia/queries';

const RUTA = '/dashboard/disciplina';

async function soloAdminDisciplina() {
  const usuario = await requireModule('disciplina');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A puede realizar esta acción disciplinaria.');
  }
  return usuario;
}

async function bloquearActas(tx: Prisma.TransactionClient, becarioId: string, periodoId: string) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acta:${becarioId}:${periodoId}`}))`;
}

class LlamadoVinculadoError extends Error {
  constructor() {
    super('Revoca primero el acta emitida vinculada a este llamado.');
  }
}

async function comprobarLlamadosLibres(tx: Prisma.TransactionClient, where: Prisma.LlamadoAtencionWhereInput) {
  const vinculo = await tx.actaLlamado.findFirst({
    where: { llamado: where, acta: { fechaGeneracion: { not: null }, revocadaEn: null } },
    select: { id: true },
  });
  if (vinculo) throw new LlamadoVinculadoError();
}

async function reconciliarActasEnTx(
  tx: Prisma.TransactionClient, becarioId: string, periodoId: string,
  motivoAnulacion = 'Disminuyó el número de llamados vigentes libres.',
) {
  await bloquearActas(tx, becarioId, periodoId);
  const libres = await tx.llamadoAtencion.count({
    where: {
      becarioId, periodoId, estado: 'VIGENTE',
      actasVinculadas: { none: { acta: { fechaGeneracion: { not: null }, revocadaEn: null } } },
    },
  });
  const requeridos = Math.floor(libres / 3);
  const actas = await tx.actaCompromiso.findMany({
    where: { becarioId, periodoId }, orderBy: { numeroCiclo: 'asc' },
  });
  const borradores = actas.filter(a => !a.fechaGeneracion && !a.revocadaEn);
  const pendientes = borradores.filter(a => a.estado === 'PENDIENTE');
  const anulados = borradores.filter(a => a.estado === 'ANULADA');
  for (const a of pendientes.slice().reverse().slice(0, Math.max(0, pendientes.length - requeridos))) {
    await tx.actaCompromiso.update({
      where: { id: a.id },
      data: { estado: 'ANULADA', motivoAnulacion, anuladaEn: new Date() },
    });
  }
  let faltan = requeridos - pendientes.length;
  for (const a of anulados) {
    if (faltan <= 0) break;
    await tx.actaCompromiso.update({
      where: { id: a.id }, data: { estado: 'PENDIENTE', motivoAnulacion: null, anuladaEn: null },
    });
    faltan--;
  }
  let ciclo = Math.max(0, ...actas.map(a => a.numeroCiclo));
  while (faltan-- > 0) {
    await tx.actaCompromiso.create({ data: { becarioId, periodoId, numeroCiclo: ++ciclo, estado: 'PENDIENTE' } });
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

  // Pre-chequeo rápido (no atómico) de la partición de excusas para evitar subir un archivo
  // cuando la cuota ya está llena. La reserva definitiva es atómica dentro de la transacción.
  const usoActual = await db.excusa.aggregate({ _sum: { soporteTamano: true } });
  const bytesUsados = usoActual._sum.soporteTamano ?? 0;
  if (bytesUsados + archivo.size > MAX_BYTES_EXCUSAS) {
    return 'Se alcanzó el límite de almacenamiento seguro para soportes de excusas (2 GB). Contacta a Directiva OP-A.';
  }

  const periodo = await obtenerPeriodoActivo();
  const ext = extensionPorMime(archivo.type);
  const storageKey = `excusas/${periodo.codigo}/${becario.id}/${crypto.randomUUID()}.${ext}`;
  const nombreSeguro = sanitizarNombreArchivo(archivo.name, 120) || `soporte.${ext}`;

  try {
    await subirObjetoR2(storageKey, buffer, archivo.type);
  } catch (err) {
    return err instanceof Error ? err.message : 'No se pudo subir el soporte a Cloudflare R2.';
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

  const resuelta = await db.$transaction(async (tx) => {
    if (decision === 'APROBADA') {
      await bloquearActas(tx, excusa.becarioId, excusa.periodoId);
      if (excusa.eventoId || excusa.jornadaStaffId) {
        await comprobarLlamadosLibres(tx, {
          becarioId: excusa.becarioId, periodoId: excusa.periodoId, estado: 'VIGENTE',
          ...(excusa.eventoId ? { eventoId: excusa.eventoId } : { jornadaStaffId: excusa.jornadaStaffId }),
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

    if (decision === 'APROBADA' && (excusa.eventoId || excusa.jornadaStaffId)) {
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
  }).catch((error: unknown) => {
    if (error instanceof LlamadoVinculadoError) return error;
    throw error;
  });

  if (resuelta instanceof LlamadoVinculadoError) return { ok: false, mensaje: resuelta.message };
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
    return { ok: false, mensaje: 'No se emiten llamados para reuniones canceladas.' };
  }

  const periodo = detalle.evento.periodoId
    ? { id: detalle.evento.periodoId }
    : await obtenerPeriodoActivo();

  const ausentes = detalle.filas.filter((f) => f.estado === 'AUSENTE');
  if (ausentes.length === 0) {
    return { ok: true, mensaje: 'No hay convocados ausentes en esta reunión.' };
  }

  let creados = 0;
  await db.$transaction(async (tx) => {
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
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          continue;
        }
        throw e;
      }
      creados += 1;
      await reconciliarActasEnTx(tx, a.becarioId, periodo.id);
    }
  }, { timeout: 20_000 });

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
  const asignados = new Set(jornada.becarios.map(b => b.becarioId));
  if (ausentes.some(id => !asignados.has(id))) return 'Hay becarios que no pertenecen a la jornada.';
  const periodo = jornada.solicitud.periodoId
    ? { id: jornada.solicitud.periodoId }
    : await obtenerPeriodoActivo();
  let creados = 0;
  await db.$transaction(async tx => {
    const excusas = await tx.excusa.findMany({
      where: { jornadaStaffId: jornadaId, estado: 'APROBADA', becarioId: { in: ausentes } },
      select: { becarioId: true },
    });
    const excusados = new Set(excusas.map(e => e.becarioId));
    for (const becarioId of ausentes) {
      if (excusados.has(becarioId)) continue;
      const existente = await tx.llamadoAtencion.findFirst({
        where: { becarioId, jornadaStaffId: jornadaId }, select: { id: true },
      });
      if (existente) continue;
      try {
        await tx.llamadoAtencion.create({ data: {
          becarioId, jornadaStaffId: jornadaId, periodoId: periodo.id,
          motivo: `Inasistencia a apoyo Staff: ${jornada.solicitud.nombreEvento}`,
        } });
      } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
          continue;
        }
        throw e;
      }
      creados++;
      await reconciliarActasEnTx(tx, becarioId, periodo.id);
    }
  }, { timeout: 20_000 });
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

  const levantado = await db.$transaction(async (tx) => {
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
  }).catch((error: unknown) => {
    if (error instanceof LlamadoVinculadoError) return error;
    throw error;
  });

  if (levantado instanceof LlamadoVinculadoError) return { ok: false, mensaje: levantado.message };
  if (!levantado) {
    return { ok: false, mensaje: 'Este llamado ya fue anulado anteriormente.' };
  }

  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Llamado levantado y actas recalculadas.' };
}

export async function marcarActaFirmada(
  actaId: string,
  observaciones?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  await soloAdminDisciplina();
  const updated = await db.actaCompromiso.updateMany({
    where: { id: actaId, estado: 'PENDIENTE', fechaGeneracion: { not: null }, revocadaEn: null },
    data: {
      estado: 'FIRMADA',
      observaciones: observaciones?.trim() || null,
    },
  });
  if (updated.count === 0) {
    return { ok: false, mensaje: 'Solo se pueden firmar actas emitidas, vigentes y en estado PENDIENTE.' };
  }
  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Acta marcada como firmada.' };
}

export async function guardarPlantillaActa(entrada: unknown, id?: string) {
  const admin = await soloAdminDisciplina();
  const parsed = id
    ? PlantillaActaUpdateSchema.safeParse(entrada)
    : PlantillaActaSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, mensaje: parsed.error.issues[0]?.message ?? 'Plantilla inválida.' };
  try {
    if (id) {
      await db.plantillaActa.update({ where: { id }, data: parsed.data });
    } else {
      await db.plantillaActa.create({ data: { ...parsed.data, creadoPorId: admin.id } });
    }
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return { ok: false, mensaje: 'Ya existe una plantilla con ese nombre.' };
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      return { ok: false, mensaje: 'Plantilla no encontrada.' };
    }
    throw error;
  }
  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Plantilla guardada.' };
}

export async function prepararActaCompromiso(entrada: unknown) {
  await soloAdminDisciplina();
  const parsed = SolicitudActaSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false as const, mensaje: 'Revisa los datos de emisión.' };
  const fecha = parseFechaBogota(parsed.data.fechaGeneracion);
  if (Number.isNaN(fecha.getTime())) return { ok: false as const, mensaje: 'La fecha de emisión es inválida.' };
  try {
    const { texto } = await obtenerDatosActa(db, parsed.data, fecha, { ignorarCuerpoFinal: true });
    return { ok: true as const, texto };
  } catch (error) {
    return { ok: false as const, mensaje: error instanceof Error ? error.message : 'No se pudo preparar el acta.' };
  }
}

export async function emitirActaCompromiso(entrada: unknown) {
  const admin = await soloAdminDisciplina();
  const parsed = SolicitudActaSchema.safeParse(entrada);
  if (!parsed.success) return { ok: false, mensaje: 'Revisa los datos de emisión.' };
  const datos = parsed.data;
  const fecha = parseFechaBogota(datos.fechaGeneracion);
  if (Number.isNaN(fecha.getTime())) return { ok: false, mensaje: 'La fecha de emisión es inválida.' };
  try {
    // Pre-validación fuera del advisory lock para no retenerlo durante I/O y CPU de pdf-lib.
    const pre = await obtenerDatosActa(db, datos, fecha);
    await verificarCabeEnUnaPagina(pre.texto, pre.nombre);

    await db.$transaction(async tx => {
      const referencia = await tx.actaCompromiso.findUnique({
        where: { id: datos.actaId }, select: { becarioId: true, periodoId: true },
      });
      if (!referencia) throw new Error('Acta no encontrada.');
      await bloquearActas(tx, referencia.becarioId, referencia.periodoId);
      const { texto, nombre, snapshot } = await obtenerDatosActa(tx, datos, fecha);
      if (texto !== pre.texto || nombre !== pre.nombre) {
        await verificarCabeEnUnaPagina(texto, nombre);
      }
      await tx.actaCompromiso.update({
        where: { id: datos.actaId },
        data: {
          plantillaId: datos.plantillaId, fechaGeneracion: fecha, emitidaEn: new Date(),
          emitidaPorId: admin.id, textoResueltoSnapshot: texto, nombreSnapshot: nombre, llamadosSnapshot: snapshot,
          llamadosVinculados: { create: snapshot.map(l => ({ llamadoId: l.id })) },
        },
      });
      await reconciliarActasEnTx(tx, referencia.becarioId, referencia.periodoId);
    }, { timeout: 20_000 });
  } catch (error) {
    return { ok: false, mensaje: error instanceof Error ? error.message : 'No se pudo emitir el acta.' };
  }
  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Acta emitida correctamente.' };
}

export async function revocarActaCompromiso(
  actaId: string,
  motivo: string,
  recrearBorrador = false,
) {
  await soloAdminDisciplina();
  const razon = motivo.trim();
  if (razon.length < 3 || razon.length > 1000) return { ok: false, mensaje: 'Indica un motivo de 3 a 1000 caracteres.' };
  const revocada = await db.$transaction(async tx => {
    const acta = await tx.actaCompromiso.findUnique({ where: { id: actaId } });
    if (!acta) return false;
    await bloquearActas(tx, acta.becarioId, acta.periodoId);
    const ahora = new Date();
    const cambio = await tx.actaCompromiso.updateMany({
      where: { id: actaId, estado: { in: ['PENDIENTE', 'FIRMADA'] }, fechaGeneracion: { not: null }, revocadaEn: null },
      data: { estado: 'ANULADA', revocadaEn: ahora, anuladaEn: ahora, motivoRevocacion: razon, motivoAnulacion: razon },
    });
    if (cambio.count === 1 && recrearBorrador) {
      await reconciliarActasEnTx(tx, acta.becarioId, acta.periodoId);
    }
    return cambio.count === 1;
  });
  if (!revocada) return { ok: false, mensaje: 'Solo se pueden revocar actas emitidas vigentes.' };
  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Acta revocada.' };
}

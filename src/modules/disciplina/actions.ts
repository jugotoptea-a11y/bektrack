'use server';
import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { fechaYmdBogota } from '@/lib/fechas';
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

/**
 * Reconcilia las Actas de Compromiso de un becario en un periodo según el conteo de llamados VIGENTES.
 * - Cada 3 llamados vigentes activa/crea el ActaCompromiso del ciclo (idempotente por unique).
 * - Si el conteo baja de 3 * numeroCiclo (por excusa aprobada o levantamiento), anula el acta conservando historial.
 */
async function reconciliarActasEnTx(
  tx: Prisma.TransactionClient,
  becarioId: string,
  periodoId: string,
  motivoAnulacion = 'Conteo de llamados vigente redujo por debajo de 3',
) {
  if (typeof tx.$executeRaw === 'function') {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acta:${becarioId}:${periodoId}`}))`;
  }
  const vigentes = await tx.llamadoAtencion.count({
    where: { becarioId, periodoId, estado: 'VIGENTE' },
  });
  const ciclosRequeridos = Math.floor(vigentes / 3);

  for (let ciclo = 1; ciclo <= ciclosRequeridos; ciclo += 1) {
    const existente = await tx.actaCompromiso.findUnique({
      where: {
        becarioId_periodoId_numeroCiclo: {
          becarioId,
          periodoId,
          numeroCiclo: ciclo,
        },
      },
    });
    if (!existente) {
      await tx.actaCompromiso.create({
        data: {
          becarioId,
          periodoId,
          numeroCiclo: ciclo,
          estado: 'PENDIENTE',
        },
      });
    } else if (existente.estado === 'ANULADA') {
      await tx.actaCompromiso.update({
        where: { id: existente.id },
        data: { estado: 'PENDIENTE', motivoAnulacion: null, anuladaEn: null },
      });
    }
  }

  await tx.actaCompromiso.updateMany({
    where: {
      becarioId,
      periodoId,
      numeroCiclo: { gt: ciclosRequeridos },
      estado: { not: 'ANULADA' },
    },
    data: {
      estado: 'ANULADA',
      motivoAnulacion,
      anuladaEn: new Date(),
    },
  });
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
  });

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
  const finIso = new Date(`${fin}T${jornada.horaFin}-05:00`);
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
  await db.$transaction(async (tx) => {
    await tx.llamadoAtencion.create({
      data: {
        becarioId: parsed.data.becarioId,
        periodoId: periodo.id,
        motivo: parsed.data.motivo,
        estado: 'VIGENTE',
      },
    });
    await reconciliarActasEnTx(tx, parsed.data.becarioId, periodo.id);
  });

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
  });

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
    where: { id: actaId, estado: 'PENDIENTE' },
    data: {
      estado: 'FIRMADA',
      observaciones: observaciones?.trim() || null,
    },
  });
  if (updated.count === 0) {
    return { ok: false, mensaje: 'Solo se pueden firmar actas en estado PENDIENTE.' };
  }
  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Acta marcada como firmada.' };
}

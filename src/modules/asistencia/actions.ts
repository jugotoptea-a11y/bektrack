'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { obtenerPeriodoActivo } from '@/lib/periodo';
import { firmarToken } from './token';
import { procesarEscaneoQr, type RespuestaEscaneo } from './procesar-escaneo';
import { HoraEventoSchema } from './horario';

export type { RespuestaEscaneo };

const ruta = '/dashboard/eventos';

async function soloAdmin() {
  const usuario = await requireModule('eventos');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A gestiona eventos y asistencia');
  }
  return usuario;
}

const HORA_HHMM = /^\d{2}:\d{2}$/;

const EventoUnificadoSchema = z
  .object({
    nombre: z.string().trim().min(3, 'Escribe un nombre de al menos 3 caracteres.').max(140),
    fecha: z
      .string()
      .trim()
      .min(1, 'Selecciona una fecha.')
      .transform((v) => {
        if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T12:00:00-05:00`);
        return new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}-05:00`);
      })
      .refine((d) => !Number.isNaN(d.getTime()), 'Fecha inválida.'),
    horaInicio: HoraEventoSchema,
    horaFin: HoraEventoSchema,
    lugar: z.string().trim().min(2, 'Indica la ubicación del evento.').max(160),
    notas: z
      .string()
      .trim()
      .max(500)
      .optional()
      .transform((v) => v || null),
    tipoConvocatoria: z
      .enum(['GENERAL', 'PROMOCION', 'PROGRAMA', 'MUNICIPIO', 'MANUAL'])
      .optional()
      .default('GENERAL'),
    filtroValor: z.string().trim().max(120).optional().default(''),
    becariosManuales: z.string().trim().optional().default(''),
  })
  .refine(
    (d) =>
      !(
        d.horaInicio &&
        d.horaFin &&
        HORA_HHMM.test(d.horaInicio) &&
        HORA_HHMM.test(d.horaFin) &&
        d.horaFin <= d.horaInicio
      ),
    { message: 'La hora de fin debe ser posterior a la hora de inicio.', path: ['horaFin'] },
  );

async function resolverListaCongelada(
  tipo: 'GENERAL' | 'PROMOCION' | 'PROGRAMA' | 'MUNICIPIO' | 'MANUAL',
  filtroValor: string,
  becariosManualesRaw: string,
): Promise<{ becarioIds: string[]; criterioConvocatoria: string }> {
  if (tipo === 'MANUAL') {
    const ids = becariosManualesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (ids.length === 0) {
      throw new Error('Selecciona al menos un becario en la convocatoria manual.');
    }
    const validos = await db.becario.findMany({
      where: { id: { in: ids }, usuario: { activo: true } },
      select: { id: true },
    });
    return {
      becarioIds: validos.map((b) => b.id),
      criterioConvocatoria: `Selección manual (${validos.length})`,
    };
  }

  if (tipo === 'PROMOCION') {
    if (!filtroValor) throw new Error('Selecciona una promoción para la convocatoria.');
    const becarios = await db.becario.findMany({
      where: { promocion: filtroValor, usuario: { activo: true } },
      select: { id: true },
    });
    return {
      becarioIds: becarios.map((b) => b.id),
      criterioConvocatoria: `Promoción: ${filtroValor} (${becarios.length})`,
    };
  }

  if (tipo === 'PROGRAMA') {
    if (!filtroValor) throw new Error('Selecciona una carrera/programa para la convocatoria.');
    const becarios = await db.becario.findMany({
      where: { programa: filtroValor, usuario: { activo: true } },
      select: { id: true },
    });
    return {
      becarioIds: becarios.map((b) => b.id),
      criterioConvocatoria: `Programa: ${filtroValor} (${becarios.length})`,
    };
  }

  if (tipo === 'MUNICIPIO') {
    if (!filtroValor) throw new Error('Selecciona un municipio para la convocatoria.');
    const becarios = await db.becario.findMany({
      where: { municipio: filtroValor, usuario: { activo: true } },
      select: { id: true },
    });
    return {
      becarioIds: becarios.map((b) => b.id),
      criterioConvocatoria: `Municipio: ${filtroValor} (${becarios.length})`,
    };
  }

  const todos = await db.becario.findMany({
    where: { usuario: { activo: true } },
    select: { id: true },
  });
  return {
    becarioIds: todos.map((b) => b.id),
    criterioConvocatoria: `General (${todos.length} becarios)`,
  };
}

export async function crearEventoUnificado(_prev: string | undefined, form: FormData) {
  await soloAdmin();
  const datos = EventoUnificadoSchema.safeParse({
    nombre: form.get('nombre') ?? '',
    fecha: form.get('fecha') ?? '',
    horaInicio: form.get('horaInicio') ?? '',
    horaFin: form.get('horaFin') ?? '',
    lugar: form.get('lugar') ?? '',
    notas: form.get('notas') ?? '',
    tipoConvocatoria: (form.get('tipoConvocatoria') as string) || 'GENERAL',
    filtroValor: form.get('filtroValor') ?? '',
    becariosManuales: form.get('becariosManuales') ?? '',
  });
  if (!datos.success) {
    return datos.error.issues[0]?.message ?? 'Revisa los datos del evento.';
  }

  let convocatoria: { becarioIds: string[]; criterioConvocatoria: string };
  try {
    convocatoria = await resolverListaCongelada(
      datos.data.tipoConvocatoria,
      datos.data.filtroValor,
      datos.data.becariosManuales,
    );
  } catch (err) {
    return err instanceof Error ? err.message : 'No se pudo resolver la convocatoria.';
  }

  const periodoActivo = await obtenerPeriodoActivo();

  await db.evento.create({
    data: {
      nombre: datos.data.nombre,
      fecha: datos.data.fecha,
      horaInicio: datos.data.horaInicio,
      horaFin: datos.data.horaFin,
      lugar: datos.data.lugar,
      notas: datos.data.notas,
      estado: 'ACTIVA',
      periodoId: periodoActivo.id,
      criterioConvocatoria: convocatoria.criterioConvocatoria,
      convocados:
        convocatoria.becarioIds.length > 0
          ? {
              createMany: {
                data: convocatoria.becarioIds.map((becarioId) => ({ becarioId })),
                skipDuplicates: true,
              },
            }
          : undefined,
    },
  });
  revalidatePath(ruta);
  return `Evento creado (${convocatoria.criterioConvocatoria}) con asistencia QR habilitada.`;
}

export async function editarEvento(_prev: string | undefined, form: FormData) {
  await soloAdmin();
  const id = String(form.get('id') ?? '').trim();
  if (!id) return 'Identificador de evento inválido.';

  const actualizarConvocados = form.get('actualizarConvocados') === '1';

  const datos = EventoUnificadoSchema.safeParse({
    nombre: form.get('nombre') ?? '',
    fecha: form.get('fecha') ?? '',
    horaInicio: form.get('horaInicio') ?? '',
    horaFin: form.get('horaFin') ?? '',
    lugar: form.get('lugar') ?? '',
    notas: form.get('notas') ?? '',
    tipoConvocatoria: (form.get('tipoConvocatoria') as string) || 'GENERAL',
    filtroValor: form.get('filtroValor') ?? '',
    becariosManuales: form.get('becariosManuales') ?? '',
  });
  if (!datos.success) {
    return datos.error.issues[0]?.message ?? 'Revisa los datos del evento.';
  }

  let nuevaConvocatoria: { becarioIds: string[]; criterioConvocatoria: string } | null = null;
  if (actualizarConvocados) {
    try {
      nuevaConvocatoria = await resolverListaCongelada(
        datos.data.tipoConvocatoria,
        datos.data.filtroValor,
        datos.data.becariosManuales,
      );
    } catch (err) {
      return err instanceof Error ? err.message : 'No se pudo actualizar la convocatoria.';
    }
  }

  await db.$transaction(async (tx) => {
    await tx.evento.update({
      where: { id },
      data: {
        nombre: datos.data.nombre,
        fecha: datos.data.fecha,
        horaInicio: datos.data.horaInicio,
        horaFin: datos.data.horaFin,
        lugar: datos.data.lugar,
        notas: datos.data.notas,
        ...(nuevaConvocatoria
          ? { criterioConvocatoria: nuevaConvocatoria.criterioConvocatoria }
          : {}),
      },
    });
    if (nuevaConvocatoria) {
      await tx.eventoConvocado.deleteMany({ where: { eventoId: id } });
      if (nuevaConvocatoria.becarioIds.length > 0) {
        await tx.eventoConvocado.createMany({
          data: nuevaConvocatoria.becarioIds.map((becarioId) => ({
            eventoId: id,
            becarioId,
          })),
          skipDuplicates: true,
        });
      }
    }
  });

  revalidatePath(ruta);
  revalidatePath(`${ruta}/${id}`);
  return 'Evento actualizado.';
}

/** Si tiene escaneos QR registrados, marca como CANCELADA preservando el historial; si no, elimina. */
export async function eliminarEvento(id: string) {
  await soloAdmin();
  const totalEscaneos = await db.escaneo.count({ where: { eventoId: id } });
  if (totalEscaneos > 0) {
    await db.evento.update({
      where: { id },
      data: { estado: 'CANCELADA' },
    });
  } else {
    await db.evento.deleteMany({ where: { id } });
  }
  revalidatePath(ruta);
  revalidatePath(`${ruta}/${id}`);
}

export async function reactivarEvento(id: string) {
  await soloAdmin();
  await db.evento.update({
    where: { id },
    data: { estado: 'ACTIVA' },
  });
  revalidatePath(ruta);
  revalidatePath(`${ruta}/${id}`);
}

/** El becario pide un QR nuevo cada pocos segundos; el token vence en 60 s. */
export async function obtenerTokenQr() {
  const usuario = await requireModule('eventos');
  if (usuario.rol !== 'BECARIO') throw new Error('No autorizado.');
  const becario = await db.becario.findUnique({
    where: { usuarioId: usuario.id },
    select: { id: true },
  });
  if (!becario) throw new Error('Tu usuario no tiene ficha de becario.');
  return firmarToken(becario.id);
}

export async function registrarEscaneo(entrada: {
  eventoId: string;
  token: string;
  tipo: 'INICIO' | 'FIN';
}): Promise<RespuestaEscaneo> {
  await soloAdmin();
  const resultado = await procesarEscaneoQr(entrada);
  if (resultado.estado === 'ok') {
    revalidatePath(`${ruta}/${entrada.eventoId}`);
  }
  return resultado;
}

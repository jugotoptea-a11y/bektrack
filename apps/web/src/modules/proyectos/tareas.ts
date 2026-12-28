'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import { parseFechaBogota } from '@/lib/fechas';
import { requireProjectRole } from './auth';

const RUTA_LISTA = '/dashboard/proyectos';

const fechaLimiteEsquema = z
  .string()
  .trim()
  .min(1, 'Selecciona una fecha límite.')
  .transform((v) => parseFechaBogota(v))
  .refine((d) => !Number.isNaN(d.getTime()), 'Fecha inválida.');

const TareaSchema = z.object({
  asignadoAId: z.string().min(1, 'Selecciona un becario.'),
  etapaId: z
    .string()
    .trim()
    .optional()
    .transform((v) => v || null),
  titulo: z.string().trim().min(3, 'Escribe un título de tarea.').max(160),
  descripcion: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .transform((v) => v || null),
  fechaLimite: fechaLimiteEsquema,
});

export async function crearProyectoTarea(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const session = await auth();
  const user = session?.user;
  if (!user || user.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A crea y asigna tareas de proyecto.');
  }
  const estadoAdmin = await obtenerEstadoUsuario(user.id);
  if (!estadoAdmin.activo) {
    throw new Error('Tu cuenta está inactiva.');
  }

  const datos = TareaSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return datos.error.issues[0]?.message ?? 'Revisa los datos de la tarea.';

  const miembroActivo = await db.proyectoMiembro.findFirst({
    where: { proyectoId, becarioId: datos.data.asignadoAId, activo: true },
    select: { id: true },
  });
  if (!miembroActivo) {
    return 'Solo puedes asignar tareas a integrantes activos del proyecto.';
  }

  if (datos.data.etapaId) {
    const etapa = await db.proyectoEtapa.findFirst({
      where: { id: datos.data.etapaId, proyectoId },
      select: { id: true },
    });
    if (!etapa) return 'La etapa seleccionada no pertenece a este proyecto.';
  }

  await db.proyectoTarea.create({
    data: {
      proyectoId,
      etapaId: datos.data.etapaId,
      asignadoAId: datos.data.asignadoAId,
      titulo: datos.data.titulo,
      descripcion: datos.data.descripcion,
      fechaLimite: datos.data.fechaLimite,
    },
  });

  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return 'Tarea de proyecto creada y asignada.';
}

export async function actualizarEstadoProyectoTarea(
  tareaId: string,
  estado: 'PENDIENTE' | 'EN_PROGRESO' | 'COMPLETADA',
): Promise<{ ok: boolean; mensaje: string }> {
  const session = await auth();
  const user = session?.user;
  if (!user) return { ok: false, mensaje: 'No autenticado.' };

  const nuevo = z.enum(['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA']).safeParse(estado);
  if (!nuevo.success) return { ok: false, mensaje: 'Estado inválido.' };

  const tarea = await db.proyectoTarea.findUnique({
    where: { id: tareaId },
    select: { proyectoId: true, asignadoAId: true },
  });
  if (!tarea) return { ok: false, mensaje: 'Tarea no encontrada.' };

  if (user.rol === 'ADMIN') {
    const estadoAdmin = await obtenerEstadoUsuario(user.id);
    if (!estadoAdmin.activo) {
      return { ok: false, mensaje: 'Tu cuenta está inactiva.' };
    }
    await db.proyectoTarea.update({ where: { id: tareaId }, data: { estado: nuevo.data } });
    revalidatePath(`${RUTA_LISTA}/${tarea.proyectoId}`);
    return { ok: true, mensaje: 'Estado actualizado.' };
  }

  // BECARIO: solo el asignado y miembro activo puede actualizar su propia tarea.
  const authz = await requireProjectRole(user.id, tarea.proyectoId, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!authz.ok) return { ok: false, mensaje: 'No tienes permisos sobre este proyecto.' };
  if (!authz.miembro || authz.miembro.becarioId !== tarea.asignadoAId) {
    return { ok: false, mensaje: 'Solo el becario asignado puede actualizar esta tarea.' };
  }

  await db.proyectoTarea.update({ where: { id: tareaId }, data: { estado: nuevo.data } });
  revalidatePath(`${RUTA_LISTA}/${tarea.proyectoId}`);
  return { ok: true, mensaje: 'Estado actualizado.' };
}

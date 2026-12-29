import {
  ActualizarTareaRequestSchema,
  CrearTareaRequestSchema,
  type TareaItem,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { parseFechaBogota } from '@/lib/fechas';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';

export async function listarTareasAdminService(
  actor: ActorContext,
): Promise<ServiceResult<TareaItem[]>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A accede al tablero de tareas.');
  }
  const tareas = await db.tarea.findMany({
    orderBy: [{ estado: 'asc' }, { fechaLimite: 'asc' }],
  });
  return ok(
    tareas.map((t) => ({
      id: t.id,
      titulo: t.titulo,
      descripcion: t.descripcion,
      fechaLimiteIso: t.fechaLimite.toISOString(),
      estado: t.estado,
      creadoEnIso: t.creadoEn.toISOString(),
    })),
  );
}

export async function crearTareaService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ id?: string; ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A crea tareas.');
  }
  const parsed = CrearTareaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ??
        'Revisa el título y la fecha límite de la tarea.',
    );
  }
  const fechaLimite = parseFechaBogota(parsed.data.fechaLimite);
  if (Number.isNaN(fechaLimite.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha límite inválida.');
  }

  const creada = await db.tarea.create({
    data: {
      titulo: parsed.data.titulo,
      descripcion: parsed.data.descripcion || undefined,
      fechaLimite,
    },
  });
  return ok({ id: creada?.id, ok: true, mensaje: 'Tarea creada.' });
}

export async function cambiarEstadoTareaService(
  actor: ActorContext,
  id: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A actualiza tareas.');
  }
  if (!id.trim()) return fail('VALIDATION_ERROR', 'Identificador de tarea inválido.');
  const parsed = ActualizarTareaRequestSchema.safeParse(input);
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Estado de tarea inválido.');

  await db.tarea.update({
    where: { id: id.trim() },
    data: { estado: parsed.data.estado },
  });
  return ok({ ok: true, mensaje: 'Estado de tarea actualizado.' });
}

export async function eliminarTareaService(
  actor: ActorContext,
  id: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A elimina tareas.');
  }
  if (!id.trim()) return fail('VALIDATION_ERROR', 'Identificador de tarea inválido.');
  await db.tarea.delete({ where: { id: id.trim() } });
  return ok({ ok: true, mensaje: 'Tarea eliminada.' });
}

'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';

const TareaSchema = z.object({
  titulo: z.string().trim().min(3, 'El título debe tener al menos 3 caracteres.'),
  descripcion: z.string().trim().optional().transform((v) => v || undefined),
  fechaLimite: z.coerce.date(),
});

export async function crearTarea(
  _prev: string | undefined,
  formData: FormData,
) {
  await requireModule('tareas');
  const datos = TareaSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return 'Revisa el título y la fecha límite de la tarea.';
  await db.tarea.create({ data: datos.data });
  revalidatePath('/dashboard/tareas');
  return 'Tarea creada.';
}

export async function cambiarEstadoTarea(
  id: string,
  estado: 'PENDIENTE' | 'EN_PROGRESO' | 'COMPLETADA',
) {
  await requireModule('tareas');
  const nuevo = z.enum(['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA']).parse(estado);
  await db.tarea.update({ where: { id }, data: { estado: nuevo } });
  revalidatePath('/dashboard/tareas');
}

export async function eliminarTarea(id: string) {
  await requireModule('tareas');
  const tareaId = z.string().min(1).parse(id);
  await db.tarea.delete({ where: { id: tareaId } });
  revalidatePath('/dashboard/tareas');
}

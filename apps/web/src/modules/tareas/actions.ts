'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { parseFechaBogota } from '@/lib/fechas';
import { requireModule } from '@/lib/guards';

const TareaSchema = z.object({
  titulo: z.string().trim().min(3, 'El título debe tener al menos 3 caracteres.'),
  descripcion: z.string().trim().optional().transform((v) => v || undefined),
  fechaLimite: z
    .string()
    .trim()
    .min(1, 'Selecciona una fecha límite.')
    .transform((v) => parseFechaBogota(v))
    .refine((d) => !Number.isNaN(d.getTime()), 'Fecha límite inválida.'),
});

export async function crearTarea(
  _prev: { ok: boolean; mensaje: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; mensaje: string }> {
  await requireModule('tareas');
  const datos = TareaSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) {
    return {
      ok: false,
      mensaje:
        datos.error.issues[0]?.message ??
        'Revisa el título y la fecha límite de la tarea.',
    };
  }
  await db.tarea.create({ data: datos.data });
  revalidatePath('/dashboard/tareas');
  return { ok: true, mensaje: 'Tarea creada.' };
}

export async function cambiarEstadoTarea(
  id: string,
  estado: 'PENDIENTE' | 'EN_PROGRESO' | 'COMPLETADA',
) {
  await requireModule('tareas');
  const idRes = z.string().min(1).safeParse(id);
  const nuevo = z.enum(['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA']).safeParse(estado);
  if (!idRes.success || !nuevo.success) return;
  await db.tarea.update({ where: { id: idRes.data }, data: { estado: nuevo.data } });
  revalidatePath('/dashboard/tareas');
}

export async function eliminarTarea(id: string) {
  await requireModule('tareas');
  const tareaId = z.string().min(1).safeParse(id);
  if (!tareaId.success) return;
  await db.tarea.delete({ where: { id: tareaId.data } });
  revalidatePath('/dashboard/tareas');
}

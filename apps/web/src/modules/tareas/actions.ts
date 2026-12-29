'use server';
import { revalidatePath } from 'next/cache';
import { requireModule } from '@/lib/guards';
import {
  cambiarEstadoTareaService,
  crearTareaService,
  eliminarTareaService,
} from './service';

export async function crearTarea(
  _prev: { ok: boolean; mensaje: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('tareas');
  const res = await crearTareaService(usuario, Object.fromEntries(formData));
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath('/dashboard/tareas');
  return { ok: true, mensaje: res.data.mensaje };
}

export async function cambiarEstadoTarea(
  id: string,
  estado: 'PENDIENTE' | 'EN_PROGRESO' | 'COMPLETADA',
) {
  const usuario = await requireModule('tareas');
  const res = await cambiarEstadoTareaService(usuario, id, { estado });
  if (res.ok) revalidatePath('/dashboard/tareas');
}

export async function eliminarTarea(id: string) {
  const usuario = await requireModule('tareas');
  const res = await eliminarTareaService(usuario, id);
  if (res.ok) revalidatePath('/dashboard/tareas');
}

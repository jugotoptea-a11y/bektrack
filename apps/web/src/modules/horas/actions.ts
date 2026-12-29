'use server';
import { revalidatePath } from 'next/cache';
import { requireModule } from '@/lib/guards';
import { eliminarRegistroHorasService, registrarHorasService } from './service';

export async function registrarHoras(
  _prev: string | undefined,
  formData: FormData,
) {
  const usuario = await requireModule('registroHoras');
  if (usuario.rol === 'BECARIO') {
    throw new Error('Los becarios no pueden registrar horas sociales.');
  }

  const res = await registrarHorasService(usuario, Object.fromEntries(formData));
  if (!res.ok) return res.error.message;

  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/conteo-horas');
  revalidatePath('/dashboard/crm');
  revalidatePath('/dashboard');
  return res.data.mensaje;
}

export async function eliminarRegistroHoras(id: string) {
  const usuario = await requireModule('registroHoras');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A puede eliminar registros de horas');
  }
  await eliminarRegistroHorasService(usuario, id);
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/conteo-horas');
  revalidatePath('/dashboard/crm');
}

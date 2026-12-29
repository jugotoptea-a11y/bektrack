'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import {
  actualizarEstadoProyectoTareaService,
  crearProyectoTareaService,
} from './service';

const RUTA_LISTA = '/dashboard/proyectos';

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

  const etapaRaw = String(formData.get('etapaId') ?? '').trim();
  const descRaw = String(formData.get('descripcion') ?? '').trim();
  const res = await crearProyectoTareaService(user, proyectoId, {
    asignadoAId: String(formData.get('asignadoAId') ?? ''),
    etapaId: etapaRaw || null,
    titulo: String(formData.get('titulo') ?? ''),
    descripcion: descRaw || null,
    fechaLimite: String(formData.get('fechaLimite') ?? ''),
  });
  if (!res.ok) return res.error.message;

  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return res.data.mensaje;
}

export async function actualizarEstadoProyectoTarea(
  tareaId: string,
  estado: 'PENDIENTE' | 'EN_PROGRESO' | 'COMPLETADA',
): Promise<{ ok: boolean; mensaje: string }> {
  const session = await auth();
  const user = session?.user;
  if (!user) return { ok: false, mensaje: 'No autenticado.' };

  if (user.rol === 'ADMIN') {
    const estadoAdmin = await obtenerEstadoUsuario(user.id);
    if (!estadoAdmin.activo) {
      return { ok: false, mensaje: 'Tu cuenta está inactiva.' };
    }
  }

  const res = await actualizarEstadoProyectoTareaService(user, tareaId, { estado });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return { ok: true, mensaje: res.data.mensaje };
}

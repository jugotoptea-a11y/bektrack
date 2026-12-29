'use server';
import { revalidatePath } from 'next/cache';
import type { FichaBecarioContract, HitoBecarioContract } from '@becatrack/contracts';
import { requireModule } from '@/lib/guards';
import type { ActorContext } from '@/lib/service-result';
import {
  actualizarHorasRequeridasService,
  actualizarServicioPeriodoService,
  agregarSeguimientoService,
  cambiarEstadoBecarioService,
  consultarHitosBecario,
  crearBecarioService,
  editarBecarioService,
  eliminarBecarioService,
  obtenerFichaBecarioService,
} from './service';

async function adminCrm(): Promise<ActorContext> {
  const usuario = await requireModule('crm');
  return usuario ?? { id: 'admin', rol: 'ADMIN' };
}

export async function crearBecario(
  _prev: string | undefined,
  formData: FormData,
) {
  const actor = await adminCrm();
  const res = await crearBecarioService(actor, Object.fromEntries(formData));
  if (!res.ok) return res.error.message;
  revalidatePath('/dashboard/crm');
  return res.data.mensaje;
}

export async function editarBecario(
  becarioId: string,
  _prev: string | undefined,
  formData: FormData,
) {
  const actor = await adminCrm();
  const res = await editarBecarioService(actor, becarioId, Object.fromEntries(formData));
  if (!res.ok) return res.error.message;

  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/dependencias');
  return res.data.mensaje;
}

export async function cambiarEstadoBecario(
  becarioId: string,
  activo: boolean,
  motivo?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const actor = await adminCrm();
  const res = await cambiarEstadoBecarioService(actor, becarioId, activo, motivo);
  if (!res.ok) return { ok: false, mensaje: res.error.message };

  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/dependencias');
  return res.data;
}

export async function eliminarBecario(
  becarioId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const actor = await adminCrm();
  const res = await eliminarBecarioService(actor, becarioId);
  if (!res.ok) return { ok: false, mensaje: res.error.message };

  revalidatePath('/dashboard/crm');
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/dependencias');
  revalidatePath('/dashboard/solicitudes-staff');
  return res.data;
}

export async function actualizarHorasRequeridas(
  becarioId: string,
  horasRequeridas: number,
) {
  const actor = await adminCrm();
  const res = await actualizarHorasRequeridasService(actor, becarioId, horasRequeridas);
  if (!res.ok) return { ok: false, mensaje: res.error.message };

  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  revalidatePath('/dashboard/conteo-horas');
  return { ok: true };
}

export async function actualizarServicioPeriodo(
  becarioId: string,
  estado: string,
) {
  const actor = await adminCrm();
  const res = await actualizarServicioPeriodoService(actor, becarioId, estado);
  if (!res.ok) return { ok: false };

  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  return { ok: true };
}

export type EstadoSeguimiento = {
  ok: boolean;
  mensaje: string;
};

export async function agregarSeguimiento(
  becarioId: string,
  _prev: EstadoSeguimiento | undefined,
  formData: FormData,
): Promise<EstadoSeguimiento> {
  const actor = await adminCrm();
  const res = await agregarSeguimientoService(actor, becarioId, {
    tipo: formData.get('tipo'),
    nota: formData.get('nota'),
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };

  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  return res.data;
}

export async function guardarPromedioAcademico(_becarioId: string, _formData: FormData) {
  await requireModule('crm');
  return { ok: false, mensaje: 'El registro de promedios está deshabilitado.' };
}

export async function eliminarPromedioAcademico(_becarioId: string, _promedioId: string) {
  await requireModule('crm');
  return { ok: false, mensaje: 'La eliminación de promedios está deshabilitada.' };
}

export type HitoBecario = HitoBecarioContract;
export type FichaBecarioData = FichaBecarioContract;

export async function obtenerHitosBecario(becarioId: string): Promise<HitoBecario[]> {
  await requireModule('crm');
  return consultarHitosBecario(becarioId);
}

export async function obtenerFichaBecario(
  becarioId: string,
): Promise<{ ok: true; data: FichaBecarioData } | { ok: false; error: string }> {
  const actor = await adminCrm();
  const res = await obtenerFichaBecarioService(actor, becarioId);
  if (!res.ok) return { ok: false, error: res.error.message };
  return { ok: true, data: res.data };
}

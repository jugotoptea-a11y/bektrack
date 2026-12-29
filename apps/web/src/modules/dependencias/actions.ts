'use server';
import { revalidatePath } from 'next/cache';
import { hoyBogotaYmd } from '@/lib/fechas';
import { requireModule } from '@/lib/guards';
import type { ActorContext } from '@/lib/service-result';
import {
  alternarActivaDependenciaService,
  cambiarClaveDependenciaService,
  eliminarPerfilDependenciaService,
  guardarDependenciaService,
  quitarBecarioDependenciaService,
  trasladarBecarioDependenciaService,
} from './service';

const ruta = '/dashboard/dependencias';

async function adminActor(): Promise<ActorContext> {
  const usuario = await requireModule('dependencias');
  return usuario ?? { id: 'admin', rol: 'ADMIN' };
}

export async function guardarDependencia(
  id: string | null,
  _prev: string | undefined,
  form: FormData,
) {
  const actor = await adminActor();
  const esInstitucional =
    form.get('esInstitucional') === 'on' || form.get('esInstitucional') === 'true';
  const res = await guardarDependenciaService(actor, id, {
    nombre: form.get('nombre') ?? '',
    responsable: form.get('responsable') ?? '',
    email: form.get('email') ?? '',
    esInstitucional,
  });
  if (!res.ok) return res.error.message;

  revalidatePath(ruta);
  revalidatePath('/dashboard/solicitudes-staff');
  revalidatePath('/dashboard/registro-horas');
  return res.data.mensaje;
}

export async function cambiarClave(
  id: string | null,
  _prev: string | undefined,
  form: FormData,
) {
  const actor = await adminActor();
  const res = await cambiarClaveDependenciaService(actor, id, form.get('password'));
  if (!res.ok) return res.error.message;
  return res.data.mensaje;
}

export async function alternarActiva(
  id: string,
  desactivar: boolean,
  motivo?: string,
): Promise<{ ok: boolean; mensaje?: string }> {
  const actor = await adminActor();
  const res = await alternarActivaDependenciaService(actor, id, desactivar, motivo);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(ruta);
  return { ok: true };
}

export async function eliminarPerfil(id: string) {
  const actor = await adminActor();
  await eliminarPerfilDependenciaService(actor, id);
  revalidatePath(ruta);
}

export type ResultadoTrasladoDependencia = {
  ok: boolean;
  mensaje: string;
};

export async function trasladarBecarioDependencia(input: {
  becarioId: string;
  dependenciaId: string;
  fechaEfectiva: string;
  motivoCambio?: string;
  periodoId?: string | null;
}): Promise<ResultadoTrasladoDependencia> {
  const actor = await adminActor();
  const res = await trasladarBecarioDependenciaService(actor, input);
  if (!res.ok) return { ok: false, mensaje: res.error.message };

  revalidatePath(ruta);
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${input.becarioId}`);
  revalidatePath('/dashboard');
  return res.data;
}

export async function asignarBecarioDependencia(
  dependenciaId: string,
  becarioId: string,
): Promise<ResultadoTrasladoDependencia> {
  return trasladarBecarioDependencia({
    becarioId,
    dependenciaId,
    fechaEfectiva: hoyBogotaYmd(),
  });
}

export async function quitarBecarioDependencia(
  dependenciaId: string,
  becarioId: string,
) {
  const actor = await adminActor();
  if (!dependenciaId || !becarioId) return;
  await quitarBecarioDependenciaService(actor, dependenciaId, becarioId);
  revalidatePath(ruta);
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  revalidatePath('/dashboard');
}

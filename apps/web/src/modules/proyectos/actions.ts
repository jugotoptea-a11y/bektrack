'use server';

import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import {
  archivarProyectoService,
  crearEtapaProyectoService,
  crearProyectoService,
  desvincularMiembroProyectoService,
  editarEtapaProyectoService,
  editarProyectoService,
  eliminarEtapaProyectoService,
  enviarEtapaARevisionService,
  finalizarProyectoService,
  gestionarProyectoService,
  reordenarEtapaProyectoService,
  revisarEtapaProyectoService,
  subirEvidenciaWebService,
  vincularMiembroProyectoService,
} from './service';

const RUTA_LISTA = '/dashboard/proyectos';

async function sesion() {
  const session = await auth();
  return session?.user ?? null;
}

/** Valida sesión `ADMIN` y cuenta activa en BD sin usar `redirect()`, preservando contratos RPC. */
async function sesionAdmin() {
  const user = await sesion();
  if (!user || user.rol !== 'ADMIN') return null;
  const estado = await obtenerEstadoUsuario(user.id);
  if (!estado.activo) return null;
  return user;
}

export async function crearProyecto(
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona proyectos.');
  const res = await crearProyectoService(user, Object.fromEntries(formData));
  if (!res.ok) return res.error.message;
  revalidatePath(RUTA_LISTA);
  return res.data.mensaje;
}

export async function editarProyecto(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona proyectos.');
  const res = await editarProyectoService(user, proyectoId, Object.fromEntries(formData));
  if (!res.ok) return res.error.message;
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return res.data.mensaje;
}

export async function archivarProyecto(
  proyectoId: string,
  archivado: boolean,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) return { ok: false, mensaje: 'Solo Directiva OP-A gestiona proyectos.' };
  const res = await archivarProyectoService(user, proyectoId, archivado);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return res.data;
}

export async function actualizarEstadoProyecto(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona proyectos.');
  const res = await gestionarProyectoService(user, proyectoId, {
    accion: 'ESTADO',
    estado: formData.get('estado'),
    justificacionCierre: String(formData.get('justificacionCierre') ?? ''),
  });
  if (!res.ok) return res.error.message;
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return res.data.mensaje;
}

export async function vincularMiembro(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona el equipo.');
  const res = await vincularMiembroProyectoService(
    user,
    proyectoId,
    Object.fromEntries(formData),
  );
  if (!res.ok) return res.error.message;
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return res.data.mensaje;
}

export async function desvincularMiembro(
  miembroId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) return { ok: false, mensaje: 'Solo Directiva OP-A gestiona el equipo.' };
  const res = await desvincularMiembroProyectoService(user, miembroId);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return { ok: true, mensaje: res.data.mensaje };
}

export async function crearEtapa(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona las etapas.');
  const fechaRaw = String(formData.get('fechaLimite') ?? '').trim();
  const res = await crearEtapaProyectoService(user, proyectoId, {
    titulo: String(formData.get('titulo') ?? ''),
    fechaLimite: fechaRaw || null,
  });
  if (!res.ok) return res.error.message;
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return res.data.mensaje;
}

export async function editarEtapa(
  etapaId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona las etapas.');
  const fechaRaw = String(formData.get('fechaLimite') ?? '').trim();
  const res = await editarEtapaProyectoService(user, {
    etapaId,
    titulo: String(formData.get('titulo') ?? ''),
    fechaLimite: fechaRaw || null,
  });
  if (!res.ok) return res.error.message;
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return res.data.mensaje;
}

export async function eliminarEtapa(
  etapaId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) return { ok: false, mensaje: 'Solo Directiva OP-A gestiona las etapas.' };
  const res = await eliminarEtapaProyectoService(user, etapaId);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return { ok: true, mensaje: res.data.mensaje };
}

/** Reordena una etapa intercambiando su `orden` con la etapa adyacente en transacción. */
export async function reordenarEtapa(
  etapaId: string,
  direccion: 'ARRIBA' | 'ABAJO',
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) {
    return { ok: false, mensaje: 'Solo Directiva OP-A puede reordenar etapas.' };
  }
  const res = await reordenarEtapaProyectoService(user, { etapaId, direccion });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return { ok: true, mensaje: res.data.mensaje };
}

export async function subirEvidencia(
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesion();
  if (!user) return 'No autenticado.';
  const res = await subirEvidenciaWebService(user, formData);
  if (!res.ok) return res.error.message;
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return res.data.mensaje;
}

export async function enviarEtapaARevision(
  etapaId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesion();
  if (!user) return { ok: false, mensaje: 'No autenticado.' };
  const res = await enviarEtapaARevisionService(user, etapaId);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return { ok: true, mensaje: res.data.mensaje };
}

export async function revisarEtapa(
  etapaId: string,
  decision: 'APROBADO' | 'RECHAZADO',
  observacionAdmin?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) {
    return { ok: false, mensaje: 'Solo Directiva OP-A puede aprobar o rechazar etapas.' };
  }
  const res = await revisarEtapaProyectoService(user, etapaId, {
    decision,
    observacionAdmin,
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(`${RUTA_LISTA}/${res.data.proyectoId}`);
  return { ok: true, mensaje: res.data.mensaje };
}

export async function finalizarProyecto(
  proyectoId: string,
  justificacionCierre?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) {
    return { ok: false, mensaje: 'Solo Directiva OP-A puede finalizar un proyecto.' };
  }
  const res = await finalizarProyectoService(user, proyectoId, justificacionCierre);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return res.data;
}

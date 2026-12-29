'use server';
import { revalidatePath } from 'next/cache';
import { requireModule } from '@/lib/guards';
import {
  cambiarVisibilidadActaService,
  cerrarAsistenciaYEmitirLlamadosService,
  cerrarJornadaStaffService,
  emitirActaWebService,
  emitirLlamadoManualService,
  firmarActaBecarioService,
  levantarLlamadoService,
  marcarActaFirmadaService,
  radicarExcusaWebService,
  revisarExcusaService,
  revocarActaCompromisoService,
} from './service';

const RUTA = '/dashboard/disciplina';
const RUTA_CRM = '/dashboard/crm';

async function soloAdminDisciplina() {
  const usuario = await requireModule('disciplina');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A puede realizar esta acción disciplinaria.');
  }
  return usuario;
}

export async function radicarExcusa(
  _prev: string | undefined,
  formData: FormData,
) {
  const usuario = await requireModule('disciplina');
  const res = await radicarExcusaWebService(usuario, formData);
  if (!res.ok) return res.error.message;
  revalidatePath(RUTA);
  return res.data.mensaje;
}

export async function revisarExcusa(
  excusaId: string,
  decision: 'APROBADA' | 'RECHAZADA',
  observacion?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const res = await revisarExcusaService(admin, excusaId, { decision, observacion });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  return res.data;
}

export async function cerrarAsistenciaYEmitirLlamados(
  eventoId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const res = await cerrarAsistenciaYEmitirLlamadosService(admin, eventoId);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath(`/dashboard/eventos/${eventoId}`);
  return { ok: true, mensaje: res.data.mensaje };
}

/** Directiva confirma las ausencias de una jornada de Staff asignada. */
export async function cerrarJornadaStaff(
  _prev: string | undefined,
  form: FormData,
): Promise<string> {
  const admin = await soloAdminDisciplina();
  const jornadaId = String(form.get('jornadaId') ?? '');
  const ausentes = form.getAll('ausentes').map(String);
  const res = await cerrarJornadaStaffService(admin, jornadaId, ausentes);
  if (!res.ok) return res.error.message;
  revalidatePath(RUTA);
  revalidatePath('/dashboard/solicitudes-staff');
  return res.data.mensaje;
}

export async function emitirLlamadoManual(
  _prev: string | undefined,
  formData: FormData,
) {
  const admin = await soloAdminDisciplina();
  const res = await emitirLlamadoManualService(admin, {
    becarioId: formData.get('becarioId') ?? '',
    motivo: formData.get('motivo') ?? '',
  });
  if (!res.ok) return res.error.message;
  revalidatePath(RUTA);
  return res.data.mensaje;
}

export async function levantarLlamado(
  llamadoId: string,
  motivoAnulacion: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const res = await levantarLlamadoService(admin, llamadoId, { motivoAnulacion });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  return res.data;
}

export async function emitirActaCompromiso(
  formData: FormData,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const res = await emitirActaWebService(admin, formData);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath(RUTA_CRM);
  return res.data;
}

export async function cambiarVisibilidadActa(
  actaId: string,
  visible: boolean,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const res = await cambiarVisibilidadActaService(admin, actaId, { visible });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  return res.data;
}

export async function firmarActaBecario(
  actaId: string,
  aceptacion: boolean,
  versionDocumento: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('disciplina');
  const res = await firmarActaBecarioService(usuario, actaId, {
    aceptacion,
    versionDocumento,
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath(RUTA_CRM);
  return res.data;
}

export async function marcarActaFirmada(
  actaId: string,
  observaciones?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const res = await marcarActaFirmadaService(admin, actaId, { observaciones });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath(RUTA_CRM);
  return res.data;
}

export async function revocarActaCompromiso(
  actaId: string,
  motivo: string,
  recrearBorrador = false,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminDisciplina();
  const res = await revocarActaCompromisoService(admin, actaId, {
    motivo,
    recrearBorrador,
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath(RUTA_CRM);
  return res.data;
}

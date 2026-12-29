'use server';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { firmarToken } from './token';
import { procesarEscaneoQr, type RespuestaEscaneo } from './procesar-escaneo';
import {
  crearEventoService,
  editarOReactivarEventoService,
  eliminarOCancelarEventoService,
} from './service';

const ruta = '/dashboard/eventos';

async function soloAdmin() {
  const usuario = await requireModule('eventos');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A gestiona eventos y asistencia');
  }
  return usuario;
}

export async function crearEventoUnificado(_prev: string | undefined, form: FormData) {
  const admin = await soloAdmin();
  const manualesRaw = String(form.get('becariosManuales') ?? '');
  const res = await crearEventoService(admin, {
    nombre: form.get('nombre') ?? '',
    fecha: form.get('fecha') ?? '',
    horaInicio: form.get('horaInicio') ?? '',
    horaFin: form.get('horaFin') ?? '',
    lugar: form.get('lugar') ?? '',
    notas: String(form.get('notas') ?? '') || null,
    tipoConvocatoria: (form.get('tipoConvocatoria') as string) || 'GENERAL',
    filtroValor: String(form.get('filtroValor') ?? ''),
    becariosManuales: manualesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  });
  if (!res.ok) return res.error.message;
  revalidatePath(ruta);
  return res.data.mensaje;
}

export async function editarEvento(_prev: string | undefined, form: FormData) {
  const admin = await soloAdmin();
  const id = String(form.get('id') ?? '').trim();
  const manualesRaw = String(form.get('becariosManuales') ?? '');
  const res = await editarOReactivarEventoService(admin, id, {
    accion: 'EDITAR',
    nombre: form.get('nombre') ?? '',
    fecha: form.get('fecha') ?? '',
    horaInicio: form.get('horaInicio') ?? '',
    horaFin: form.get('horaFin') ?? '',
    lugar: form.get('lugar') ?? '',
    notas: String(form.get('notas') ?? '') || null,
    tipoConvocatoria: (form.get('tipoConvocatoria') as string) || 'GENERAL',
    filtroValor: String(form.get('filtroValor') ?? ''),
    becariosManuales: manualesRaw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
    actualizarConvocados: form.get('actualizarConvocados') === '1',
  });
  if (!res.ok) return res.error.message;
  revalidatePath(ruta);
  revalidatePath(`${ruta}/${id}`);
  return res.data.mensaje;
}

/** Si tiene escaneos QR registrados, marca como CANCELADA preservando el historial; si no, elimina. */
export async function eliminarEvento(id: string) {
  const admin = await soloAdmin();
  await eliminarOCancelarEventoService(admin, id);
  revalidatePath(ruta);
  revalidatePath(`${ruta}/${id}`);
}

export async function reactivarEvento(id: string) {
  const admin = await soloAdmin();
  await editarOReactivarEventoService(admin, id, { accion: 'REACTIVAR' });
  revalidatePath(ruta);
  revalidatePath(`${ruta}/${id}`);
}

/** El becario pide un QR nuevo cada pocos segundos; el token vence en 60 s. */
export async function obtenerTokenQr() {
  const usuario = await requireModule('eventos');
  if (usuario.rol !== 'BECARIO') throw new Error('No autorizado.');
  const becario = await db.becario.findUnique({
    where: { usuarioId: usuario.id },
    select: { id: true },
  });
  if (!becario) throw new Error('Tu usuario no tiene ficha de becario.');
  return firmarToken(becario.id);
}

export async function registrarEscaneo(entrada: {
  eventoId: string;
  token: string;
  tipo: 'INICIO' | 'FIN';
}): Promise<RespuestaEscaneo> {
  await soloAdmin();
  const resultado = await procesarEscaneoQr(entrada);
  if (resultado.estado === 'ok') {
    revalidatePath(`${ruta}/${entrada.eventoId}`);
  }
  return resultado;
}

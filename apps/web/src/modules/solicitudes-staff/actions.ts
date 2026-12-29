'use server';

import { revalidatePath } from 'next/cache';
import { requireModule } from '@/lib/guards';
import type { EvaluacionesJornadaInput } from './evaluacion';
import {
  aprobarSolicitudStaffService,
  crearSolicitudStaffService,
  eliminarSolicitudStaffService,
  guardarEvaluacionesJornadaService,
  rechazarSolicitudStaffService,
} from './service';

const RUTA = '/dashboard/solicitudes-staff';

export async function crearSolicitudStaff(
  _prev: string | undefined,
  formData: FormData,
) {
  const usuario = await requireModule('solicitudesStaff');

  let jornadasRaw: unknown = [];
  const jsonJornadas = formData.get('jornadas');
  if (typeof jsonJornadas === 'string' && jsonJornadas.trim()) {
    try {
      jornadasRaw = JSON.parse(jsonJornadas);
    } catch {
      return 'Formato de jornadas inválido.';
    }
  } else {
    jornadasRaw = [
      {
        fecha: formData.get('fecha'),
        horaInicio: formData.get('horaInicio'),
        horaFin: formData.get('horaFin'),
        cantidadRequerida: formData.get('cantidadRequerida'),
      },
    ];
  }

  const res = await crearSolicitudStaffService(usuario, {
    dependenciaId: formData.get('dependenciaId') || undefined,
    nombreEvento: formData.get('nombreEvento'),
    descripcion: formData.get('descripcion'),
    jornadas: jornadasRaw,
  });

  if (!res.ok) return res.error.message;
  revalidatePath(RUTA);
  return res.data.mensaje;
}

export async function aprobarSolicitudStaff(entrada: {
  solicitudId: string;
  asignacionesPorJornada: { jornadaId: string; becarioIds: string[] }[];
  observacionAdmin?: string;
}): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  const res = await aprobarSolicitudStaffService(usuario, entrada.solicitudId, {
    asignacionesPorJornada: entrada.asignacionesPorJornada,
    observacionAdmin: entrada.observacionAdmin,
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath('/dashboard/apoyos-staff');
  revalidatePath('/dashboard/conteo-horas');
  return res.data;
}

export async function rechazarSolicitudStaff(entrada: {
  solicitudId: string;
  observacionAdmin?: string;
}): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  const res = await rechazarSolicitudStaffService(usuario, entrada.solicitudId, {
    observacionAdmin: entrada.observacionAdmin,
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  return res.data;
}

export async function eliminarSolicitudStaff(
  solicitudId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  const res = await eliminarSolicitudStaffService(usuario, solicitudId);
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath('/dashboard/apoyos-staff');
  return res.data;
}

export async function guardarEvaluacionesJornada(
  entrada: EvaluacionesJornadaInput,
): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  const res = await guardarEvaluacionesJornadaService(usuario, entrada.solicitudId, {
    jornadaId: entrada.jornadaId,
    evaluaciones: entrada.evaluaciones,
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidatePath(RUTA);
  revalidatePath('/dashboard/crm');
  return res.data;
}

'use server';
import { revalidatePath } from 'next/cache';
import { requireModule } from '@/lib/guards';
import {
  actualizarPeriodoAcademicoService,
  crearPeriodoAcademicoService,
} from './service';

const RUTAS_PERIODO = [
  '/dashboard',
  '/dashboard/periodos',
  '/dashboard/disciplina',
  '/dashboard/eventos',
  '/dashboard/conteo-horas',
  '/dashboard/registro-horas',
  '/dashboard/solicitudes-staff',
  '/dashboard/apoyos-staff',
  '/dashboard/proyectos',
  '/dashboard/crm',
  '/dashboard/metricas',
] as const;

function revalidarModulosPeriodo() {
  for (const ruta of RUTAS_PERIODO) {
    revalidatePath(ruta);
  }
}

async function soloAdminPeriodos() {
  const usuario = await requireModule('periodos');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A gestiona los periodos académicos.');
  }
  return usuario;
}

export async function crearPeriodoAcademico(
  _prev: { ok: boolean; mensaje: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; mensaje: string }> {
  const admin = await soloAdminPeriodos();
  const res = await crearPeriodoAcademicoService(admin, {
    codigo: formData.get('codigo') ?? '',
    nombre: formData.get('nombre') ?? '',
    activarAhora: formData.get('activarAhora') === 'on',
  });
  if (!res.ok) return { ok: false, mensaje: res.error.message };
  revalidarModulosPeriodo();
  return res.data;
}

export async function activarPeriodoAcademico(periodoId: string) {
  const admin = await soloAdminPeriodos();
  await actualizarPeriodoAcademicoService(admin, periodoId, { accion: 'ACTIVAR' });
  revalidarModulosPeriodo();
}

export async function actualizarVisibilidadPeriodo(
  periodoId: string,
  campo: 'visibleAdmin' | 'visibleBecario' | 'visibleDependencia',
  valor: boolean,
) {
  const admin = await soloAdminPeriodos();
  await actualizarPeriodoAcademicoService(admin, periodoId, {
    accion: 'VISIBILIDAD',
    campo,
    valor,
  });
  revalidarModulosPeriodo();
}

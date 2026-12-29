import {
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ESTADO_TAREA,
  ETIQUETA_ROL_PROYECTO,
  type EstadoEtapa,
  type EstadoProyecto,
  type EstadoTarea,
  type RolProyecto,
} from '@becatrack/contracts';

export {
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ESTADO_TAREA,
  ETIQUETA_ROL_PROYECTO,
};

export const CLASE_ESTADO_PROYECTO: Record<EstadoProyecto, string> = {
  NO_INICIADO: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  EN_PLANIFICACION: 'bg-amber-50 text-amber-800 border-amber-200',
  EN_EJECUCION: 'bg-blue-50 text-blue-800 border-blue-200',
  PAUSADO: 'bg-neutral-100 text-neutral-600 border-neutral-200',
  FINALIZADO: 'bg-emerald-50 text-[#078930] border-emerald-200',
  CANCELADO: 'bg-red-50 text-[#A3161A] border-red-200',
};

export const CLASE_ESTADO_ETAPA: Record<EstadoEtapa, string> = {
  PENDIENTE: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  CARGADO: 'bg-blue-50 text-blue-800 border-blue-200',
  EN_REVISION: 'bg-amber-50 text-amber-800 border-amber-200',
  APROBADO: 'bg-emerald-50 text-[#078930] border-emerald-200',
  RECHAZADO: 'bg-red-50 text-[#A3161A] border-red-200',
};

export const CLASE_ESTADO_TAREA: Record<EstadoTarea, string> = {
  PENDIENTE: 'bg-neutral-100 text-neutral-700 border-neutral-200',
  EN_PROGRESO: 'bg-amber-50 text-amber-800 border-amber-200',
  COMPLETADA: 'bg-emerald-50 text-[#078930] border-emerald-200',
};

export type { EstadoEtapa, EstadoProyecto, EstadoTarea, RolProyecto };

export function formatoFechaCorta(fecha: Date): string {
  return fecha.toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'America/Bogota',
  });
}

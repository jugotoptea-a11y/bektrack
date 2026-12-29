import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema, YmdDateSchema } from './common';
import {
  EstadoEtapaSchema,
  EstadoProyectoSchema,
  EstadoTareaSchema,
  RolProyectoSchema,
  type EstadoEtapa,
  type EstadoProyecto,
  type EstadoTarea,
  type RolProyecto,
} from './enums';
import { PeriodoVisibleItemSchema } from './asistencia';

export const ETIQUETA_ESTADO_PROYECTO: Record<EstadoProyecto, string> = {
  NO_INICIADO: 'No iniciado',
  EN_PLANIFICACION: 'En planificación',
  EN_EJECUCION: 'En ejecución',
  PAUSADO: 'Pausado',
  FINALIZADO: 'Finalizado',
  CANCELADO: 'Cancelado',
};

export const ETIQUETA_ROL_PROYECTO: Record<RolProyecto, string> = {
  LIDER: 'Líder',
  COLIDER: 'Colíder',
  EQUIPO_TRABAJO: 'Equipo de trabajo',
};

export const ETIQUETA_ESTADO_ETAPA: Record<EstadoEtapa, string> = {
  PENDIENTE: 'Pendiente',
  CARGADO: 'Cargado',
  EN_REVISION: 'En revisión',
  APROBADO: 'Aprobado',
  RECHAZADO: 'Rechazado',
};

export const ETIQUETA_ESTADO_TAREA: Record<EstadoTarea, string> = {
  PENDIENTE: 'Pendiente',
  EN_PROGRESO: 'En progreso',
  COMPLETADA: 'Completada',
};

export const EVIDENCIA_PROYECTO_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
] as const;
export const EvidenciaProyectoMimeSchema = z.enum(EVIDENCIA_PROYECTO_MIMES);

export const ProyectoResumenSchema = z.object({
  id: IdSchema,
  nombre: z.string(),
  estado: EstadoProyectoSchema,
  archivado: z.boolean(),
  fechaInicioIso: YmdDateSchema,
  fechaFinIso: YmdDateSchema,
  periodo: z.string().nullable(),
  conteos: z.object({
    miembros: z.number().int().min(0),
    etapas: z.number().int().min(0),
    archivos: z.number().int().min(0),
  }),
  progresoOficial: z.number().int().min(0).max(100),
  enRevision: z.number().int().min(0),
  rechazadas: z.number().int().min(0),
});
export type ProyectoResumen = z.infer<typeof ProyectoResumenSchema>;

export const ProyectosListadoResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  proyectos: z.array(ProyectoResumenSchema),
});
export type ProyectosListadoResponse = z.infer<
  typeof ProyectosListadoResponseSchema
>;

export const ProyectoMiembroItemSchema = z.object({
  id: IdSchema,
  becarioId: IdSchema,
  rol: RolProyectoSchema,
  nombre: z.string(),
  documento: z.string().optional(),
  fechaVinculacionIso: YmdDateSchema,
});
export type ProyectoMiembroItem = z.infer<typeof ProyectoMiembroItemSchema>;

export const ProyectoEtapaItemSchema = z.object({
  id: IdSchema,
  orden: z.number().int().min(1),
  titulo: z.string(),
  fechaLimiteIso: YmdDateSchema.nullable(),
  estado: EstadoEtapaSchema,
  observacionAdmin: z.string().nullable(),
  revisadoEnIso: IsoDateTimeSchema.nullable(),
});
export type ProyectoEtapaItem = z.infer<typeof ProyectoEtapaItemSchema>;

export const ProyectoArchivoItemSchema = z.object({
  id: IdSchema,
  etapaId: IdSchema.nullable(),
  nombre: z.string(),
  mime: z.string().nullable(),
  tamano: z.number().int().nullable(),
  esArchivoR2: z.boolean(),
  urlExterna: z.string().nullable(),
  subidoPorNombre: z.string(),
  creadoEnIso: IsoDateTimeSchema,
});
export type ProyectoArchivoItem = z.infer<typeof ProyectoArchivoItemSchema>;

export const ProyectoTareaItemSchema = z.object({
  id: IdSchema,
  etapaId: IdSchema.nullable(),
  asignadoAId: IdSchema,
  asignadoANombre: z.string(),
  titulo: z.string(),
  descripcion: z.string().nullable(),
  fechaLimiteIso: YmdDateSchema,
  estado: EstadoTareaSchema,
  vencida: z.boolean(),
});
export type ProyectoTareaItem = z.infer<typeof ProyectoTareaItemSchema>;

export const ProyectoDetalleResponseSchema = z.object({
  id: IdSchema,
  nombre: z.string(),
  estado: EstadoProyectoSchema,
  archivado: z.boolean(),
  fechaInicioIso: YmdDateSchema,
  fechaFinIso: YmdDateSchema,
  objetivo: z.string(),
  alcance: z.string(),
  observaciones: z.string().nullable(),
  justificacionCierre: z.string().nullable(),
  periodo: z
    .object({
      id: IdSchema,
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable(),
  totalEtapas: z.number().int().min(0),
  aprobadas: z.number().int().min(0),
  progresoOficial: z.number().int().min(0).max(100),
  miRolProyecto: RolProyectoSchema.nullable(),
  puedeCargarEvidencias: z.boolean(),
  esAdmin: z.boolean(),
  miembros: z.array(ProyectoMiembroItemSchema),
  etapas: z.array(ProyectoEtapaItemSchema),
  archivos: z.array(ProyectoArchivoItemSchema),
  tareas: z.array(ProyectoTareaItemSchema),
});
export type ProyectoDetalleResponse = z.infer<
  typeof ProyectoDetalleResponseSchema
>;

export const ProyectoEvidenciaUploadIntentRequestSchema = z.object({
  etapaId: IdSchema.nullable().optional(),
  nombreArchivo: z.string().trim().min(1).max(200),
  mime: EvidenciaProyectoMimeSchema,
  tamano: z.number().int().positive().max(3 * 1024 * 1024),
});
export type ProyectoEvidenciaUploadIntentRequest = z.infer<
  typeof ProyectoEvidenciaUploadIntentRequestSchema
>;

export const ProyectoEvidenciaUploadCommitRequestSchema = z.object({
  intentId: IdSchema,
  etapaId: IdSchema.nullable().optional(),
  nombreArchivo: z.string().trim().min(1).max(200),
});
export type ProyectoEvidenciaUploadCommitRequest = z.infer<
  typeof ProyectoEvidenciaUploadCommitRequestSchema
>;

export const ProyectoEvidenciaEnlaceRequestSchema = z.object({
  etapaId: IdSchema.nullable().optional(),
  urlExterna: z.string().trim().min(8).max(2048),
});
export type ProyectoEvidenciaEnlaceRequest = z.infer<
  typeof ProyectoEvidenciaEnlaceRequestSchema
>;

export const ActualizarEstadoProyectoTareaRequestSchema = z.object({
  estado: EstadoTareaSchema,
});
export type ActualizarEstadoProyectoTareaRequest = z.infer<
  typeof ActualizarEstadoProyectoTareaRequestSchema
>;

export const CrearProyectoRequestSchema = z
  .object({
    nombre: z.string().trim().min(3, 'Escribe un nombre de proyecto.').max(160),
    fechaInicio: YmdDateSchema,
    fechaFin: YmdDateSchema,
    objetivo: z.string().trim().min(5, 'Describe el objetivo del proyecto.').max(2000),
    alcance: z.string().trim().min(5, 'Describe el alcance del proyecto.').max(2000),
    observaciones: z.string().trim().max(1000).nullable().optional(),
  })
  .refine((d) => d.fechaFin >= d.fechaInicio, {
    message: 'La fecha de fin debe ser igual o posterior a la de inicio.',
    path: ['fechaFin'],
  });
export type CrearProyectoRequest = z.infer<typeof CrearProyectoRequestSchema>;

export const GestionProyectoRequestSchema = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('EDITAR'),
    nombre: z.string().trim().min(3).max(160),
    fechaInicio: YmdDateSchema,
    fechaFin: YmdDateSchema,
    objetivo: z.string().trim().min(5).max(2000),
    alcance: z.string().trim().min(5).max(2000),
    observaciones: z.string().trim().max(1000).nullable().optional(),
  }),
  z.object({
    accion: z.literal('ESTADO'),
    estado: EstadoProyectoSchema,
    justificacionCierre: z.string().trim().max(1000).optional(),
  }),
  z.object({
    accion: z.literal('ARCHIVAR'),
    archivado: z.boolean(),
  }),
]);
export type GestionProyectoRequest = z.infer<typeof GestionProyectoRequestSchema>;

export const VincularMiembroProyectoRequestSchema = z.object({
  becarioId: IdSchema,
  rol: RolProyectoSchema,
});
export type VincularMiembroProyectoRequest = z.infer<
  typeof VincularMiembroProyectoRequestSchema
>;

export const DesvincularMiembroProyectoRequestSchema = z.object({
  miembroId: IdSchema,
});
export type DesvincularMiembroProyectoRequest = z.infer<
  typeof DesvincularMiembroProyectoRequestSchema
>;

export const CrearEtapaProyectoRequestSchema = z.object({
  titulo: z.string().trim().min(3, 'Escribe un título de etapa.').max(160),
  fechaLimite: YmdDateSchema.nullable().optional(),
});
export type CrearEtapaProyectoRequest = z.infer<
  typeof CrearEtapaProyectoRequestSchema
>;

export const EditarEtapaProyectoRequestSchema = z.object({
  etapaId: IdSchema,
  titulo: z.string().trim().min(3).max(160),
  fechaLimite: YmdDateSchema.nullable().optional(),
});
export type EditarEtapaProyectoRequest = z.infer<
  typeof EditarEtapaProyectoRequestSchema
>;

export const EliminarEtapaProyectoRequestSchema = z.object({
  etapaId: IdSchema,
});
export type EliminarEtapaProyectoRequest = z.infer<
  typeof EliminarEtapaProyectoRequestSchema
>;

export const ReordenarEtapaRequestSchema = z.object({
  etapaId: IdSchema,
  direccion: z.enum(['ARRIBA', 'ABAJO']),
});
export type ReordenarEtapaRequest = z.infer<typeof ReordenarEtapaRequestSchema>;

export const RevisarEtapaRequestSchema = z
  .object({
    decision: z.enum(['APROBADO', 'RECHAZADO']),
    observacionAdmin: z.string().trim().max(1000).optional(),
  })
  .refine(
    (d) => d.decision !== 'RECHAZADO' || Boolean(d.observacionAdmin?.trim()),
    {
      message: 'Indica el motivo del rechazo.',
      path: ['observacionAdmin'],
    },
  );
export type RevisarEtapaRequest = z.infer<typeof RevisarEtapaRequestSchema>;

export const CrearProyectoTareaRequestSchema = z.object({
  asignadoAId: IdSchema,
  etapaId: IdSchema.nullable().optional(),
  titulo: z.string().trim().min(3, 'Escribe un título de tarea.').max(160),
  descripcion: z.string().trim().max(1000).nullable().optional(),
  fechaLimite: YmdDateSchema,
});
export type CrearProyectoTareaRequest = z.infer<
  typeof CrearProyectoTareaRequestSchema
>;

export const CargaProyectoBecarioSchema = z.object({
  becarioId: IdSchema,
  nombre: z.string(),
  documento: z.string(),
  programa: z.string(),
  proyectosActivos: z.number().int().min(0),
  tareasPendientes: z.number().int().min(0),
  tareasVencidas: z.number().int().min(0),
});
export type CargaProyectoBecario = z.infer<typeof CargaProyectoBecarioSchema>;

export const ProyectosCargaResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  becarios: z.array(CargaProyectoBecarioSchema),
});
export type ProyectosCargaResponse = z.infer<
  typeof ProyectosCargaResponseSchema
>;

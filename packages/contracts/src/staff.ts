import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema, YmdDateSchema } from './common';
import { EstadoSolicitudStaffSchema } from './enums';
import { PeriodoVisibleItemSchema } from './asistencia';

export const IntegranteJornadaStaffSchema = z.object({
  id: IdSchema,
  nombre: z.string(),
  correo: z.string().nullable(),
  programa: z.string(),
  esYo: z.boolean(),
});
export type IntegranteJornadaStaff = z.infer<typeof IntegranteJornadaStaffSchema>;

export const JornadaStaffBecarioSchema = z.object({
  id: IdSchema,
  orden: z.number().int().min(1),
  fechaIso: YmdDateSchema,
  fechaTexto: z.string(),
  diaSemana: z.string(),
  horaInicio: z.string(),
  horaFin: z.string(),
  cantidadRequerida: z.number().int().min(1),
  estoyAsignado: z.boolean(),
  integrantes: z.array(IntegranteJornadaStaffSchema),
});
export type JornadaStaffBecario = z.infer<typeof JornadaStaffBecarioSchema>;

export const ApoyoStaffBecarioSchema = z.object({
  id: IdSchema,
  nombreEvento: z.string(),
  descripcion: z.string(),
  observacionAdmin: z.string().nullable(),
  respondidaEnIso: IsoDateTimeSchema,
  dependencia: z.object({
    nombre: z.string(),
    responsable: z.string(),
    email: z.string().nullable(),
  }),
  jornadas: z.array(JornadaStaffBecarioSchema),
});
export type ApoyoStaffBecario = z.infer<typeof ApoyoStaffBecarioSchema>;

export const BecarioApoyosStaffResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  apoyos: z.array(ApoyoStaffBecarioSchema),
});
export type BecarioApoyosStaffResponse = z.infer<
  typeof BecarioApoyosStaffResponseSchema
>;

export const JornadaSolicitudInputSchema = z.object({
  fecha: YmdDateSchema,
  horaInicio: z.string().trim().min(1, 'Selecciona la hora de inicio.'),
  horaFin: z.string().trim().min(1, 'Selecciona la hora de finalización.'),
  cantidadRequerida: z.coerce
    .number()
    .int()
    .min(1, 'Solicita al menos 1 becario por jornada.')
    .max(50, 'Máximo 50 becarios por jornada.'),
});
export type JornadaSolicitudInput = z.infer<typeof JornadaSolicitudInputSchema>;

export const CrearSolicitudStaffRequestSchema = z.object({
  dependenciaId: IdSchema.optional(),
  nombreEvento: z.string().trim().min(3, 'Ingresa el nombre del evento o apoyo.').max(160),
  descripcion: z
    .string()
    .trim()
    .min(5, 'Describe brevemente las funciones o lugar del apoyo.')
    .max(1000),
  jornadas: z
    .array(JornadaSolicitudInputSchema)
    .min(1, 'Agrega al menos una jornada para la actividad.')
    .max(15, 'Máximo 15 jornadas por solicitud.'),
});
export type CrearSolicitudStaffRequest = z.infer<
  typeof CrearSolicitudStaffRequestSchema
>;

export const AprobarSolicitudStaffRequestSchema = z.object({
  asignacionesPorJornada: z
    .array(
      z.object({
        jornadaId: IdSchema,
        becarioIds: z.array(IdSchema).min(1, 'Cada jornada requiere al menos un becario.'),
      }),
    )
    .min(1, 'Incluye al menos una jornada con becarios asignados.'),
  observacionAdmin: z.string().trim().max(500).optional(),
});
export type AprobarSolicitudStaffRequest = z.infer<
  typeof AprobarSolicitudStaffRequestSchema
>;

export const RechazarSolicitudStaffRequestSchema = z.object({
  observacionAdmin: z.string().trim().max(500).optional(),
});
export type RechazarSolicitudStaffRequest = z.infer<
  typeof RechazarSolicitudStaffRequestSchema
>;

export const EvaluacionBecarioStaffSchema = z.object({
  becarioId: IdSchema,
  calificacion: z
    .number()
    .int('La calificación debe ser un número entero.')
    .min(1, 'La calificación mínima es 1.')
    .max(5, 'La calificación máxima es 5.'),
  observacion: z
    .string()
    .trim()
    .max(500, 'La observación no debe superar 500 caracteres.')
    .nullable()
    .optional(),
});
export type EvaluacionBecarioStaff = z.infer<typeof EvaluacionBecarioStaffSchema>;

export const GuardarValoracionesStaffRequestSchema = z.object({
  jornadaId: IdSchema,
  evaluaciones: z
    .array(EvaluacionBecarioStaffSchema)
    .min(1, 'Califica al menos un becario antes de guardar.')
    .max(100, 'Máximo 100 valoraciones por jornada.'),
});
export type GuardarValoracionesStaffRequest = z.infer<
  typeof GuardarValoracionesStaffRequestSchema
>;

export const BecarioDisponibleStaffSchema = z.object({
  id: IdSchema,
  documento: z.string(),
  nombre: z.string(),
  programa: z.string(),
  promocion: z.string().nullable(),
  correo: z.string().nullable(),
  contacto: z.string().nullable(),
  calificacion: z.number().int().min(1).max(5).nullable().optional(),
  observacion: z.string().nullable().optional(),
  evaluadoEn: IsoDateTimeSchema.nullable().optional(),
});
export type BecarioDisponibleStaff = z.infer<typeof BecarioDisponibleStaffSchema>;

export const JornadaSolicitudItemSchema = z.object({
  id: IdSchema,
  orden: z.number().int().min(1),
  fechaIso: YmdDateSchema,
  fechaTexto: z.string(),
  diaSemana: z.string(),
  horaInicio: z.string(),
  horaFin: z.string(),
  cantidadRequerida: z.number().int().min(1),
  asignados: z.array(BecarioDisponibleStaffSchema),
  valoracionPendiente: z.boolean(),
});
export type JornadaSolicitudItem = z.infer<typeof JornadaSolicitudItemSchema>;

export const SolicitudStaffItemSchema = z.object({
  id: IdSchema,
  nombreEvento: z.string(),
  descripcion: z.string(),
  estado: EstadoSolicitudStaffSchema,
  observacionAdmin: z.string().nullable(),
  dependencia: z.object({
    id: IdSchema,
    nombre: z.string(),
    responsable: z.string(),
    email: z.string().nullable(),
    esInstitucional: z.boolean(),
  }),
  jornadas: z.array(JornadaSolicitudItemSchema),
});
export type SolicitudStaffItem = z.infer<typeof SolicitudStaffItemSchema>;

export const SolicitudesStaffResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  solicitudes: z.array(SolicitudStaffItemSchema),
  catalogoBecarios: z.array(BecarioDisponibleStaffSchema),
  dependencias: z
    .array(
      z.object({
        id: IdSchema,
        nombre: z.string(),
      }),
    )
    .optional(),
});
export type SolicitudesStaffResponse = z.infer<
  typeof SolicitudesStaffResponseSchema
>;

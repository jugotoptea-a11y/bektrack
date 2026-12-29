import { z } from 'zod';
import { IdSchema, YmdDateSchema } from './common';
import { EstadoRegistroSchema } from './enums';
import { PeriodoVisibleItemSchema } from './asistencia';

export const RegistroHorasItemSchema = z.object({
  id: IdSchema,
  becarioId: IdSchema,
  becarioNombre: z.string(),
  becarioDocumento: z.string(),
  dependenciaId: IdSchema,
  dependenciaNombre: z.string(),
  fechaIso: YmdDateSchema,
  horas: z.number().positive(),
  actividad: z.string(),
  diasSemana: z.string().nullable(),
  responsable: z.string().nullable(),
  calificacion: z.number().int().min(1).max(5).nullable(),
  comentario: z.string().nullable(),
  estado: EstadoRegistroSchema,
});
export type RegistroHorasItem = z.infer<typeof RegistroHorasItemSchema>;

export const BecarioHorasResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  resumen: z.object({
    horasRegistro: z.number().min(0),
    requeridas: z.number().int().positive(),
    porcentaje: z.number().int().min(0).max(100),
  }),
  registros: z.array(RegistroHorasItemSchema),
});
export type BecarioHorasResponse = z.infer<typeof BecarioHorasResponseSchema>;

export const RegistrarHorasRequestSchema = z.object({
  documento: z.string().trim().min(5, 'Selecciona un becario válido.'),
  dependenciaId: IdSchema.optional(),
  fecha: YmdDateSchema,
  horas: z.coerce
    .number()
    .finite('Ingresa un número válido de horas.')
    .positive('Ingresa una cantidad de horas mayor a 0.')
    .max(500, 'El valor máximo por registro es 500 horas.'),
  actividad: z
    .string()
    .trim()
    .min(5, 'Describe brevemente la actividad realizada.')
    .max(1000),
  diasSemana: z.string().trim().max(120).nullable().optional(),
  responsable: z.string().trim().max(120).nullable().optional(),
  calificacion: z
    .number()
    .int('La calificación debe ser un entero entre 1 y 5.')
    .min(1)
    .max(5)
    .nullable()
    .optional(),
  comentario: z.string().trim().max(500).nullable().optional(),
});
export type RegistrarHorasRequest = z.infer<typeof RegistrarHorasRequestSchema>;

export const ConteoHorasFilaSchema = z.object({
  becarioId: IdSchema,
  documento: z.string(),
  nombre: z.string(),
  activo: z.boolean(),
  promocion: z.string(),
  programa: z.string(),
  semestre: z.number().int().nullable(),
  horasRegistro: z.number().min(0),
  cantidadStaff: z.number().int().min(0),
  requeridas: z.number().int().positive(),
  porcentaje: z.number().int().min(0).max(100),
});
export type ConteoHorasFila = z.infer<typeof ConteoHorasFilaSchema>;

export const ConteoHorasAdminResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  filas: z.array(ConteoHorasFilaSchema),
});
export type ConteoHorasAdminResponse = z.infer<typeof ConteoHorasAdminResponseSchema>;

export const BecarioAsignadoDependenciaSchema = z.object({
  id: IdSchema,
  documento: z.string(),
  nombre: z.string(),
  programa: z.string(),
  horasRegistradasPeriodo: z.number().min(0),
  horasRequeridas: z.number().int().positive(),
});
export type BecarioAsignadoDependencia = z.infer<typeof BecarioAsignadoDependenciaSchema>;

export const DependenciaInicioResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  dependencia: z.object({
    id: IdSchema,
    nombre: z.string(),
    responsable: z.string(),
    email: z.string().nullable(),
    esInstitucional: z.boolean(),
  }),
  kpis: z.object({
    becariosAsignados: z.number().int().min(0),
    registrosEnviados: z.number().int().min(0),
    horasRegistradas: z.number().min(0),
    solicitudesStaff: z.number().int().min(0),
    valoracionesPendientes: z.number().int().min(0),
  }),
  becariosAsignados: z.array(BecarioAsignadoDependenciaSchema),
});
export type DependenciaInicioResponse = z.infer<typeof DependenciaInicioResponseSchema>;

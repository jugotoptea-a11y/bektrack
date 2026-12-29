import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common';

export const PeriodoAcademicoItemSchema = z.object({
  id: IdSchema,
  codigo: z.string(),
  nombre: z.string(),
  activo: z.boolean(),
  visibleAdmin: z.boolean(),
  visibleBecario: z.boolean(),
  visibleDependencia: z.boolean(),
  creadoEnIso: IsoDateTimeSchema,
});
export type PeriodoAcademicoItem = z.infer<typeof PeriodoAcademicoItemSchema>;

export const CrearPeriodoRequestSchema = z.object({
  codigo: z
    .string()
    .trim()
    .regex(/^\d{4}-[12]$/, 'Usa formato YYYY-1 o YYYY-2 (ej. 2026-2, 2027-1).'),
  nombre: z.string().trim().min(3, 'Escribe un nombre descriptivo.').max(120),
  activarAhora: z.boolean().optional().default(false),
});
export type CrearPeriodoRequest = z.infer<typeof CrearPeriodoRequestSchema>;

export const ActualizarPeriodoRequestSchema = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('ACTIVAR'),
  }),
  z.object({
    accion: z.literal('VISIBILIDAD'),
    campo: z.enum(['visibleAdmin', 'visibleBecario', 'visibleDependencia']),
    valor: z.boolean(),
  }),
]);
export type ActualizarPeriodoRequest = z.infer<
  typeof ActualizarPeriodoRequestSchema
>;

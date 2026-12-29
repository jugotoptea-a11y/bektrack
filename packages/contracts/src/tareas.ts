import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema } from './common';
import { EstadoTareaSchema } from './enums';

export const TareaItemSchema = z.object({
  id: IdSchema,
  titulo: z.string(),
  descripcion: z.string().nullable(),
  fechaLimiteIso: IsoDateTimeSchema,
  estado: EstadoTareaSchema,
  creadoEnIso: IsoDateTimeSchema,
});
export type TareaItem = z.infer<typeof TareaItemSchema>;

export const CrearTareaRequestSchema = z.object({
  titulo: z.string().trim().min(3, 'El título debe tener al menos 3 caracteres.').max(160),
  descripcion: z.string().trim().max(1000).nullable().optional(),
  fechaLimite: z.string().trim().min(1, 'Selecciona una fecha límite.'),
});
export type CrearTareaRequest = z.infer<typeof CrearTareaRequestSchema>;

export const ActualizarTareaRequestSchema = z.object({
  estado: EstadoTareaSchema,
});
export type ActualizarTareaRequest = z.infer<typeof ActualizarTareaRequestSchema>;

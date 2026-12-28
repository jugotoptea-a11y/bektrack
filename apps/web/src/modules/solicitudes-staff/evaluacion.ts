import { z } from 'zod';

export const EvaluacionBecarioSchema = z.object({
  becarioId: z.string().min(1, 'Becario inválido.'),
  calificacion: z
    .number()
    .int('La calificación debe ser un número entero.')
    .min(1, 'La calificación mínima es 1.')
    .max(5, 'La calificación máxima es 5.'),
  observacion: z
    .string()
    .trim()
    .max(500, 'La observación no debe superar 500 caracteres.')
    .optional()
    .transform((v) => v || null),
});

export const EvaluacionesJornadaSchema = z.object({
  solicitudId: z.string().min(1),
  jornadaId: z.string().min(1),
  evaluaciones: z
    .array(EvaluacionBecarioSchema)
    .min(1, 'Califica al menos un becario antes de guardar.')
    .max(100, 'Máximo 100 valoraciones por jornada.'),
});

export type EvaluacionBecarioInput = z.input<typeof EvaluacionBecarioSchema>;
export type EvaluacionesJornadaInput = z.input<typeof EvaluacionesJornadaSchema>;

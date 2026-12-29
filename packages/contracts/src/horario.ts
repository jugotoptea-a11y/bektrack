import { z } from 'zod';

export const DIA_HORARIO_VALUES = [
  'LUNES',
  'MARTES',
  'MIERCOLES',
  'JUEVES',
  'VIERNES',
  'SABADO',
] as const;
export const DiaHorarioSchema = z.enum(DIA_HORARIO_VALUES);
export type DiaHorario = z.infer<typeof DiaHorarioSchema>;

export const ScheduleBlockSchema = z.object({
  id: z.number().int(),
  dia: z.string(),
  horaInicio: z.string(),
  horaFin: z.string(),
  horaInicioMin: z.number().int(),
  horaFinMin: z.number().int(),
  materia: z.string(),
  docente: z.string().nullable(),
  codigoClase: z.string().nullable(),
  periodo: z.string().nullable(),
});
export type ScheduleBlock = z.infer<typeof ScheduleBlockSchema>;

export const StudentDisponibilidadItemSchema = z.object({
  id: z.string(),
  nombreCompleto: z.string(),
  promo: z.string().nullable(),
  programa: z.string().nullable(),
  correo: z.string().nullable(),
  contacto: z.string().nullable(),
  municipio: z.string().nullable(),
  disponible: z.boolean(),
  clasesEnRango: z.number().int().min(0),
  schedules: z.array(ScheduleBlockSchema),
});
export type StudentDisponibilidadItem = z.infer<
  typeof StudentDisponibilidadItemSchema
>;

export const HorarioDisponibilidadQuerySchema = z.object({
  dia: DiaHorarioSchema.optional(),
  horaInicio: z.string().trim().optional(),
  horaFin: z.string().trim().optional(),
  promo: z.string().trim().optional(),
  q: z.string().trim().max(120).optional(),
  soloDisponibles: z.boolean().optional().default(true),
});
export type HorarioDisponibilidadQuery = z.infer<
  typeof HorarioDisponibilidadQuerySchema
>;

export const HorarioDisponibilidadResponseSchema = z.object({
  promociones: z.array(z.string()),
  totalEstudiantes: z.number().int().min(0),
  totalCoincidencias: z.number().int().min(0),
  estudiantes: z.array(StudentDisponibilidadItemSchema),
  webOnlyNotice: z.string(),
});
export type HorarioDisponibilidadResponse = z.infer<
  typeof HorarioDisponibilidadResponseSchema
>;

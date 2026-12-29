import { z } from 'zod';
import { PeriodoVisibleItemSchema } from './asistencia';

export const MetricasResumenSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  becariosActivos: z.number().int().min(0),
  becariosInactivos: z.number().int().min(0),
  totalHoras: z.number().min(0),
  registrosHorasCount: z.number().int().min(0),
  dependenciasActivas: z.number().int().min(0),
  solicitudesPendientes: z.number().int().min(0),
  solicitudesAprobadas: z.number().int().min(0),
  apoyosStaffAsignados: z.number().int().min(0),
  promedioEvaluacionStaff: z.number().nullable(),
  evaluacionesStaffCount: z.number().int().min(0),
  eventosTotal: z.number().int().min(0),
  tareasPendientes: z.number().int().min(0),
  proyectosActivos: z.number().int().min(0),
  etapasRevision: z.number().int().min(0),
  tareasVencidas: z.number().int().min(0),
});
export type MetricasResumen = z.infer<typeof MetricasResumenSchema>;

import { z } from 'zod';
import { IdSchema, IsoDateTimeSchema, YmdDateSchema } from './common';
import { EstadoEventoSchema, TipoEscaneoSchema } from './enums';

export const HORA_EVENTO_REGEX = /^(?:[01]\d|2[0-3]):[0-5]\d$/;

export const HoraEventoContractSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || HORA_EVENTO_REGEX.test(v), {
    message: 'Usa formato HH:mm válido (00:00 a 23:59).',
  });

export const QrLoteTokenSchema = z.object({
  token: z.string().min(1),
  nbfMs: z.number().int().positive(),
  expMs: z.number().int().positive(),
});
export type QrLoteToken = z.infer<typeof QrLoteTokenSchema>;

export const QrLoteResponseSchema = z.object({
  serverEpochMs: z.number().int().positive(),
  pasoMs: z.number().int().positive(),
  vigenciaMs: z.number().int().positive(),
  tokens: z.array(QrLoteTokenSchema).min(1),
});
export type QrLoteResponse = z.infer<typeof QrLoteResponseSchema>;

export const EscanearQrRequestSchema = z.object({
  eventoId: IdSchema,
  token: z.string().trim().min(1).max(300),
  tipo: TipoEscaneoSchema,
});
export type EscanearQrRequest = z.infer<typeof EscanearQrRequestSchema>;

export const EscanearQrResponseSchema = z.discriminatedUnion('estado', [
  z.object({
    estado: z.literal('ok'),
    nombre: z.string(),
    documento: z.string(),
  }),
  z.object({
    estado: z.literal('duplicado'),
    mensaje: z.string(),
  }),
  z.object({
    estado: z.literal('error'),
    mensaje: z.string(),
  }),
]);
export type EscanearQrResponse = z.infer<typeof EscanearQrResponseSchema>;

export const TipoConvocatoriaSchema = z.enum([
  'GENERAL',
  'PROMOCION',
  'PROGRAMA',
  'MUNICIPIO',
  'MANUAL',
]);
export type TipoConvocatoria = z.infer<typeof TipoConvocatoriaSchema>;

const EventoInputBaseSchema = z.object({
  nombre: z.string().trim().min(3, 'Escribe un nombre de al menos 3 caracteres.').max(140),
  fecha: YmdDateSchema,
  horaInicio: HoraEventoContractSchema.default(''),
  horaFin: HoraEventoContractSchema.default(''),
  lugar: z.string().trim().min(2, 'Indica la ubicación del evento.').max(160),
  notas: z.string().trim().max(500).nullable().optional(),
  tipoConvocatoria: TipoConvocatoriaSchema.optional().default('GENERAL'),
  filtroValor: z.string().trim().max(120).optional().default(''),
  becariosManuales: z.array(IdSchema).optional().default([]),
});

export const CrearEventoRequestSchema = EventoInputBaseSchema.refine(
  (d) => !(d.horaInicio && d.horaFin && d.horaFin <= d.horaInicio),
  {
    message: 'La hora de fin debe ser posterior a la hora de inicio.',
    path: ['horaFin'],
  },
);
export type CrearEventoRequest = z.infer<typeof CrearEventoRequestSchema>;

export const EditarEventoRequestSchema = EventoInputBaseSchema.extend({
  actualizarConvocados: z.boolean().optional().default(false),
  accion: z.enum(['EDITAR', 'REACTIVAR']).optional().default('EDITAR'),
}).refine(
  (d) =>
    d.accion === 'REACTIVAR' ||
    !(d.horaInicio && d.horaFin && d.horaFin <= d.horaInicio),
  {
    message: 'La hora de fin debe ser posterior a la hora de inicio.',
    path: ['horaFin'],
  },
);
export type EditarEventoRequest = z.infer<typeof EditarEventoRequestSchema>;

export const EstadoAsistenciaBecarioSchema = z.enum([
  'COMPLETA',
  'PARCIAL',
  'AUSENTE',
]);
export type EstadoAsistenciaBecario = z.infer<typeof EstadoAsistenciaBecarioSchema>;

export const EventoResumenSchema = z.object({
  id: IdSchema,
  nombre: z.string(),
  fechaIso: YmdDateSchema,
  horaInicio: z.string(),
  horaFin: z.string(),
  lugar: z.string(),
  notas: z.string().nullable(),
  estado: EstadoEventoSchema,
  criterioConvocatoria: z.string().nullable(),
  convocadosCount: z.number().int().min(0),
  escaneosCount: z.number().int().min(0),
});
export type EventoResumen = z.infer<typeof EventoResumenSchema>;

export const FilaAsistenciaEventoSchema = z.object({
  becarioId: IdSchema,
  nombre: z.string(),
  documento: z.string(),
  programa: z.string(),
  inicioIso: IsoDateTimeSchema.nullable(),
  finIso: IsoDateTimeSchema.nullable(),
  horas: z.number().nullable(),
  estado: EstadoAsistenciaBecarioSchema,
});
export type FilaAsistenciaEvento = z.infer<typeof FilaAsistenciaEventoSchema>;

export const EventoDetalleSchema = z.object({
  evento: z.object({
    id: IdSchema,
    nombre: z.string(),
    fechaIso: YmdDateSchema,
    horaInicio: z.string(),
    horaFin: z.string(),
    lugar: z.string(),
    notas: z.string().nullable(),
    estado: EstadoEventoSchema,
    criterioConvocatoria: z.string().nullable(),
  }),
  conteo: z.object({
    completa: z.number().int().min(0),
    parcial: z.number().int().min(0),
    ausente: z.number().int().min(0),
    total: z.number().int().min(0),
  }),
  filas: z.array(FilaAsistenciaEventoSchema),
});
export type EventoDetalle = z.infer<typeof EventoDetalleSchema>;

export const CalendarioItemTipoSchema = z.enum(['EVENTO', 'STAFF', 'PROYECTO']);
export type CalendarioItemTipo = z.infer<typeof CalendarioItemTipoSchema>;

export const CalendarioItemSchema = z.object({
  id: z.string(),
  tipo: CalendarioItemTipoSchema,
  titulo: z.string(),
  fechaIso: YmdDateSchema,
  horaInicio: z.string(),
  horaFin: z.string(),
  lugar: z.string().optional(),
  notas: z.string().nullable().optional(),
  estado: EstadoEventoSchema.optional(),
  criterioConvocatoria: z.string().nullable().optional(),
  convocadosCount: z.number().int().min(0).optional(),
  escaneosCount: z.number().int().min(0).optional(),
  jornadaOrden: z.number().int().min(1).optional(),
  dependencia: z
    .object({
      nombre: z.string(),
      responsable: z.string().nullable().optional(),
      email: z.string().nullable().optional(),
    })
    .optional(),
  proyectoId: z.string().optional(),
  subtipo: z.enum(['INICIO', 'CIERRE', 'ETAPA', 'TAREA']).optional(),
  href: z.string().optional(),
});
export type CalendarioItem = z.infer<typeof CalendarioItemSchema>;

export const PeriodoVisibleItemSchema = z.object({
  id: IdSchema,
  codigo: z.string(),
  nombre: z.string(),
  activo: z.boolean(),
});
export type PeriodoVisibleItem = z.infer<typeof PeriodoVisibleItemSchema>;

export const CalendarioResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  items: z.array(CalendarioItemSchema),
});
export type CalendarioResponse = z.infer<typeof CalendarioResponseSchema>;

export const HistorialAsistenciaBecarioItemSchema = z.object({
  id: IdSchema,
  nombre: z.string(),
  fechaIso: YmdDateSchema,
  horaInicio: z.string(),
  horaFin: z.string(),
  lugar: z.string(),
  estadoAsistencia: EstadoAsistenciaBecarioSchema,
  estadoEvento: EstadoEventoSchema,
});
export type HistorialAsistenciaBecarioItem = z.infer<
  typeof HistorialAsistenciaBecarioItemSchema
>;

export const BecarioInicioResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  becario: z.object({
    id: IdSchema,
    documento: z.string(),
    programa: z.string(),
    semestre: z.number().int().nullable(),
    dependenciaActiva: z.string().nullable(),
  }),
  resumenHoras: z.object({
    horasRegistro: z.number().min(0),
    requeridas: z.number().int().positive(),
    porcentaje: z.number().int().min(0).max(100),
    cantidadStaff: z.number().int().min(0),
  }),
  disciplinaResumen: z.object({
    llamadosVigentes: z.number().int().min(0),
    excusasPendientes: z.number().int().min(0),
    actasPendientesFirma: z.number().int().min(0),
  }),
  proyectosActivosCount: z.number().int().min(0),
  proximosEventos: z.array(CalendarioItemSchema),
  historialAsistencia: z.array(HistorialAsistenciaBecarioItemSchema),
});
export type BecarioInicioResponse = z.infer<typeof BecarioInicioResponseSchema>;

export const AdminInicioResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  kpis: z.object({
    becariosActivos: z.number().int().min(0),
    solicitudesStaffPendientes: z.number().int().min(0),
    horasSocialesAcumuladas: z.number().min(0),
    tareasPendientes: z.number().int().min(0),
    eventosActivos: z.number().int().min(0),
    excusasPendientes: z.number().int().min(0),
    proyectosActivos: z.number().int().min(0),
  }),
});
export type AdminInicioResponse = z.infer<typeof AdminInicioResponseSchema>;

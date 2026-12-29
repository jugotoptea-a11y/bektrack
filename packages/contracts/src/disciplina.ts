import { z } from 'zod';
import { IdSchema, YmdDateSchema } from './common';
import {
  EstadoActaSchema,
  EstadoExcusaSchema,
  EstadoLlamadoSchema,
} from './enums';
import { PeriodoVisibleItemSchema } from './asistencia';

export const TipoEventoLlamadoSchema = z.enum([
  'Reunión',
  'Apoyo Staff',
  'Institucional / Manual',
]);
export type TipoEventoLlamado = z.infer<typeof TipoEventoLlamadoSchema>;

export const EstadoEtiquetaActaSchema = z.enum([
  'Firmada',
  'No firmada',
  'Revocada',
  'Anulada',
]);
export type EstadoEtiquetaActa = z.infer<typeof EstadoEtiquetaActaSchema>;

export const SOPORTE_EXCUSA_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;
export const SoporteExcusaMimeSchema = z.enum(SOPORTE_EXCUSA_MIMES);

export const ExcusaBecarioItemSchema = z.object({
  id: IdSchema,
  motivo: z.string(),
  estado: EstadoExcusaSchema,
  observacionAdmin: z.string().nullable(),
  soporteNombre: z.string(),
  soporteMime: z.string(),
  creadoEnIso: YmdDateSchema,
  origenTitulo: z.string().nullable(),
});
export type ExcusaBecarioItem = z.infer<typeof ExcusaBecarioItemSchema>;

export const LlamadoBecarioItemSchema = z.object({
  id: IdSchema,
  fechaIso: YmdDateSchema,
  tipoEvento: TipoEventoLlamadoSchema,
  motivo: z.string(),
  estado: EstadoLlamadoSchema,
  motivoAnulacion: z.string().nullable(),
});
export type LlamadoBecarioItem = z.infer<typeof LlamadoBecarioItemSchema>;

export const LlamadoActaBecarioSchema = z.object({
  id: IdSchema,
  fechaIso: YmdDateSchema,
  tipoEvento: TipoEventoLlamadoSchema,
  motivo: z.string(),
});
export type LlamadoActaBecario = z.infer<typeof LlamadoActaBecarioSchema>;

export const ActaBecarioItemSchema = z.object({
  id: IdSchema,
  numeroCiclo: z.number().int().min(1),
  numeroAparicion: z.number().int().min(1).nullable(),
  estado: z.enum(['PENDIENTE', 'FIRMADA']),
  fechaIso: YmdDateSchema,
  tienePdf: z.boolean(),
  archivoNombre: z.string().nullable(),
  puedeFirmar: z.boolean(),
  versionDocumento: z.string(),
  firmadaEnIso: YmdDateSchema.nullable(),
  observaciones: z.string().nullable(),
  llamados: z.array(LlamadoActaBecarioSchema),
});
export type ActaBecarioItem = z.infer<typeof ActaBecarioItemSchema>;

export const DisciplinaBecarioResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  excusas: z.array(ExcusaBecarioItemSchema),
  llamados: z.array(LlamadoBecarioItemSchema),
  actas: z.array(ActaBecarioItemSchema),
  opcionesExcusa: z.object({
    eventos: z.array(
      z.object({
        id: IdSchema,
        nombre: z.string(),
        fechaIso: YmdDateSchema,
      }),
    ),
    jornadasStaff: z.array(
      z.object({
        id: IdSchema,
        titulo: z.string(),
        fechaIso: YmdDateSchema,
      }),
    ),
  }),
});
export type DisciplinaBecarioResponse = z.infer<
  typeof DisciplinaBecarioResponseSchema
>;

export const ExcusaUploadIntentRequestSchema = z
  .object({
    nombreArchivo: z.string().trim().min(1).max(200),
    mime: SoporteExcusaMimeSchema,
    tamano: z.number().int().positive().max(3 * 1024 * 1024),
    eventoId: IdSchema.nullable().optional(),
    jornadaStaffId: IdSchema.nullable().optional(),
  })
  .refine((d) => !(d.eventoId && d.jornadaStaffId), {
    message: 'Selecciona solo una reunión o una jornada Staff, no ambas.',
  });
export type ExcusaUploadIntentRequest = z.infer<
  typeof ExcusaUploadIntentRequestSchema
>;

export const ExcusaUploadCommitRequestSchema = z
  .object({
    intentId: IdSchema,
    nombreArchivo: z.string().trim().min(1).max(200),
    motivo: z
      .string()
      .trim()
      .min(10, 'Describe el motivo de la excusa (mínimo 10 caracteres).')
      .max(1000),
    eventoId: IdSchema.nullable().optional(),
    jornadaStaffId: IdSchema.nullable().optional(),
  })
  .refine((d) => !(d.eventoId && d.jornadaStaffId), {
    message: 'Selecciona solo una reunión o una jornada Staff, no ambas.',
  });
export type ExcusaUploadCommitRequest = z.infer<
  typeof ExcusaUploadCommitRequestSchema
>;

export const FirmarActaBecarioRequestSchema = z.object({
  aceptacion: z.literal(true, {
    errorMap: () => ({
      message: 'Debes confirmar que leíste y aceptas el acta de compromiso.',
    }),
  }),
  versionDocumento: z.string().trim().min(1, 'Falta la versión del documento.'),
});
export type FirmarActaBecarioRequest = z.infer<
  typeof FirmarActaBecarioRequestSchema
>;

export const CerrarJornadaStaffRequestSchema = z.object({
  ausentes: z.array(IdSchema).max(100),
});
export type CerrarJornadaStaffRequest = z.infer<
  typeof CerrarJornadaStaffRequestSchema
>;

export const RevisarExcusaRequestSchema = z.object({
  decision: z.enum(['APROBADA', 'RECHAZADA']),
  observacion: z.string().trim().max(500).optional(),
});
export type RevisarExcusaRequest = z.infer<typeof RevisarExcusaRequestSchema>;

export const EmitirLlamadoManualRequestSchema = z.object({
  becarioId: IdSchema,
  motivo: z.string().trim().min(5, 'Describe el motivo del llamado.').max(500),
});
export type EmitirLlamadoManualRequest = z.infer<
  typeof EmitirLlamadoManualRequestSchema
>;

export const LevantarLlamadoRequestSchema = z.object({
  motivoAnulacion: z
    .string()
    .trim()
    .min(3, 'Indica el motivo para levantar el llamado.')
    .max(500),
});
export type LevantarLlamadoRequest = z.infer<typeof LevantarLlamadoRequestSchema>;

export const ActaUploadIntentRequestSchema = z.object({
  actaId: IdSchema,
  nombreArchivo: z.string().trim().min(1).max(200),
  mime: z.literal('application/pdf'),
  tamano: z.number().int().positive().max(3 * 1024 * 1024),
});
export type ActaUploadIntentRequest = z.infer<typeof ActaUploadIntentRequestSchema>;

export const ActaUploadCommitRequestSchema = z.object({
  actaId: IdSchema,
  intentId: IdSchema.nullable().optional(),
  nombreArchivo: z.string().trim().min(1).max(200).optional(),
  fechaGeneracion: YmdDateSchema,
  llamadoIds: z
    .array(IdSchema)
    .length(3, 'Debes seleccionar exactamente 3 llamados vigentes distintos.')
    .refine((ids) => new Set(ids).size === 3, {
      message: 'Los 3 llamados deben ser distintos.',
    }),
  visibleBecario: z.boolean().default(false),
});
export type ActaUploadCommitRequest = z.infer<typeof ActaUploadCommitRequestSchema>;

export const CambiarVisibilidadActaRequestSchema = z.object({
  visible: z.boolean(),
});
export type CambiarVisibilidadActaRequest = z.infer<
  typeof CambiarVisibilidadActaRequestSchema
>;

export const MarcarActaFirmadaRequestSchema = z.object({
  observaciones: z.string().trim().max(1000).optional(),
});
export type MarcarActaFirmadaRequest = z.infer<
  typeof MarcarActaFirmadaRequestSchema
>;

export const RevocarActaRequestSchema = z.object({
  motivo: z
    .string()
    .trim()
    .min(3, 'Indica un motivo de 3 a 1000 caracteres.')
    .max(1000),
  recrearBorrador: z.boolean().optional().default(false),
});
export type RevocarActaRequest = z.infer<typeof RevocarActaRequestSchema>;

export const ExcusaAdminFilaSchema = z.object({
  id: IdSchema,
  becarioId: IdSchema,
  becarioNombre: z.string(),
  documento: z.string(),
  motivo: z.string(),
  estado: EstadoExcusaSchema,
  observacionAdmin: z.string().nullable(),
  soporteNombre: z.string(),
  soporteMime: z.string(),
  creadoEnIso: YmdDateSchema,
  origenTitulo: z.string().nullable(),
});
export type ExcusaAdminFila = z.infer<typeof ExcusaAdminFilaSchema>;

export const LlamadoAdminFilaSchema = z.object({
  id: IdSchema,
  becarioId: IdSchema,
  promocion: z.string(),
  documento: z.string(),
  becarioNombre: z.string(),
  correo: z.string(),
  semestre: z.number().int().nullable(),
  fechaIso: YmdDateSchema,
  tipoEvento: TipoEventoLlamadoSchema,
  motivo: z.string(),
  motivoDetalle: z.string(),
  estado: EstadoLlamadoSchema,
  motivoAnulacion: z.string().nullable(),
  actaActivaId: IdSchema.nullable(),
  vinculadoActaActiva: z.boolean(),
});
export type LlamadoAdminFila = z.infer<typeof LlamadoAdminFilaSchema>;

export const ActaAdminFilaSchema = z.object({
  id: IdSchema,
  becarioId: IdSchema,
  numeroAparicion: z.number().int().min(1).nullable(),
  numeroCiclo: z.number().int().min(1),
  promocion: z.string(),
  documento: z.string(),
  becarioNombre: z.string(),
  correo: z.string(),
  semestre: z.number().int().nullable(),
  fechaIso: YmdDateSchema,
  fechaGeneracionIso: YmdDateSchema.nullable(),
  estado: EstadoActaSchema,
  estadoEtiqueta: EstadoEtiquetaActaSchema,
  emitida: z.boolean(),
  tienePdf: z.boolean(),
  archivoNombre: z.string().nullable(),
  visibleBecario: z.boolean(),
  revocada: z.boolean(),
  firmadaEnIso: YmdDateSchema.nullable(),
  observaciones: z.string().nullable(),
  motivoAnulacion: z.string().nullable(),
  motivoRevocacion: z.string().nullable(),
  llamadosVinculadosIds: z.array(IdSchema),
  creadoEnTexto: z.string(),
});
export type ActaAdminFila = z.infer<typeof ActaAdminFilaSchema>;

export const DisciplinaAdminResponseSchema = z.object({
  periodo: PeriodoVisibleItemSchema.nullable(),
  periodosVisibles: z.array(PeriodoVisibleItemSchema),
  excusas: z.array(ExcusaAdminFilaSchema),
  llamados: z.array(LlamadoAdminFilaSchema),
  actas: z.array(ActaAdminFilaSchema),
  becariosActivos: z.array(
    z.object({
      id: IdSchema,
      nombre: z.string(),
      documento: z.string(),
    }),
  ),
});
export type DisciplinaAdminResponse = z.infer<
  typeof DisciplinaAdminResponseSchema
>;

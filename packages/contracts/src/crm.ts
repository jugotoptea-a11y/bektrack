import { z } from 'zod';
import {
  IdSchema,
  IsoDateTimeSchema,
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
  YmdDateSchema,
  utf8ByteLength,
} from './common';

export const SERVICIO_PERIODO_VALUES = [
  'En curso',
  'Cumplido',
  'Pendiente',
  'Exonerado',
] as const;
export const ServicioPeriodoSchema = z.enum(SERVICIO_PERIODO_VALUES);
export type ServicioPeriodo = z.infer<typeof ServicioPeriodoSchema>;

export const BecarioCrmItemSchema = z.object({
  id: IdSchema,
  documento: z.string(),
  nombre: z.string(),
  email: z.string().nullable(),
  activo: z.boolean(),
  promocion: z.string(),
  programa: z.string(),
  semestre: z.number().int().nullable(),
  municipio: z.string().nullable(),
  nivelIngles: z.string().nullable(),
  telefono: z.string().nullable(),
  horasRequeridas: z.number().int().positive(),
  servicioPeriodoLectivo: z.string(),
  dependenciaActiva: z.string().nullable(),
  horasRegistradas: z.number().min(0),
  porcentajeHoras: z.number().int().min(0).max(100),
});
export type BecarioCrmItem = z.infer<typeof BecarioCrmItemSchema>;

export const CrearBecarioRequestSchema = z.object({
  nombre: z.string().trim().min(3, 'El nombre debe tener al menos 3 caracteres.').max(160),
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido.'),
  documento: z.string().trim().min(5, 'El documento debe tener al menos 5 caracteres.').max(40),
  promocion: z.string().trim().max(40).nullable().optional(),
  programa: z.string().trim().min(3, 'Indica el programa académico.').max(160),
  semestre: z.coerce.number().int().min(1).max(12).nullable().optional(),
  municipio: z.string().trim().max(120).nullable().optional(),
  nivelIngles: z.string().trim().max(40).nullable().optional(),
  telefono: z.string().trim().max(40).nullable().optional(),
  horasRequeridas: z.coerce.number().int().min(1).max(1000).default(100),
});
export type CrearBecarioRequest = z.infer<typeof CrearBecarioRequestSchema>;

export const EditarBecarioRequestSchema = CrearBecarioRequestSchema.extend({
  nuevaClave: z
    .string()
    .optional()
    .transform((v) => v?.trim() ?? ''),
}).refine(
  (d) =>
    d.nuevaClave === '' ||
    (d.nuevaClave.length >= MIN_PASSWORD_LENGTH &&
      utf8ByteLength(d.nuevaClave) <= MAX_PASSWORD_BYTES),
  {
    message: `Si cambias la contraseña, debe tener entre ${MIN_PASSWORD_LENGTH} caracteres y ${MAX_PASSWORD_BYTES} bytes.`,
    path: ['nuevaClave'],
  },
);
export type EditarBecarioRequest = z.infer<typeof EditarBecarioRequestSchema>;

export const CambiarEstadoBecarioRequestSchema = z.object({
  activo: z.boolean(),
  motivo: z.string().trim().max(500).optional(),
});
export type CambiarEstadoBecarioRequest = z.infer<
  typeof CambiarEstadoBecarioRequestSchema
>;

export const PatchBecarioRequestSchema = z.union([
  z.object({
    accion: z.literal('ESTADO'),
    activo: z.boolean(),
    motivo: z.string().trim().max(500).optional(),
  }),
  EditarBecarioRequestSchema,
]);
export type PatchBecarioRequest = z.infer<typeof PatchBecarioRequestSchema>;

export const AgregarSeguimientoRequestSchema = z.object({
  tipo: z.string().trim().min(3, 'Indica el tipo de seguimiento.').max(80),
  nota: z.string().trim().min(3, 'Escribe una nota de al menos 3 caracteres.').max(2000),
});
export type AgregarSeguimientoRequest = z.infer<
  typeof AgregarSeguimientoRequestSchema
>;

export const ActualizarHorasRequeridasRequestSchema = z.object({
  horasRequeridas: z.coerce.number().int().min(1).max(1000),
});
export type ActualizarHorasRequeridasRequest = z.infer<
  typeof ActualizarHorasRequeridasRequestSchema
>;

export const ActualizarServicioPeriodoRequestSchema = z.object({
  estado: ServicioPeriodoSchema,
});
export type ActualizarServicioPeriodoRequest = z.infer<
  typeof ActualizarServicioPeriodoRequestSchema
>;

export const HitoBecarioSchema = z.object({
  id: z.string(),
  tipo: z.enum(['REGISTRO', 'LLAMADO', 'ACTA', 'PROYECTO', 'DEPENDENCIA']),
  fecha: YmdDateSchema,
  titulo: z.string(),
  detalle: z.string(),
});
export type HitoBecarioContract = z.infer<typeof HitoBecarioSchema>;

export const FichaBecarioSchema = z.object({
  id: IdSchema,
  documento: z.string(),
  promocion: z.string().nullable(),
  programa: z.string(),
  semestre: z.number().int().nullable(),
  municipio: z.string().nullable(),
  nivelIngles: z.string().nullable(),
  telefono: z.string().nullable(),
  horasRequeridas: z.number().int().positive(),
  servicioPeriodoLectivo: z.string(),
  usuario: z.object({
    nombre: z.string(),
    email: z.string(),
    activo: z.boolean(),
    motivoDesactivacion: z.string().nullable(),
    desactivadoEnIso: IsoDateTimeSchema.nullable(),
    desactivadoEnTexto: z.string().nullable(),
  }),
  resumen: z.object({
    horasRegistro: z.number().min(0),
    cantidadStaff: z.number().int().min(0),
    total: z.number().min(0),
    requeridas: z.number().int().positive(),
    porcentaje: z.number().int().min(0).max(100),
  }),
  promedioStaff: z.string().nullable(),
  solicitudesStaff: z.array(
    z.object({
      id: IdSchema,
      calificacion: z.number().int().min(1).max(5),
      observacion: z.string().nullable(),
      evaluadoEnTexto: z.string().nullable(),
      eventoNombre: z.string(),
      dependenciaNombre: z.string(),
    }),
  ),
  dependenciasAsignadas: z.array(
    z.object({
      id: IdSchema,
      fechaInicioTexto: z.string(),
      fechaFinTexto: z.string().nullable(),
      motivoCambio: z.string().nullable(),
      dependenciaNombre: z.string(),
      periodoCodigo: z.string().nullable(),
      activa: z.boolean(),
    }),
  ),
  seguimientos: z.array(
    z.object({
      id: IdSchema,
      tipo: z.string(),
      nota: z.string(),
      fechaTexto: z.string(),
    }),
  ),
  hitos: z.array(HitoBecarioSchema).nullable(),
  hitosError: z.string().nullable(),
});
export type FichaBecarioContract = z.infer<typeof FichaBecarioSchema>;

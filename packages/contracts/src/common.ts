import { z } from 'zod';

const utf8Encoder = new TextEncoder();

/**
 * Calcula longitud en bytes UTF-8 sin depender de `node:buffer` (`Buffer.byteLength`).
 * Compatible con Node.js, navegadores y Hermes/React Native.
 */
export function utf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).length;
}

export const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_LENGTH = 8;

export const IdSchema = z.string().trim().min(1).max(128);

export const IsoDateTimeSchema = z.string().datetime({ offset: true });

export const YmdDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Formato de fecha inválido (esperado YYYY-MM-DD).');

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const PaginationMetaSchema = z.object({
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1).max(100),
  total: z.number().int().min(0),
  totalPages: z.number().int().min(0),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

/** Validación de nueva contraseña compartida entre web y móvil (máx. 72 bytes UTF-8 para bcrypt). */
export const NewPasswordSchema = z
  .string()
  .min(MIN_PASSWORD_LENGTH, `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`)
  .refine(
    (v) => utf8ByteLength(v) <= MAX_PASSWORD_BYTES,
    'La nueva contraseña es demasiado larga.',
  );

export const NonEmptyBooleanOkSchema = z.object({
  ok: z.boolean(),
  mensaje: z.string(),
});
export type NonEmptyBooleanOk = z.infer<typeof NonEmptyBooleanOkSchema>;

export const SemverLikeSchema = z
  .string()
  .trim()
  .regex(/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/, 'Versión inválida (esperado x.y.z).');

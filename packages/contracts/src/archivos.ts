import { z } from 'zod';
import { IdSchema } from './common';

export const TipoArchivoPrivadoSchema = z.enum(['excusa', 'acta', 'proyecto']);
export type TipoArchivoPrivado = z.infer<typeof TipoArchivoPrivadoSchema>;

export const UrlDescargaRequestSchema = z.object({
  modo: z.enum(['ver', 'descargar']).optional().default('descargar'),
});
export type UrlDescargaRequest = z.infer<typeof UrlDescargaRequestSchema>;

export const UrlDescargaResponseSchema = z.object({
  url: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
  nombre: z.string(),
  mime: z.string(),
});
export type UrlDescargaResponse = z.infer<typeof UrlDescargaResponseSchema>;

export const UploadIntentResponseSchema = z.object({
  intentId: IdSchema,
  uploadUrl: z.string().url(),
  expiresInSeconds: z.number().int().positive(),
  method: z.literal('PUT'),
  headers: z.record(z.string(), z.string()),
  maxBytes: z.number().int().positive(),
  storageKeyStaging: z.string().min(1),
});
export type UploadIntentResponse = z.infer<typeof UploadIntentResponseSchema>;

import { z } from 'zod';

/** Catálogo cerrado de códigos de error de `/api/v1/*` (SDD §10.3). */
export const ERROR_CODE_VALUES = [
  'VALIDATION_ERROR',
  'UNAUTHORIZED',
  'FORBIDDEN',
  'PASSWORD_CHANGE_REQUIRED',
  'NOT_FOUND',
  'CONFLICT',
  'APP_UPDATE_REQUIRED',
  'RATE_LIMITED',
  'QUOTA_EXCEEDED',
  'SERVICE_UNAVAILABLE',
  'INTERNAL_ERROR',
] as const;

export const ErrorCodeSchema = z.enum(ERROR_CODE_VALUES);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ERROR_HTTP_STATUS: Record<ErrorCode, number> = {
  VALIDATION_ERROR: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  PASSWORD_CHANGE_REQUIRED: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  APP_UPDATE_REQUIRED: 426,
  RATE_LIMITED: 429,
  QUOTA_EXCEEDED: 507,
  SERVICE_UNAVAILABLE: 503,
  INTERNAL_ERROR: 500,
};

export const FieldErrorsSchema = z.record(z.string(), z.array(z.string()));
export type FieldErrors = z.infer<typeof FieldErrorsSchema>;

export const ApiErrorBodySchema = z.object({
  code: ErrorCodeSchema,
  message: z.string(),
  fieldErrors: FieldErrorsSchema.optional(),
  requestId: z.string(),
});
export type ApiErrorBody = z.infer<typeof ApiErrorBodySchema>;

export const ApiErrorEnvelopeSchema = z.object({
  error: ApiErrorBodySchema,
});
export type ApiErrorEnvelope = z.infer<typeof ApiErrorEnvelopeSchema>;

export const ApiMetaSchema = z
  .object({
    page: z.number().int().min(1).optional(),
    pageSize: z.number().int().min(1).max(100).optional(),
    total: z.number().int().min(0).optional(),
    totalPages: z.number().int().min(0).optional(),
    requestId: z.string().optional(),
  })
  .passthrough();
export type ApiMeta = z.infer<typeof ApiMetaSchema>;

export function createApiSuccessEnvelopeSchema<T extends z.ZodTypeAny>(dataSchema: T) {
  return z.object({
    data: dataSchema,
    meta: ApiMetaSchema.optional(),
  });
}

export interface ApiSuccessEnvelope<T> {
  data: T;
  meta?: ApiMeta;
}

import { z } from 'zod';
import { IsoDateTimeSchema } from './common';
import { PlataformaMovilSchema, ProveedorPushSchema } from './enums';

export const EXPO_TOKEN_REGEX = /^(Exponent|Expo)PushToken\[[^\]]+\]$/;

export function esTokenExpoValido(token: string | null | undefined): token is string {
  return typeof token === 'string' && EXPO_TOKEN_REGEX.test(token.trim());
}

export const PushTokenStringSchema = z
  .string()
  .trim()
  .min(1, 'El token push es obligatorio.')
  .max(512);

export const RegisterPushDeviceRequestSchema = z
  .object({
    token: PushTokenStringSchema,
    proveedor: ProveedorPushSchema.default('EXPO'),
    plataforma: PlataformaMovilSchema.optional(),
    deviceId: z.string().trim().min(1).max(160).optional(),
    appVersion: z.string().trim().min(1).max(40).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.proveedor === 'EXPO' && !esTokenExpoValido(data.token)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['token'],
        message: 'Token de Expo Push inválido.',
      });
    }
  });
export type RegisterPushDeviceRequest = z.infer<typeof RegisterPushDeviceRequestSchema>;

export const DeletePushDeviceRequestSchema = z.object({
  token: PushTokenStringSchema,
});
export type DeletePushDeviceRequest = z.infer<typeof DeletePushDeviceRequestSchema>;

export const PushDeviceSchema = z.object({
  id: z.string(),
  proveedor: ProveedorPushSchema,
  plataforma: PlataformaMovilSchema.nullable(),
  activo: z.boolean(),
  ultimoUsoEn: IsoDateTimeSchema,
});
export type PushDevice = z.infer<typeof PushDeviceSchema>;

export const PushTestRequestSchema = z.object({
  titulo: z.string().trim().min(1).max(120).optional(),
  cuerpo: z.string().trim().min(1).max(300).optional(),
});
export type PushTestRequest = z.infer<typeof PushTestRequestSchema>;

export const PushTestResponseSchema = z.object({
  ok: z.boolean(),
  enviados: z.number().int().min(0),
  desactivados: z.number().int().min(0).optional(),
  mensaje: z.string(),
});
export type PushTestResponse = z.infer<typeof PushTestResponseSchema>;

export const PushNotificationTipoSchema = z.enum([
  'horas',
  'staff',
  'disciplina',
  'acta',
  'proyecto',
  'calendario',
  'evento',
  'escanear',
]);
export type PushNotificationTipo = z.infer<typeof PushNotificationTipoSchema>;

export const PushNotificationDataSchema = z.object({
  tipo: PushNotificationTipoSchema,
  id: z.string().trim().min(1).max(128).optional(),
  url: z.string().trim().min(1).max(512).optional(),
});
export type PushNotificationData = z.infer<typeof PushNotificationDataSchema>;

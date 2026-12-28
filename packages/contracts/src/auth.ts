import { z } from 'zod';
import { IsoDateTimeSchema, NewPasswordSchema, SemverLikeSchema } from './common';
import { PlataformaMovilSchema, RolSchema } from './enums';

/**
 * Login request compartido.
 * Nota: NO usa `.email()` en `email` para aceptar el identificador institucional `'admin'`.
 */
export const LoginRequestSchema = z.object({
  email: z.string().trim().min(1, 'Ingresa tu usuario o correo institucional.').max(200),
  password: z.string().min(1, 'Ingresa tu contraseña.').max(200),
  dispositivoNombre: z.string().trim().min(1).max(120).optional(),
  plataforma: PlataformaMovilSchema.optional(),
  appVersion: SemverLikeSchema.optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export const AuthUserSchema = z.object({
  id: z.string(),
  rol: RolSchema,
  email: z.string().nullable(),
  name: z.string(),
  debeCambiarClave: z.boolean(),
  becarioId: z.string().nullable().optional(),
  dependenciaId: z.string().nullable().optional(),
});
export type AuthUser = z.infer<typeof AuthUserSchema>;

export const LoginResponseSchema = z.object({
  accessToken: z.string().min(1),
  accessExpiresIn: z.number().int().positive(),
  refreshToken: z.string().min(1),
  refreshExpiresAt: IsoDateTimeSchema,
  user: AuthUserSchema,
});
export type LoginResponse = z.infer<typeof LoginResponseSchema>;

export const RefreshRequestSchema = z.object({
  refreshToken: z.string().trim().min(1, 'Falta el refresh token.').max(512),
  appVersion: SemverLikeSchema.optional(),
});
export type RefreshRequest = z.infer<typeof RefreshRequestSchema>;

export const RefreshResponseSchema = z.object({
  accessToken: z.string().min(1),
  accessExpiresIn: z.number().int().positive(),
  refreshToken: z.string().min(1),
  refreshExpiresAt: IsoDateTimeSchema,
  user: AuthUserSchema,
});
export type RefreshResponse = z.infer<typeof RefreshResponseSchema>;

export const LogoutRequestSchema = z.object({
  refreshToken: z.string().trim().min(1).max(512).optional(),
  pushToken: z.string().trim().min(1).max(512).optional(),
});
export type LogoutRequest = z.infer<typeof LogoutRequestSchema>;

export const LogoutResponseSchema = z.object({
  ok: z.literal(true),
});
export type LogoutResponse = z.infer<typeof LogoutResponseSchema>;

export const MeResponseSchema = z.object({
  user: AuthUserSchema,
  periodoActivo: z
    .object({
      id: z.string(),
      codigo: z.string(),
      nombre: z.string(),
    })
    .nullable(),
});
export type MeResponse = z.infer<typeof MeResponseSchema>;

export const ChangePasswordRequestSchema = z
  .object({
    actual: z.string().min(1, 'Ingresa tu contraseña actual.'),
    nueva: NewPasswordSchema,
    confirmar: z.string(),
  })
  .refine((d) => d.nueva === d.confirmar, {
    message: 'Las contraseñas no coinciden.',
    path: ['confirmar'],
  })
  .refine((d) => d.nueva !== d.actual, {
    message: 'La nueva contraseña debe ser distinta.',
    path: ['nueva'],
  });
export type ChangePasswordRequest = z.infer<typeof ChangePasswordRequestSchema>;

export const ChangePasswordResponseSchema = z.object({
  ok: z.literal(true),
  mensaje: z.string(),
  debeCambiarClave: z.literal(false),
  /**
   * Al incrementar `tokenVersion` y revocar `SesionMovil` (SDD §10.3), el backend
   * puede devolver una nueva sesión rotada o omitirla para exigir nuevo login.
   */
  session: RefreshResponseSchema.optional(),
});
export type ChangePasswordResponse = z.infer<typeof ChangePasswordResponseSchema>;

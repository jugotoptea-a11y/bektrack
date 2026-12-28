import { z } from 'zod';

/**
 * Bridge local temporal (subconjunto mínimo pre-`Paso 8.0a`).
 * No incluye aún todos los esquemas de respuesta/sobre de `packages/contracts`.
 * Tras el corte monorepo y merge de `ACTOR2`, reemplazar imports
 * (`'@/lib/contracts-bridge'` y `'./contracts-bridge'`) por `'@becatrack/contracts'`
 * y eliminar este archivo.
 */

const utf8Encoder = new TextEncoder();

export function utf8ByteLength(value: string): number {
  return utf8Encoder.encode(value).length;
}

export const MAX_PASSWORD_BYTES = 72;
export const MIN_PASSWORD_LENGTH = 8;

export const ROL_VALUES = ['ADMIN', 'BECARIO', 'DEPENDENCIA'] as const;
export const RolSchema = z.enum(ROL_VALUES);
export type Rol = z.infer<typeof RolSchema>;

export const ESTADO_REGISTRO_VALUES = ['PENDIENTE', 'APROBADO', 'RECHAZADO'] as const;
export const TIPO_ESCANEO_VALUES = ['INICIO', 'FIN'] as const;
export const ESTADO_TAREA_VALUES = ['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA'] as const;
export const ESTADO_SOLICITUD_STAFF_VALUES = ['PENDIENTE', 'APROBADA', 'RECHAZADA'] as const;
export const ESTADO_EVENTO_VALUES = ['ACTIVA', 'CANCELADA'] as const;
export const ESTADO_EXCUSA_VALUES = ['PENDIENTE', 'APROBADA', 'RECHAZADA'] as const;
export const ESTADO_LLAMADO_VALUES = ['VIGENTE', 'ANULADO'] as const;
export const ESTADO_ACTA_VALUES = ['PENDIENTE', 'FIRMADA', 'ANULADA'] as const;
export const ESTADO_PROYECTO_VALUES = [
  'NO_INICIADO',
  'EN_PLANIFICACION',
  'EN_EJECUCION',
  'PAUSADO',
  'FINALIZADO',
  'CANCELADO',
] as const;
export const ROL_PROYECTO_VALUES = ['LIDER', 'COLIDER', 'EQUIPO_TRABAJO'] as const;
export const ESTADO_ETAPA_VALUES = [
  'PENDIENTE',
  'CARGADO',
  'EN_REVISION',
  'APROBADO',
  'RECHAZADO',
] as const;
export const PROVEEDOR_PUSH_VALUES = ['EXPO', 'FCM'] as const;
export const ProveedorPushSchema = z.enum(PROVEEDOR_PUSH_VALUES);
export type ProveedorPush = z.infer<typeof ProveedorPushSchema>;

export const PLATAFORMA_MOVIL_VALUES = ['ANDROID', 'IOS'] as const;
export const PlataformaMovilSchema = z.enum(PLATAFORMA_MOVIL_VALUES);
export type PlataformaMovil = z.infer<typeof PlataformaMovilSchema>;

export const ESTADO_UPLOAD_INTENT_VALUES = [
  'PENDIENTE',
  'CONFIRMADO',
  'EXPIRADO',
  'CANCELADO',
] as const;
export const PARTICION_CUOTA_R2_VALUES = ['DISCIPLINA', 'PROYECTO'] as const;

export const PRISMA_ENUM_REGISTRY = {
  Rol: ROL_VALUES,
  EstadoRegistro: ESTADO_REGISTRO_VALUES,
  TipoEscaneo: TIPO_ESCANEO_VALUES,
  EstadoTarea: ESTADO_TAREA_VALUES,
  EstadoSolicitudStaff: ESTADO_SOLICITUD_STAFF_VALUES,
  EstadoEvento: ESTADO_EVENTO_VALUES,
  EstadoExcusa: ESTADO_EXCUSA_VALUES,
  EstadoLlamado: ESTADO_LLAMADO_VALUES,
  EstadoActa: ESTADO_ACTA_VALUES,
  EstadoProyecto: ESTADO_PROYECTO_VALUES,
  RolProyecto: ROL_PROYECTO_VALUES,
  EstadoEtapa: ESTADO_ETAPA_VALUES,
  ProveedorPush: PROVEEDOR_PUSH_VALUES,
  PlataformaMovil: PLATAFORMA_MOVIL_VALUES,
  EstadoUploadIntent: ESTADO_UPLOAD_INTENT_VALUES,
  ParticionCuotaR2: PARTICION_CUOTA_R2_VALUES,
} as const;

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

export type FieldErrors = Record<string, string[]>;

export interface ApiMeta {
  page?: number;
  pageSize?: number;
  total?: number;
  totalPages?: number;
  requestId?: string;
  [key: string]: unknown;
}

export const PaginationQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});
export type PaginationQuery = z.infer<typeof PaginationQuerySchema>;

export const NewPasswordSchema = z
  .string()
  .min(
    MIN_PASSWORD_LENGTH,
    `La nueva contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`,
  )
  .refine(
    (v) => utf8ByteLength(v) <= MAX_PASSWORD_BYTES,
    'La nueva contraseña es demasiado larga.',
  );

export const SemverLikeSchema = z
  .string()
  .trim()
  .regex(/^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/, 'Versión inválida (esperado x.y.z).');

/** Nota: NO usa `.email()` para aceptar el identificador institucional `'admin'`. */
export const LoginRequestSchema = z.object({
  email: z.string().trim().min(1, 'Ingresa tu usuario o correo institucional.').max(200),
  password: z.string().min(1, 'Ingresa tu contraseña.').max(200),
  dispositivoNombre: z.string().trim().min(1).max(120).optional(),
  plataforma: PlataformaMovilSchema.optional(),
  appVersion: SemverLikeSchema.optional(),
});
export type LoginRequest = z.infer<typeof LoginRequestSchema>;

export interface AuthUser {
  id: string;
  rol: Rol;
  email: string | null;
  name: string;
  debeCambiarClave: boolean;
  becarioId?: string | null;
  dependenciaId?: string | null;
}

export const RefreshRequestSchema = z.object({
  refreshToken: z.string().trim().min(1, 'Falta el refresh token.').max(512),
  appVersion: SemverLikeSchema.optional(),
});

export const LogoutRequestSchema = z.object({
  refreshToken: z.string().trim().min(1).max(512).optional(),
  pushToken: z.string().trim().min(1).max(512).optional(),
});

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

export const DeletePushDeviceRequestSchema = z.object({
  token: PushTokenStringSchema,
});

export const PushTestRequestSchema = z.object({
  titulo: z.string().trim().min(1).max(120).optional(),
  cuerpo: z.string().trim().min(1).max(300).optional(),
});

export const ClientPolicySchema = z.object({
  minAppVersion: SemverLikeSchema,
  latestAppVersion: SemverLikeSchema,
  forceUpdate: z.boolean().default(false),
  maintenanceMode: z.boolean().default(false),
  notice: z.string().nullable().optional(),
  storeUrls: z.object({
    android: z.string().url().nullable(),
    ios: z.string().url().nullable(),
  }),
  updatedAt: z.string().datetime({ offset: true }),
});
export type ClientPolicy = z.infer<typeof ClientPolicySchema>;

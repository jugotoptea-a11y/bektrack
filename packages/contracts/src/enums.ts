import { z } from 'zod';

/**
 * Los 16 enums canónicos de Prisma (12 existentes + 4 de Migración #16).
 * Fuente pura sin `@prisma/client` para compartir entre `apps/web` y `apps/mobile`.
 * Verificar paridad en `apps/web/tests/contracts-parity.test.ts`.
 */

export const ROL_VALUES = ['ADMIN', 'BECARIO', 'DEPENDENCIA'] as const;
export const RolSchema = z.enum(ROL_VALUES);
export type Rol = z.infer<typeof RolSchema>;

export const ESTADO_REGISTRO_VALUES = ['PENDIENTE', 'APROBADO', 'RECHAZADO'] as const;
export const EstadoRegistroSchema = z.enum(ESTADO_REGISTRO_VALUES);
export type EstadoRegistro = z.infer<typeof EstadoRegistroSchema>;

export const TIPO_ESCANEO_VALUES = ['INICIO', 'FIN'] as const;
export const TipoEscaneoSchema = z.enum(TIPO_ESCANEO_VALUES);
export type TipoEscaneo = z.infer<typeof TipoEscaneoSchema>;

export const ESTADO_TAREA_VALUES = ['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA'] as const;
export const EstadoTareaSchema = z.enum(ESTADO_TAREA_VALUES);
export type EstadoTarea = z.infer<typeof EstadoTareaSchema>;

export const ESTADO_SOLICITUD_STAFF_VALUES = ['PENDIENTE', 'APROBADA', 'RECHAZADA'] as const;
export const EstadoSolicitudStaffSchema = z.enum(ESTADO_SOLICITUD_STAFF_VALUES);
export type EstadoSolicitudStaff = z.infer<typeof EstadoSolicitudStaffSchema>;

export const ESTADO_EVENTO_VALUES = ['ACTIVA', 'CANCELADA'] as const;
export const EstadoEventoSchema = z.enum(ESTADO_EVENTO_VALUES);
export type EstadoEvento = z.infer<typeof EstadoEventoSchema>;

export const ESTADO_EXCUSA_VALUES = ['PENDIENTE', 'APROBADA', 'RECHAZADA'] as const;
export const EstadoExcusaSchema = z.enum(ESTADO_EXCUSA_VALUES);
export type EstadoExcusa = z.infer<typeof EstadoExcusaSchema>;

export const ESTADO_LLAMADO_VALUES = ['VIGENTE', 'ANULADO'] as const;
export const EstadoLlamadoSchema = z.enum(ESTADO_LLAMADO_VALUES);
export type EstadoLlamado = z.infer<typeof EstadoLlamadoSchema>;

export const ESTADO_ACTA_VALUES = ['PENDIENTE', 'FIRMADA', 'ANULADA'] as const;
export const EstadoActaSchema = z.enum(ESTADO_ACTA_VALUES);
export type EstadoActa = z.infer<typeof EstadoActaSchema>;

export const ESTADO_PROYECTO_VALUES = [
  'NO_INICIADO',
  'EN_PLANIFICACION',
  'EN_EJECUCION',
  'PAUSADO',
  'FINALIZADO',
  'CANCELADO',
] as const;
export const EstadoProyectoSchema = z.enum(ESTADO_PROYECTO_VALUES);
export type EstadoProyecto = z.infer<typeof EstadoProyectoSchema>;

export const ROL_PROYECTO_VALUES = ['LIDER', 'COLIDER', 'EQUIPO_TRABAJO'] as const;
export const RolProyectoSchema = z.enum(ROL_PROYECTO_VALUES);
export type RolProyecto = z.infer<typeof RolProyectoSchema>;

export const ESTADO_ETAPA_VALUES = [
  'PENDIENTE',
  'CARGADO',
  'EN_REVISION',
  'APROBADO',
  'RECHAZADO',
] as const;
export const EstadoEtapaSchema = z.enum(ESTADO_ETAPA_VALUES);
export type EstadoEtapa = z.infer<typeof EstadoEtapaSchema>;

// Enums añadidos en Migración #16 (`v14-mobile-auth-push`)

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
export const EstadoUploadIntentSchema = z.enum(ESTADO_UPLOAD_INTENT_VALUES);
export type EstadoUploadIntent = z.infer<typeof EstadoUploadIntentSchema>;

export const PARTICION_CUOTA_R2_VALUES = ['DISCIPLINA', 'PROYECTO'] as const;
export const ParticionCuotaR2Schema = z.enum(PARTICION_CUOTA_R2_VALUES);
export type ParticionCuotaR2 = z.infer<typeof ParticionCuotaR2Schema>;

/** Registro consolidado para verificar paridad 1:1 contra Prisma DMMF (16 enums). */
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

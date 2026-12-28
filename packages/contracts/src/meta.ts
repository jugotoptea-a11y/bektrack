import { z } from 'zod';
import { IsoDateTimeSchema, SemverLikeSchema } from './common';

export const HealthResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  version: z.string(),
  timestamp: IsoDateTimeSchema,
  database: z.enum(['ok', 'error']).optional(),
  r2: z
    .object({
      disciplinaBytes: z.number().int().min(0),
      disciplinaMaxBytes: z.number().int().positive(),
      proyectosBytes: z.number().int().min(0),
      proyectosMaxBytes: z.number().int().positive(),
    })
    .optional(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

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
  updatedAt: IsoDateTimeSchema,
});
export type ClientPolicy = z.infer<typeof ClientPolicySchema>;

/** Respuesta cruda de `POST /api/v1/realtime/pusher/auth` (`auth`; `channel_data` solo en presencia). */
export const PusherAuthResponseSchema = z.object({
  auth: z.string().min(1),
  channel_data: z.string().optional(),
});
export type PusherAuthResponse = z.infer<typeof PusherAuthResponseSchema>;

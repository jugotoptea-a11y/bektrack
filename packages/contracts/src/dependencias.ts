import { z } from 'zod';
import { IdSchema, NewPasswordSchema, YmdDateSchema } from './common';

export const DependenciaItemSchema = z.object({
  id: IdSchema,
  nombre: z.string(),
  responsable: z.string(),
  email: z.string().nullable(),
  activa: z.boolean(),
  esInstitucional: z.boolean(),
  tieneUsuario: z.boolean(),
  becariosAsignadosCount: z.number().int().min(0),
  becariosAsignados: z.array(
    z.object({
      becarioId: IdSchema,
      nombre: z.string(),
      documento: z.string(),
      fechaInicioIso: YmdDateSchema,
    }),
  ),
});
export type DependenciaItem = z.infer<typeof DependenciaItemSchema>;

export const GuardarDependenciaRequestSchema = z.object({
  nombre: z.string().trim().min(1, 'Ingresa el nombre de la dependencia.').max(160),
  responsable: z.string().trim().min(1, 'Ingresa el responsable.').max(160),
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido.'),
  esInstitucional: z.boolean().optional().default(false),
});
export type GuardarDependenciaRequest = z.infer<
  typeof GuardarDependenciaRequestSchema
>;

export const PatchDependenciaRequestSchema = z.discriminatedUnion('accion', [
  z.object({
    accion: z.literal('EDITAR'),
    nombre: z.string().trim().min(1).max(160),
    responsable: z.string().trim().min(1).max(160),
    email: z.string().trim().toLowerCase().email(),
    esInstitucional: z.boolean().optional().default(false),
  }),
  z.object({
    accion: z.literal('ALTERNAR_ACTIVA'),
    desactivar: z.boolean(),
    motivo: z.string().trim().max(500).optional(),
  }),
  z.object({
    accion: z.literal('CAMBIAR_CLAVE'),
    password: NewPasswordSchema,
  }),
]);
export type PatchDependenciaRequest = z.infer<
  typeof PatchDependenciaRequestSchema
>;

export const AsignarBecarioDependenciaRequestSchema = z.object({
  becarioId: IdSchema,
  fechaEfectiva: YmdDateSchema.optional(),
  motivoCambio: z.string().trim().max(300).optional(),
});
export type AsignarBecarioDependenciaRequest = z.infer<
  typeof AsignarBecarioDependenciaRequestSchema
>;

export const TrasladarBecarioDependenciaRequestSchema = z.object({
  becarioId: IdSchema,
  dependenciaId: IdSchema,
  fechaEfectiva: YmdDateSchema,
  motivoCambio: z.string().trim().max(300).optional(),
  periodoId: IdSchema.nullable().optional(),
});
export type TrasladarBecarioDependenciaRequest = z.infer<
  typeof TrasladarBecarioDependenciaRequestSchema
>;

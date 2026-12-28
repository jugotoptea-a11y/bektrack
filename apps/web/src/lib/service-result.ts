import type { ErrorCode, FieldErrors } from '@becatrack/contracts';
import type { Rol } from './permissions';

/**
 * Contexto mínimo de actor compartido entre adaptadores web (`actions.ts`)
 * y REST (`/api/v1/*`) hacia los módulos `src/modules/<dominio>/service.ts`.
 */
export interface ActorContext {
  id: string;
  rol: Rol;
  name?: string | null;
  email?: string | null;
  becarioId?: string | null;
  dependenciaId?: string | null;
}

export interface ServiceError {
  code: ErrorCode;
  message: string;
  fieldErrors?: FieldErrors;
}

export type ServiceResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: ServiceError };

export function ok<T>(data: T): ServiceResult<T> {
  return { ok: true, data };
}

export function fail<T = never>(
  code: ErrorCode,
  message: string,
  fieldErrors?: FieldErrors,
): ServiceResult<T> {
  return {
    ok: false,
    error: fieldErrors ? { code, message, fieldErrors } : { code, message },
  };
}

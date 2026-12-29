import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import { NextResponse } from 'next/server';
import {
  ClientPolicySchema,
  ERROR_HTTP_STATUS,
  PaginationQuerySchema,
  type ApiMeta,
  type ClientPolicy,
  type ErrorCode,
  type FieldErrors,
  type PaginationQuery,
} from '@becatrack/contracts';
import { CABECERAS_DESCARGA_PRIVADA } from './api-guards';
import { logJson } from './logger';
import type { ServiceResult } from './service-result';

export class ApiV1Error extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string,
    public readonly status: number = ERROR_HTTP_STATUS[code],
    public readonly fieldErrors?: FieldErrors,
  ) {
    super(message);
    this.name = 'ApiV1Error';
  }
}

export function extraerRequestId(request: Request): string {
  const recibido = request.headers.get('x-request-id')?.trim();
  if (recibido && /^[a-zA-Z0-9._-]{1,128}$/.test(recibido)) return recibido;
  return randomUUID();
}

export function parseSemver(valor: string): [number, number, number] | null {
  const match = /^(\d+)\.(\d+)\.(\d+)(?:[-+][0-9A-Za-z.-]+)?$/.exec(valor.trim());
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

export function compararSemver(a: string, b: string): number {
  const pa = parseSemver(a);
  const pb = parseSemver(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

function normalizarUrlTienda(raw: string | undefined): string | null {
  const valor = raw?.trim();
  if (!valor) return null;
  try {
    const parsed = new URL(valor);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:'
      ? parsed.toString()
      : null;
  } catch {
    logJson('warn', 'client_policy_invalid_store_url', { valor });
    return null;
  }
}

export function obtenerPoliticaCliente(): ClientPolicy {
  const minRaw = process.env.MOBILE_MIN_APP_VERSION?.trim() || '1.0.0';
  const minAppVersion = parseSemver(minRaw) ? minRaw : '1.0.0';
  const latestRaw = process.env.MOBILE_LATEST_APP_VERSION?.trim() || minAppVersion;
  const latestAppVersion = parseSemver(latestRaw) ? latestRaw : minAppVersion;

  const candidato: ClientPolicy = {
    minAppVersion,
    latestAppVersion,
    forceUpdate: process.env.MOBILE_FORCE_UPDATE === 'true',
    maintenanceMode: process.env.MOBILE_MAINTENANCE_MODE === 'true',
    notice: process.env.MOBILE_NOTICE?.trim() || null,
    storeUrls: {
      android: normalizarUrlTienda(process.env.MOBILE_STORE_URL_ANDROID),
      ios: normalizarUrlTienda(process.env.MOBILE_STORE_URL_IOS),
    },
    updatedAt: new Date().toISOString(),
  };

  const validado = ClientPolicySchema.safeParse(candidato);
  if (validado.success) return validado.data;

  logJson('warn', 'client_policy_schema_fallback', {
    issues: validado.error.issues.map((i) => i.message),
  });
  return {
    minAppVersion: '1.0.0',
    latestAppVersion: '1.0.0',
    forceUpdate: false,
    maintenanceMode: false,
    notice: null,
    storeUrls: { android: null, ios: null },
    updatedAt: new Date().toISOString(),
  };
}

export function evaluarVersionApp(
  request: Request,
  pathname: string,
): 'ok' | 'invalid' | 'upgrade' | 'maintenance' {
  // Exenciones explícitas: health, client-policy y llamadas sin X-App-Version.
  if (
    pathname === '/api/v1/health' ||
    pathname === '/api/v1/meta/client-policy'
  ) {
    return 'ok';
  }
  const appVersion = request.headers.get('x-app-version')?.trim();
  if (!appVersion) return 'ok';
  if (!parseSemver(appVersion)) return 'invalid';

  const politica = obtenerPoliticaCliente();
  if (politica.maintenanceMode) return 'maintenance';
  if (
    compararSemver(appVersion, politica.minAppVersion) < 0 ||
    (politica.forceUpdate && compararSemver(appVersion, politica.latestAppVersion) < 0)
  ) {
    return 'upgrade';
  }
  return 'ok';
}

export function requiereActualizacionApp(request: Request, pathname: string): boolean {
  return evaluarVersionApp(request, pathname) === 'upgrade';
}

export function parsePaginacion(request: Request): PaginationQuery {
  const url = new URL(request.url);
  const parsed = PaginationQuerySchema.safeParse({
    page: url.searchParams.get('page') ?? undefined,
    pageSize: url.searchParams.get('pageSize') ?? undefined,
  });
  if (!parsed.success) {
    throw new ApiV1Error(
      'VALIDATION_ERROR',
      'Parámetros de paginación inválidos (page >= 1, 1 <= pageSize <= 100).',
      400,
      zodFieldErrors(parsed.error.issues),
    );
  }
  return parsed.data;
}

export function mapearErrorPrisma(error: unknown): ApiV1Error | null {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError)) return null;
  if (error.code === 'P2024') {
    return new ApiV1Error(
      'SERVICE_UNAVAILABLE',
      'El servicio de base de datos está saturado. Intenta nuevamente en unos segundos.',
    );
  }
  if (error.code === 'P2002') {
    return new ApiV1Error(
      'CONFLICT',
      'Ya existe un registro con esos datos únicos.',
    );
  }
  if (error.code === 'P2003') {
    return new ApiV1Error(
      'VALIDATION_ERROR',
      'Referencia inválida o registro con dependencias asociadas.',
    );
  }
  if (error.code === 'P2025') {
    return new ApiV1Error('NOT_FOUND', 'El registro solicitado no existe.');
  }
  return null;
}

export function jsonApiOk<T>(
  data: T,
  options?: { status?: number; meta?: ApiMeta; requestId?: string },
): NextResponse {
  const requestId = options?.requestId ?? randomUUID();
  const meta: ApiMeta = options?.meta
    ? { ...options.meta, requestId }
    : { requestId };

  return NextResponse.json(
    { data, meta },
    {
      status: options?.status ?? 200,
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'X-Request-Id': requestId,
      },
    },
  );
}

export function jsonApiError(
  code: ErrorCode,
  message: string,
  options?: { status?: number; fieldErrors?: FieldErrors; requestId?: string },
): NextResponse {
  const requestId = options?.requestId ?? randomUUID();
  const status = options?.status ?? ERROR_HTTP_STATUS[code];

  return NextResponse.json(
    {
      error: {
        code,
        message,
        ...(options?.fieldErrors ? { fieldErrors: options.fieldErrors } : {}),
        requestId,
      },
    },
    {
      status,
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'X-Request-Id': requestId,
      },
    },
  );
}

export function responderServiceResult<T>(
  result: ServiceResult<T>,
  requestId: string,
  options?: { status?: number; meta?: ApiMeta },
): NextResponse {
  if (!result.ok) {
    return jsonApiError(result.error.code, result.error.message, {
      fieldErrors: result.error.fieldErrors,
      requestId,
    });
  }
  return jsonApiOk(result.data, {
    status: options?.status ?? 200,
    meta: options?.meta,
    requestId,
  });
}

export async function leerJsonBody<T = unknown>(
  request: Request,
): Promise<{ ok: true; data: T } | { ok: false }> {
  try {
    const data = (await request.json()) as T;
    return { ok: true, data };
  } catch {
    return { ok: false };
  }
}

export function zodFieldErrors(issues: Array<{ path: (string | number)[]; message: string }>): FieldErrors {
  const map: FieldErrors = {};
  for (const issue of issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!map[key]) map[key] = [];
    map[key].push(issue.message);
  }
  return map;
}

export interface ApiV1Context {
  requestId: string;
  pathname: string;
  setActor: (actor: { id: string; rol: string }) => void;
}

/**
 * Wrapper estándar para endpoints `/api/v1/*`:
 * asigna `X-Request-Id`, valida `X-App-Version` (`400` malformado / `426` obsoleto con exenciones),
 * mapea errores Prisma preservando `prismaCode` y emite log JSON único por petición.
 */
export async function handleApiV1(
  request: Request,
  handler: (ctx: ApiV1Context) => Promise<Response>,
): Promise<Response> {
  const requestId = extraerRequestId(request);
  const inicio = Date.now();
  let pathname = request.url;
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    // URL relativa
  }

  let actorInfo: { id: string; rol: string } | null = null;
  const setActor = (actor: { id: string; rol: string }) => {
    actorInfo = actor;
  };

  const logBase = () => ({
    requestId,
    route: pathname,
    method: request.method,
    durationMs: Date.now() - inicio,
    ...(actorInfo ? { userId: actorInfo.id, rol: actorInfo.rol } : {}),
  });

  try {
    const checkVersion = evaluarVersionApp(request, pathname);
    if (checkVersion === 'invalid') {
      const resp = jsonApiError(
        'VALIDATION_ERROR',
        'Encabezado X-App-Version inválido (esperado formato x.y.z).',
        { requestId },
      );
      logJson('warn', 'api_v1_request', { ...logBase(), status: 400, code: 'VALIDATION_ERROR' });
      return resp;
    }
    if (checkVersion === 'maintenance') {
      const politica = obtenerPoliticaCliente();
      const resp = jsonApiError(
        'SERVICE_UNAVAILABLE',
        politica.notice ??
          'BecaTrack se encuentra en mantenimiento programado. Intenta nuevamente en unos minutos.',
        { requestId },
      );
      logJson('info', 'api_v1_request', { ...logBase(), status: 503, code: 'SERVICE_UNAVAILABLE' });
      return resp;
    }
    if (checkVersion === 'upgrade') {
      const resp = jsonApiError(
        'APP_UPDATE_REQUIRED',
        'Actualiza la aplicación BecaTrack para continuar.',
        { requestId },
      );
      logJson('info', 'api_v1_request', { ...logBase(), status: 426, code: 'APP_UPDATE_REQUIRED' });
      return resp;
    }

    const resp = await handler({ requestId, pathname, setActor });
    if (!resp.headers.has('X-Request-Id')) {
      resp.headers.set('X-Request-Id', requestId);
    }
    const level = resp.status >= 500 ? 'error' : resp.status >= 400 ? 'warn' : 'info';
    logJson(level, 'api_v1_request', { ...logBase(), status: resp.status });
    return resp;
  } catch (error) {
    if (error instanceof ApiV1Error) {
      logJson('warn', 'api_v1_error', {
        ...logBase(),
        code: error.code,
        status: error.status,
      });
      return jsonApiError(error.code, error.message, {
        status: error.status,
        fieldErrors: error.fieldErrors,
        requestId,
      });
    }

    const prismaErr = mapearErrorPrisma(error);
    if (prismaErr) {
      const prismaCode =
        error instanceof Prisma.PrismaClientKnownRequestError ? error.code : undefined;
      logJson('warn', 'api_v1_prisma_error', {
        ...logBase(),
        code: prismaErr.code,
        prismaCode,
        status: prismaErr.status,
      });
      return jsonApiError(prismaErr.code, prismaErr.message, {
        status: prismaErr.status,
        requestId,
      });
    }

    logJson('error', 'api_v1_unhandled_error', {
      ...logBase(),
      status: 500,
      error,
    });
    return jsonApiError(
      'INTERNAL_ERROR',
      'Ocurrió un error inesperado. Intenta nuevamente.',
      { requestId },
    );
  }
}

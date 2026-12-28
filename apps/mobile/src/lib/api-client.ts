import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type {
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  ChangePasswordRequest,
  ChangePasswordResponse,
  ClientPolicy,
  ErrorCode,
  FieldErrors,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  MeResponse,
  PushDevice,
  PushTestRequest,
  PushTestResponse,
  RefreshResponse,
  RegisterPushDeviceRequest,
} from '@becatrack/contracts';
import {
  clearSession,
  getCachedSession,
  saveSessionFromAuth,
  updateStoredUser,
} from './auth-store';
import { clearQueryCache } from './query-client';

const DEFAULT_TIMEOUT_MS = 15_000;

export function getApiBaseUrl(): string {
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!configured) {
    return 'http://localhost:3000';
  }
  return configured.replace(/\/+$/, '');
}

export function getAppVersion(): string {
  return Constants.expoConfig?.version ?? '1.0.0';
}

export class ApiClientError extends Error {
  readonly code: ErrorCode;
  readonly status: number;
  readonly fieldErrors?: FieldErrors;
  readonly requestId?: string;

  constructor(params: {
    code: ErrorCode;
    message: string;
    status: number;
    fieldErrors?: FieldErrors;
    requestId?: string;
  }) {
    super(params.message);
    this.name = 'ApiClientError';
    this.code = params.code;
    this.status = params.status;
    this.fieldErrors = params.fieldErrors;
    this.requestId = params.requestId;
  }
}

export interface ApiClientCallbacks {
  onUnauthorized?: () => void;
  onPasswordChangeRequired?: () => void;
  onAppUpdateRequired?: (message: string) => void;
}

let callbacks: ApiClientCallbacks = {};
let refreshInFlight: Promise<string | null> | null = null;

export function configureApiClient(nextCallbacks: ApiClientCallbacks): void {
  callbacks = nextCallbacks;
}

function buildHeaders(options: {
  includeAuth: boolean;
  accessToken?: string | null;
  body?: unknown;
  extra?: Record<string, string>;
}): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-App-Version': getAppVersion(),
    'X-Platform': Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
    ...options.extra,
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (options.includeAuth && options.accessToken) {
    headers.Authorization = `Bearer ${options.accessToken}`;
  }

  return headers;
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = DEFAULT_TIMEOUT_MS,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timeout);
  }
}

async function parseJsonSafe(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function toApiClientError(status: number, body: unknown): ApiClientError {
  const envelope = body as Partial<ApiErrorEnvelope> | null;
  if (envelope?.error?.code && envelope.error.message) {
    return new ApiClientError({
      code: envelope.error.code,
      message: envelope.error.message,
      status,
      fieldErrors: envelope.error.fieldErrors,
      requestId: envelope.error.requestId,
    });
  }

  const fallbackCode: ErrorCode =
    status === 401
      ? 'UNAUTHORIZED'
      : status === 403
        ? 'FORBIDDEN'
        : status === 404
          ? 'NOT_FOUND'
          : status === 426
            ? 'APP_UPDATE_REQUIRED'
            : status === 429
              ? 'RATE_LIMITED'
              : status === 503
                ? 'SERVICE_UNAVAILABLE'
                : 'INTERNAL_ERROR';

  return new ApiClientError({
    code: fallbackCode,
    message:
      status >= 500
        ? 'El servidor no respondió correctamente. Intenta nuevamente.'
        : 'No se pudo completar la solicitud.',
    status,
  });
}

async function refreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    const current = getCachedSession();
    if (!current?.refreshToken) return null;

    try {
      const response = await fetchWithTimeout(
        `${getApiBaseUrl()}/api/v1/auth/refresh`,
        {
          method: 'POST',
          headers: buildHeaders({
            includeAuth: false,
            body: { refreshToken: current.refreshToken },
          }),
          body: JSON.stringify({
            refreshToken: current.refreshToken,
            appVersion: getAppVersion(),
          }),
        },
      );

      if (!response.ok) {
        if (response.status === 426) {
          const payload = await parseJsonSafe(response);
          const error = toApiClientError(response.status, payload);
          callbacks.onAppUpdateRequired?.(error.message);
        }
        return null;
      }

      const payload = (await parseJsonSafe(response)) as ApiSuccessEnvelope<RefreshResponse> | null;
      if (!payload?.data?.accessToken) return null;

      const updated = await saveSessionFromAuth(payload.data);
      return updated.accessToken;
    } catch {
      return null;
    }
  })().finally(() => {
    refreshInFlight = null;
  });

  return refreshInFlight;
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  auth?: boolean;
  retryOn401?: boolean;
  headers?: Record<string, string>;
  timeoutMs?: number;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<ApiSuccessEnvelope<T>> {
  const {
    method = 'GET',
    body,
    auth = true,
    retryOn401 = true,
    headers,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options;

  const session = getCachedSession();
  const url = `${getApiBaseUrl()}${path.startsWith('/') ? path : `/${path}`}`;

  let response: Response;
  try {
    response = await fetchWithTimeout(
      url,
      {
        method,
        headers: buildHeaders({
          includeAuth: auth,
          accessToken: session?.accessToken,
          body,
          extra: headers,
        }),
        body: body !== undefined ? JSON.stringify(body) : undefined,
      },
      timeoutMs,
    );
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new ApiClientError({
      code: 'SERVICE_UNAVAILABLE',
      status: 503,
      message: isAbort
        ? 'La conexión tardó demasiado. Verifica tu internet e intenta nuevamente.'
        : 'Sin conexión con el servidor. Verifica tu red.',
    });
  }

  let handledUnauthorized = false;
  if (response.status === 401 && auth && retryOn401 && session?.refreshToken) {
    const nextToken = await refreshAccessToken();
    if (nextToken) {
      return apiRequest<T>(path, { ...options, retryOn401: false });
    }
    await clearSession();
    clearQueryCache();
    callbacks.onUnauthorized?.();
    handledUnauthorized = true;
  }

  const parsed = await parseJsonSafe(response);

  if (!response.ok) {
    const error = toApiClientError(response.status, parsed);
    if (error.code === 'PASSWORD_CHANGE_REQUIRED') {
      if (session && !session.user.debeCambiarClave) {
        await updateStoredUser({ ...session.user, debeCambiarClave: true });
      }
      callbacks.onPasswordChangeRequired?.();
    } else if (error.code === 'APP_UPDATE_REQUIRED') {
      callbacks.onAppUpdateRequired?.(error.message);
    } else if (error.status === 401 && auth && !handledUnauthorized) {
      await clearSession();
      clearQueryCache();
      callbacks.onUnauthorized?.();
    }
    throw error;
  }

  return parsed as ApiSuccessEnvelope<T>;
}

export const apiV1 = {
  login(input: LoginRequest) {
    return apiRequest<LoginResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: input,
      auth: false,
      retryOn401: false,
    });
  },
  logout(input: LogoutRequest) {
    return apiRequest<{ ok: true }>('/api/v1/auth/logout', {
      method: 'POST',
      body: input,
      auth: true,
      retryOn401: false,
    });
  },
  me() {
    return apiRequest<MeResponse>('/api/v1/auth/me');
  },
  changePassword(input: ChangePasswordRequest) {
    return apiRequest<ChangePasswordResponse>('/api/v1/cuenta/password', {
      method: 'POST',
      body: input,
    });
  },
  registerPushDevice(input: RegisterPushDeviceRequest) {
    return apiRequest<PushDevice>('/api/v1/push/dispositivos', {
      method: 'POST',
      body: input,
    });
  },
  unregisterPushDevice(token: string) {
    return apiRequest<{ ok: true; desactivados: number }>('/api/v1/push/dispositivos', {
      method: 'DELETE',
      body: { token },
      retryOn401: false,
    });
  },
  testPush(input: PushTestRequest = {}) {
    return apiRequest<PushTestResponse>('/api/v1/push/prueba', {
      method: 'POST',
      body: input,
    });
  },
  clientPolicy() {
    return apiRequest<ClientPolicy>('/api/v1/meta/client-policy', {
      auth: false,
      retryOn401: false,
    });
  },
};

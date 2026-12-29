import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type {
  ActaUploadCommitRequest,
  ActaUploadIntentRequest,
  ActualizarEstadoProyectoTareaRequest,
  ActualizarHorasRequeridasRequest,
  ActualizarPeriodoRequest,
  ActualizarServicioPeriodoRequest,
  ActualizarTareaRequest,
  AdminInicioResponse,
  AgregarSeguimientoRequest,
  ApiErrorEnvelope,
  ApiSuccessEnvelope,
  AprobarSolicitudStaffRequest,
  AsignarBecarioDependenciaRequest,
  BecarioApoyosStaffResponse,
  BecarioCrmItem,
  BecarioHorasResponse,
  BecarioInicioResponse,
  CalendarioResponse,
  CambiarVisibilidadActaRequest,
  CerrarJornadaStaffRequest,
  ChangePasswordRequest,
  ChangePasswordResponse,
  ClientPolicy,
  ConteoHorasAdminResponse,
  CrearBecarioRequest,
  CrearEtapaProyectoRequest,
  CrearEventoRequest,
  CrearPeriodoRequest,
  CrearProyectoRequest,
  CrearProyectoTareaRequest,
  CrearSolicitudStaffRequest,
  CrearTareaRequest,
  DependenciaInicioResponse,
  DependenciaItem,
  DesvincularMiembroProyectoRequest,
  DisciplinaAdminResponse,
  DisciplinaBecarioResponse,
  EditarEtapaProyectoRequest,
  EditarEventoRequest,
  EliminarEtapaProyectoRequest,
  EmitirLlamadoManualRequest,
  ErrorCode,
  EscanearQrRequest,
  EscanearQrResponse,
  EventoDetalle,
  EventoResumen,
  ExcusaUploadCommitRequest,
  ExcusaUploadIntentRequest,
  FichaBecarioContract,
  FieldErrors,
  FirmarActaBecarioRequest,
  GestionProyectoRequest,
  GuardarDependenciaRequest,
  GuardarValoracionesStaffRequest,
  HorarioDisponibilidadQuery,
  HorarioDisponibilidadResponse,
  LevantarLlamadoRequest,
  LoginRequest,
  LoginResponse,
  LogoutRequest,
  MarcarActaFirmadaRequest,
  MeResponse,
  MetricasResumen,
  PatchBecarioRequest,
  PatchDependenciaRequest,
  PeriodoAcademicoItem,
  PeriodoVisibleItem,
  ProyectoDetalleResponse,
  ProyectoEvidenciaEnlaceRequest,
  ProyectoEvidenciaUploadCommitRequest,
  ProyectoEvidenciaUploadIntentRequest,
  ProyectosCargaResponse,
  ProyectosListadoResponse,
  PushDevice,
  PushTestRequest,
  PushTestResponse,
  QrLoteResponse,
  RechazarSolicitudStaffRequest,
  RefreshResponse,
  RegistrarHorasRequest,
  RegisterPushDeviceRequest,
  RegistroHorasItem,
  ReordenarEtapaRequest,
  RevisarEtapaRequest,
  RevisarExcusaRequest,
  RevocarActaRequest,
  SolicitudStaffItem,
  SolicitudesStaffResponse,
  TareaItem,
  TipoArchivoPrivado,
  TrasladarBecarioDependenciaRequest,
  UploadIntentResponse,
  UrlDescargaRequest,
  UrlDescargaResponse,
  VincularMiembroProyectoRequest,
} from '@becatrack/contracts';
import {
  clearSession,
  getCachedSession,
  saveSessionFromAuth,
  updateStoredUser,
} from './auth-store';
import { captureMobileError } from './crash-reporting';
import { clearQueryCache } from './query-client';

const DEFAULT_TIMEOUT_MS = 15_000;

export function getApiBaseUrl(): string {
  const appEnv = process.env.EXPO_PUBLIC_APP_ENV?.trim().toLowerCase();
  const configured = process.env.EXPO_PUBLIC_API_URL?.trim();

  if (appEnv === 'preview' || appEnv === 'production') {
    if (!configured) {
      throw new Error(
        `Configuración faltante: EXPO_PUBLIC_API_URL es obligatoria en el entorno ${appEnv}.`,
      );
    }
    if (!configured.startsWith('https://')) {
      throw new Error(
        `Configuración inválida: EXPO_PUBLIC_API_URL debe usar https:// en el entorno ${appEnv}.`,
      );
    }
    return configured.replace(/\/+$/, '');
  }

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

export async function refreshAccessToken(): Promise<string | null> {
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
    captureMobileError(err, {
      area: 'api-client:network',
      rol: session?.user.rol,
      extra: { method, path, isAbort },
    });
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
    if (error.status >= 500) {
      captureMobileError(error, {
        area: 'api-client:server',
        rol: session?.user.rol,
        extra: {
          method,
          path,
          status: error.status,
          code: error.code,
          requestId: error.requestId ?? null,
        },
      });
    }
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

function withQuery(
  path: string,
  params: Record<string, string | boolean | number | undefined | null>,
): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === '') continue;
    sp.set(k, String(v));
  }
  const qs = sp.toString();
  return qs ? `${path}?${qs}` : path;
}

export interface EventosAdminListadoResponse {
  periodo: PeriodoVisibleItem | null;
  periodosVisibles: PeriodoVisibleItem[];
  eventos: EventoResumen[];
}

export interface RegistrosHorasListadoResponse {
  periodo: PeriodoVisibleItem | null;
  periodosVisibles: PeriodoVisibleItem[];
  registros: RegistroHorasItem[];
}

export const apiV1 = {
  // ---- Fase 8: Auth, Cuenta, Push y Meta ----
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

  // ---- Fase 9 (Ola 1): Becario, QR, Eventos, Calendario, Disciplina Becario, Proyectos, Archivos ----
  becarioInicio() {
    return apiRequest<BecarioInicioResponse>('/api/v1/becario/inicio');
  },
  becarioHoras(periodo?: string) {
    return apiRequest<BecarioHorasResponse>(
      withQuery('/api/v1/becario/horas', { periodo }),
    );
  },
  becarioApoyosStaff(periodo?: string) {
    return apiRequest<BecarioApoyosStaffResponse>(
      withQuery('/api/v1/becario/apoyos-staff', { periodo }),
    );
  },
  becarioDisciplina(periodo?: string) {
    return apiRequest<DisciplinaBecarioResponse>(
      withQuery('/api/v1/becario/disciplina', { periodo }),
    );
  },
  qrLote() {
    return apiRequest<QrLoteResponse>('/api/v1/asistencia/qr-lote');
  },
  escanearQr(input: EscanearQrRequest) {
    return apiRequest<EscanearQrResponse>('/api/v1/asistencia/escanear', {
      method: 'POST',
      body: input,
    });
  },
  calendario(params?: { periodo?: string; proyecto?: string }) {
    return apiRequest<CalendarioResponse>(
      withQuery('/api/v1/calendario', {
        periodo: params?.periodo,
        proyecto: params?.proyecto,
      }),
    );
  },
  eventos(periodo?: string) {
    return apiRequest<EventosAdminListadoResponse>(
      withQuery('/api/v1/eventos', { periodo }),
    );
  },
  eventosActivos(periodo?: string) {
    return apiRequest<EventosAdminListadoResponse>(
      withQuery('/api/v1/eventos/activos', { periodo }),
    );
  },
  crearEvento(input: CrearEventoRequest) {
    return apiRequest<{ id: string; mensaje: string; criterioConvocatoria: string }>(
      '/api/v1/eventos',
      { method: 'POST', body: input },
    );
  },
  eventoDetalle(id: string) {
    return apiRequest<EventoDetalle>(`/api/v1/eventos/${encodeURIComponent(id)}`);
  },
  editarEvento(id: string, input: EditarEventoRequest) {
    return apiRequest<{ id: string; mensaje: string }>(
      `/api/v1/eventos/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: input },
    );
  },
  eliminarEvento(id: string) {
    return apiRequest<{ id: string; cancelado: boolean; mensaje: string }>(
      `/api/v1/eventos/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  cerrarAsistenciaEvento(id: string) {
    return apiRequest<{ creados: number; mensaje: string }>(
      `/api/v1/eventos/${encodeURIComponent(id)}/cerrar-asistencia`,
      { method: 'POST' },
    );
  },
  excusaUploadIntent(input: ExcusaUploadIntentRequest) {
    return apiRequest<UploadIntentResponse>('/api/v1/disciplina/excusas/upload-intent', {
      method: 'POST',
      body: input,
    });
  },
  excusaUploadCommit(input: ExcusaUploadCommitRequest) {
    return apiRequest<{ id: string; mensaje: string }>(
      '/api/v1/disciplina/excusas/upload-commit',
      { method: 'POST', body: input },
    );
  },
  firmarActaBecario(id: string, input: FirmarActaBecarioRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/disciplina/actas/${encodeURIComponent(id)}/firmar`,
      { method: 'POST', body: input },
    );
  },
  proyectos(periodo?: string) {
    return apiRequest<ProyectosListadoResponse>(
      withQuery('/api/v1/proyectos', { periodo }),
    );
  },
  crearProyecto(input: CrearProyectoRequest) {
    return apiRequest<{ id: string; mensaje: string }>('/api/v1/proyectos', {
      method: 'POST',
      body: input,
    });
  },
  proyectosCarga(periodo?: string) {
    return apiRequest<ProyectosCargaResponse>(
      withQuery('/api/v1/proyectos/carga', { periodo }),
    );
  },
  proyectoDetalle(id: string) {
    return apiRequest<ProyectoDetalleResponse>(
      `/api/v1/proyectos/${encodeURIComponent(id)}`,
    );
  },
  proyectoGestion(id: string, input: GestionProyectoRequest) {
    return apiRequest<{ ok?: true; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(id)}/gestion`,
      { method: 'PATCH', body: input },
    );
  },
  vincularMiembroProyecto(id: string, input: VincularMiembroProyectoRequest) {
    return apiRequest<{ id?: string; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(id)}/miembros`,
      { method: 'POST', body: input },
    );
  },
  desvincularMiembroProyecto(id: string, input: DesvincularMiembroProyectoRequest) {
    return apiRequest<{ ok?: true; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(id)}/miembros`,
      { method: 'DELETE', body: input },
    );
  },
  crearEtapaProyecto(id: string, input: CrearEtapaProyectoRequest) {
    return apiRequest<{ id?: string; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(id)}/etapas`,
      { method: 'POST', body: input },
    );
  },
  editarEtapaProyecto(id: string, input: EditarEtapaProyectoRequest) {
    return apiRequest<{ ok?: true; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(id)}/etapas`,
      { method: 'PATCH', body: input },
    );
  },
  eliminarEtapaProyecto(id: string, input: EliminarEtapaProyectoRequest) {
    return apiRequest<{ ok?: true; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(id)}/etapas`,
      { method: 'DELETE', body: input },
    );
  },
  reordenarEtapaProyecto(id: string, input: ReordenarEtapaRequest) {
    return apiRequest<{ ok?: true; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(id)}/etapas/reordenar`,
      { method: 'POST', body: input },
    );
  },
  enviarEtapaRevision(proyectoId: string, etapaId: string) {
    return apiRequest<{ ok?: true; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(proyectoId)}/etapas/${encodeURIComponent(etapaId)}/enviar-revision`,
      { method: 'POST' },
    );
  },
  revisarEtapaProyecto(proyectoId: string, etapaId: string, input: RevisarEtapaRequest) {
    return apiRequest<{ proyectoId?: string; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(proyectoId)}/etapas/${encodeURIComponent(etapaId)}/revisar`,
      { method: 'POST', body: input },
    );
  },
  proyectoEvidenciaUploadIntent(
    proyectoId: string,
    input: ProyectoEvidenciaUploadIntentRequest,
  ) {
    return apiRequest<UploadIntentResponse>(
      `/api/v1/proyectos/${encodeURIComponent(proyectoId)}/evidencias/upload-intent`,
      { method: 'POST', body: input },
    );
  },
  proyectoEvidenciaUploadCommit(
    proyectoId: string,
    input: ProyectoEvidenciaUploadCommitRequest,
  ) {
    return apiRequest<{ id?: string; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(proyectoId)}/evidencias/upload-commit`,
      { method: 'POST', body: input },
    );
  },
  proyectoEvidenciaEnlace(proyectoId: string, input: ProyectoEvidenciaEnlaceRequest) {
    return apiRequest<{ id?: string; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(proyectoId)}/evidencias/enlace`,
      { method: 'POST', body: input },
    );
  },
  crearProyectoTarea(proyectoId: string, input: CrearProyectoTareaRequest) {
    return apiRequest<{ id?: string; mensaje: string }>(
      `/api/v1/proyectos/${encodeURIComponent(proyectoId)}/tareas`,
      { method: 'POST', body: input },
    );
  },
  actualizarProyectoTarea(tareaId: string, input: ActualizarEstadoProyectoTareaRequest) {
    return apiRequest<{ proyectoId?: string; mensaje: string }>(
      `/api/v1/proyectos/tareas/${encodeURIComponent(tareaId)}`,
      { method: 'PATCH', body: input },
    );
  },
  eliminarProyectoTarea(tareaId: string) {
    return apiRequest<{ proyectoId?: string; mensaje: string }>(
      `/api/v1/proyectos/tareas/${encodeURIComponent(tareaId)}`,
      { method: 'DELETE' },
    );
  },
  archivoUrlDescarga(
    tipo: TipoArchivoPrivado,
    id: string,
    input: UrlDescargaRequest = { modo: 'ver' },
  ) {
    return apiRequest<UrlDescargaResponse>(
      `/api/v1/archivos/${encodeURIComponent(tipo)}/${encodeURIComponent(id)}/url-descarga`,
      { method: 'POST', body: input },
    );
  },

  // ---- Fase 10 (Ola 2): Dependencia, Horas, Staff y Dependencias Admin ----
  dependenciaInicio(periodo?: string) {
    return apiRequest<DependenciaInicioResponse>(
      withQuery('/api/v1/dependencia/inicio', { periodo }),
    );
  },
  registrosHoras(periodo?: string) {
    return apiRequest<RegistrosHorasListadoResponse>(
      withQuery('/api/v1/horas/registros', { periodo }),
    );
  },
  registrarHoras(input: RegistrarHorasRequest) {
    return apiRequest<{ id: string; mensaje: string }>('/api/v1/horas/registros', {
      method: 'POST',
      body: input,
    });
  },
  eliminarRegistroHoras(id: string) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/horas/registros/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  conteoHorasAdmin(periodo?: string) {
    return apiRequest<ConteoHorasAdminResponse>(
      withQuery('/api/v1/horas/conteo', { periodo }),
    );
  },
  solicitudesStaff(periodo?: string) {
    return apiRequest<SolicitudesStaffResponse>(
      withQuery('/api/v1/staff/solicitudes', { periodo }),
    );
  },
  solicitudStaffDetalle(id: string) {
    return apiRequest<SolicitudStaffItem>(
      `/api/v1/staff/solicitudes/${encodeURIComponent(id)}`,
    );
  },
  crearSolicitudStaff(input: CrearSolicitudStaffRequest) {
    return apiRequest<{ id: string; mensaje: string }>('/api/v1/staff/solicitudes', {
      method: 'POST',
      body: input,
    });
  },
  eliminarSolicitudStaff(id: string) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/staff/solicitudes/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  aprobarSolicitudStaff(id: string, input: AprobarSolicitudStaffRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/staff/solicitudes/${encodeURIComponent(id)}/aprobar`,
      { method: 'POST', body: input },
    );
  },
  rechazarSolicitudStaff(id: string, input: RechazarSolicitudStaffRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/staff/solicitudes/${encodeURIComponent(id)}/rechazar`,
      { method: 'POST', body: input },
    );
  },
  guardarValoracionesStaff(id: string, input: GuardarValoracionesStaffRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/staff/solicitudes/${encodeURIComponent(id)}/valoraciones`,
      { method: 'POST', body: input },
    );
  },
  cerrarJornadaStaff(jornadaId: string, input: CerrarJornadaStaffRequest) {
    return apiRequest<{ creados: number; mensaje: string }>(
      `/api/v1/staff/jornadas/${encodeURIComponent(jornadaId)}/cerrar`,
      { method: 'POST', body: input },
    );
  },
  dependencias() {
    return apiRequest<DependenciaItem[]>('/api/v1/dependencias');
  },
  crearDependencia(input: GuardarDependenciaRequest) {
    return apiRequest<{ id?: string; mensaje: string }>('/api/v1/dependencias', {
      method: 'POST',
      body: input,
    });
  },
  patchDependencia(id: string, input: PatchDependenciaRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/dependencias/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: input },
    );
  },
  eliminarDependencia(id: string) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/dependencias/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  asignarBecarioDependencia(
    dependenciaId: string,
    input: AsignarBecarioDependenciaRequest,
  ) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/dependencias/${encodeURIComponent(dependenciaId)}/asignaciones`,
      { method: 'POST', body: input },
    );
  },
  quitarBecarioDependencia(dependenciaId: string, becarioId: string) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/dependencias/${encodeURIComponent(dependenciaId)}/asignaciones/${encodeURIComponent(becarioId)}`,
      { method: 'DELETE' },
    );
  },
  trasladarBecarioDependencia(input: TrasladarBecarioDependenciaRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      '/api/v1/dependencias/asignaciones/trasladar',
      { method: 'POST', body: input },
    );
  },

  // ---- Fase 11 (Ola 3): Admin Restante ----
  adminInicio(periodo?: string) {
    return apiRequest<AdminInicioResponse>(
      withQuery('/api/v1/admin/inicio', { periodo }),
    );
  },
  disciplinaAdmin(params?: { periodo?: string; incluirAnulados?: boolean }) {
    return apiRequest<DisciplinaAdminResponse>(
      withQuery('/api/v1/disciplina/admin', {
        periodo: params?.periodo,
        incluirAnulados: params?.incluirAnulados ? 'true' : undefined,
      }),
    );
  },
  revisarExcusa(id: string, input: RevisarExcusaRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/disciplina/excusas/${encodeURIComponent(id)}/revisar`,
      { method: 'POST', body: input },
    );
  },
  emitirLlamadoManual(input: EmitirLlamadoManualRequest) {
    return apiRequest<{ ok: true; mensaje: string }>('/api/v1/disciplina/llamados', {
      method: 'POST',
      body: input,
    });
  },
  levantarLlamado(id: string, input: LevantarLlamadoRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/disciplina/llamados/${encodeURIComponent(id)}/levantar`,
      { method: 'POST', body: input },
    );
  },
  actaUploadIntent(input: ActaUploadIntentRequest) {
    return apiRequest<UploadIntentResponse>('/api/v1/disciplina/actas/upload-intent', {
      method: 'POST',
      body: input,
    });
  },
  actaUploadCommit(input: ActaUploadCommitRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      '/api/v1/disciplina/actas/upload-commit',
      { method: 'POST', body: input },
    );
  },
  cambiarVisibilidadActa(id: string, input: CambiarVisibilidadActaRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/disciplina/actas/${encodeURIComponent(id)}/visibilidad`,
      { method: 'PATCH', body: input },
    );
  },
  marcarActaFirmada(id: string, input: MarcarActaFirmadaRequest = {}) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/disciplina/actas/${encodeURIComponent(id)}/marcar-firmada`,
      { method: 'POST', body: input },
    );
  },
  revocarActa(id: string, input: RevocarActaRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/disciplina/actas/${encodeURIComponent(id)}/revocar`,
      { method: 'POST', body: input },
    );
  },
  crmBecarios(params?: { q?: string; soloActivos?: boolean }) {
    return apiRequest<BecarioCrmItem[]>(
      withQuery('/api/v1/crm/becarios', {
        q: params?.q,
        soloActivos: params?.soloActivos ? 'true' : undefined,
      }),
    );
  },
  crearBecario(input: CrearBecarioRequest) {
    return apiRequest<{ id?: string; mensaje: string }>('/api/v1/crm/becarios', {
      method: 'POST',
      body: input,
    });
  },
  fichaBecario(id: string) {
    return apiRequest<FichaBecarioContract>(
      `/api/v1/crm/becarios/${encodeURIComponent(id)}`,
    );
  },
  patchBecario(id: string, input: PatchBecarioRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/crm/becarios/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: input },
    );
  },
  eliminarBecario(id: string) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/crm/becarios/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  agregarSeguimiento(becarioId: string, input: AgregarSeguimientoRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/crm/becarios/${encodeURIComponent(becarioId)}/seguimientos`,
      { method: 'POST', body: input },
    );
  },
  actualizarHorasRequeridas(
    becarioId: string,
    input: ActualizarHorasRequeridasRequest,
  ) {
    return apiRequest<{ ok: true }>(
      `/api/v1/crm/becarios/${encodeURIComponent(becarioId)}/horas-requeridas`,
      { method: 'PATCH', body: input },
    );
  },
  actualizarServicioPeriodo(
    becarioId: string,
    input: ActualizarServicioPeriodoRequest,
  ) {
    return apiRequest<{ ok: true }>(
      `/api/v1/crm/becarios/${encodeURIComponent(becarioId)}/servicio-periodo`,
      { method: 'PATCH', body: input },
    );
  },
  periodos() {
    return apiRequest<PeriodoAcademicoItem[]>('/api/v1/periodos');
  },
  crearPeriodo(input: CrearPeriodoRequest) {
    return apiRequest<{ id?: string; ok?: true; mensaje: string }>('/api/v1/periodos', {
      method: 'POST',
      body: input,
    });
  },
  actualizarPeriodo(id: string, input: ActualizarPeriodoRequest) {
    return apiRequest<{ ok?: true; mensaje: string }>(
      `/api/v1/periodos/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: input },
    );
  },
  tareas() {
    return apiRequest<TareaItem[]>('/api/v1/tareas');
  },
  crearTarea(input: CrearTareaRequest) {
    return apiRequest<{ id?: string; ok?: true; mensaje: string }>('/api/v1/tareas', {
      method: 'POST',
      body: input,
    });
  },
  actualizarTarea(id: string, input: ActualizarTareaRequest) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/tareas/${encodeURIComponent(id)}`,
      { method: 'PATCH', body: input },
    );
  },
  eliminarTarea(id: string) {
    return apiRequest<{ ok: true; mensaje: string }>(
      `/api/v1/tareas/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    );
  },
  metricas(periodo?: string) {
    return apiRequest<MetricasResumen>(
      withQuery('/api/v1/metricas', { periodo }),
    );
  },
  horarioDisponibilidad(query: HorarioDisponibilidadQuery) {
    return apiRequest<HorarioDisponibilidadResponse>(
      withQuery('/api/v1/horario/disponibilidad', {
        dia: query.dia,
        horaInicio: query.horaInicio,
        horaFin: query.horaFin,
        promo: query.promo,
        q: query.q,
        soloDisponibles:
          query.soloDisponibles === undefined ? undefined : String(query.soloDisponibles),
      }),
    );
  },
};

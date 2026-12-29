import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  estado: vi.fn(),
  verificarAccesoConContexto: vi.fn(),
  crearSesionMovil: vi.fn(),
  rotarSesionMovil: vi.fn(),
  revocarFamiliaSesionMovilPorToken: vi.fn(),
  obtenerPeriodoActivoOpcional: vi.fn(),
  enviarPushAUsuariosAhora: vi.fn(),
  autorizarCanalEventoPusher: vi.fn(),
  cambiarClaveService: vi.fn(),
  obtenerUsoDisciplinaR2: vi.fn(),
  obtenerUsoProyectosR2: vi.fn(),
  db: {
    $queryRaw: vi.fn(),
    dispositivoPush: {
      upsert: vi.fn(),
      updateMany: vi.fn(),
    },
  },
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/db', () => ({ db: mocks.db }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: mocks.estado }));
vi.mock('@/lib/acceso', () => ({
  verificarAccesoConContexto: mocks.verificarAccesoConContexto,
}));
vi.mock('@/lib/periodo', () => ({
  obtenerPeriodoActivoOpcional: mocks.obtenerPeriodoActivoOpcional,
}));
vi.mock('@/lib/push-transport', () => ({
  enviarPushAUsuariosAhora: mocks.enviarPushAUsuariosAhora,
}));
vi.mock('@/lib/pusher-auth', () => ({
  autorizarCanalEventoPusher: mocks.autorizarCanalEventoPusher,
}));
vi.mock('@/modules/cuenta/service', () => ({
  cambiarClaveService: mocks.cambiarClaveService,
}));
vi.mock('@/lib/r2-quota', () => ({
  MAX_BYTES_DISCIPLINA: 2 * 1024 * 1024 * 1024,
  MAX_BYTES_PROYECTOS: Math.floor(7.5 * 1024 * 1024 * 1024),
  obtenerUsoDisciplinaR2: mocks.obtenerUsoDisciplinaR2,
  obtenerUsoProyectosR2: mocks.obtenerUsoProyectosR2,
}));
vi.mock('@/lib/mobile-auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/mobile-auth')>();
  return {
    ...actual,
    crearSesionMovil: mocks.crearSesionMovil,
    rotarSesionMovil: mocks.rotarSesionMovil,
    revocarFamiliaSesionMovilPorToken: mocks.revocarFamiliaSesionMovilPorToken,
  };
});

import { firmarTokenMovil } from '@/lib/mobile-auth';
import { POST as loginPost } from '@/app/api/v1/auth/login/route';
import { POST as refreshPost } from '@/app/api/v1/auth/refresh/route';
import { POST as logoutPost } from '@/app/api/v1/auth/logout/route';
import { GET as meGet } from '@/app/api/v1/auth/me/route';
import { POST as passwordPost } from '@/app/api/v1/cuenta/password/route';
import {
  DELETE as pushDelete,
  POST as pushPost,
} from '@/app/api/v1/push/dispositivos/route';
import { POST as pushPruebaPost } from '@/app/api/v1/push/prueba/route';
import { POST as pusherAuthPost } from '@/app/api/v1/realtime/pusher/auth/route';
import { GET as healthGet } from '@/app/api/v1/health/route';
import { GET as policyGet } from '@/app/api/v1/meta/client-policy/route';
import { requireApiActor, validarCsrfCookie } from '@/lib/api-guards';

const SECRETO = 'test-secret-api-v1-2026';

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('MOBILE_JWT_SECRET', SECRETO);
  vi.stubEnv('MOBILE_MIN_APP_VERSION', '1.2.0');
  vi.stubEnv('MOBILE_LATEST_APP_VERSION', '1.3.0');
  vi.stubEnv('MOBILE_FORCE_UPDATE', 'false');
  vi.stubEnv('MOBILE_MAINTENANCE_MODE', 'false');
  vi.stubEnv('MOBILE_NOTICE', '');
  vi.stubEnv('AUTH_URL', 'https://bktrack.tech');
  mocks.estado.mockResolvedValue({
    activo: true,
    debeCambiarClave: false,
    dependenciaActiva: true,
    tokenVersion: 1,
    becarioId: 'b1',
    dependenciaId: null,
  });
  mocks.db.$queryRaw.mockResolvedValue([{ '?column?': 1 }]);
  mocks.obtenerPeriodoActivoOpcional.mockResolvedValue({
    id: 'p1',
    codigo: '2026-2',
    nombre: 'Periodo 2026-2',
  });
});

function bearer(rol: 'ADMIN' | 'BECARIO' | 'DEPENDENCIA' = 'BECARIO', tv = 1) {
  return `Bearer ${firmarTokenMovil(
    { id: 'u1', rol, email: 'u@cuc.edu.co', name: 'Usuario', tv },
    { secreto: SECRETO },
  )}`;
}

describe('API v1 — auth, CSRF, versión mínima, push y pusher', () => {
  it('exige 426 APP_UPDATE_REQUIRED salvo health, client-policy y llamadas sin X-App-Version', async () => {
    const reqBloqueado = new Request('https://bktrack.tech/api/v1/auth/me', {
      headers: { Authorization: bearer(), 'X-App-Version': '1.0.0' },
    });
    const resBloqueado = await meGet(reqBloqueado);
    expect(resBloqueado.status).toBe(426);
    expect((await resBloqueado.json()).error.code).toBe('APP_UPDATE_REQUIRED');
    expect(resBloqueado.headers.get('X-Request-Id')).toBeTruthy();

    const resInvalido = await meGet(
      new Request('https://bktrack.tech/api/v1/auth/me', {
        headers: { Authorization: bearer(), 'X-App-Version': 'abc' },
      }),
    );
    expect(resInvalido.status).toBe(400);
    expect((await resInvalido.json()).error.code).toBe('VALIDATION_ERROR');

    const resHealth = await healthGet(
      new Request('https://bktrack.tech/api/v1/health', {
        headers: { 'X-App-Version': '0.1.0' },
      }),
    );
    expect(resHealth.status).toBe(200);
    expect(mocks.auth).not.toHaveBeenCalled();

    const resPolicy = await policyGet(
      new Request('https://bktrack.tech/api/v1/meta/client-policy', {
        headers: { 'X-App-Version': '0.1.0' },
      }),
    );
    expect(resPolicy.status).toBe(200);
    expect((await resPolicy.json()).data.minAppVersion).toBe('1.2.0');
  });

  it('aplica MOBILE_FORCE_UPDATE (426 contra latestAppVersion) y MOBILE_MAINTENANCE_MODE (503)', async () => {
    vi.stubEnv('MOBILE_FORCE_UPDATE', 'true');
    const resForce = await meGet(
      new Request('https://bktrack.tech/api/v1/auth/me', {
        headers: { Authorization: bearer(), 'X-App-Version': '1.2.0' },
      }),
    );
    expect(resForce.status).toBe(426);
    expect((await resForce.json()).error.code).toBe('APP_UPDATE_REQUIRED');

    const resLatest = await meGet(
      new Request('https://bktrack.tech/api/v1/auth/me', {
        headers: { Authorization: bearer(), 'X-App-Version': '1.3.0' },
      }),
    );
    expect(resLatest.status).toBe(200);

    vi.stubEnv('MOBILE_MAINTENANCE_MODE', 'true');
    vi.stubEnv('MOBILE_NOTICE', 'Ventana de mantenimiento CUC.');
    const resMaint = await meGet(
      new Request('https://bktrack.tech/api/v1/auth/me', {
        headers: { Authorization: bearer(), 'X-App-Version': '1.3.0' },
      }),
    );
    expect(resMaint.status).toBe(503);
    const maintBody = await resMaint.json();
    expect(maintBody.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(maintBody.error.message).toContain('Ventana de mantenimiento CUC.');

    const resPolicyMaint = await policyGet(
      new Request('https://bktrack.tech/api/v1/meta/client-policy', {
        headers: { 'X-App-Version': '1.3.0' },
      }),
    );
    expect(resPolicyMaint.status).toBe(200);
    expect((await resPolicyMaint.json()).data.maintenanceMode).toBe(true);
  });

  it('login acepta identificador "admin" sin formato email y mapea RATE_LIMITED a 429', async () => {
    mocks.verificarAccesoConContexto.mockResolvedValueOnce({
      ok: true,
      usuario: {
        id: 'admin-id',
        rol: 'ADMIN',
        email: null,
        name: 'Directiva OP-A',
        debeCambiarClave: false,
        tokenVersion: 1,
        becarioId: null,
        dependenciaId: null,
      },
    });
    mocks.crearSesionMovil.mockResolvedValueOnce({
      sesionId: 's1',
      familiaId: 'f1',
      refreshToken: 'ref-token-1',
      refreshExpiresAt: new Date('2027-01-27T00:00:00.000Z'),
    });

    const okRes = await loginPost(
      new Request('https://bktrack.tech/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin', password: 'secret' }),
      }),
    );
    expect(okRes.status).toBe(200);
    const okBody = await okRes.json();
    expect(okBody.data.user.rol).toBe('ADMIN');
    expect(okBody.data.refreshToken).toBe('ref-token-1');

    mocks.verificarAccesoConContexto.mockResolvedValueOnce({
      ok: false,
      motivo: 'bloqueado',
    });
    const rlRes = await loginPost(
      new Request('https://bktrack.tech/api/v1/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'admin', password: 'bad' }),
      }),
    );
    expect(rlRes.status).toBe(429);
    expect((await rlRes.json()).error.code).toBe('RATE_LIMITED');
  });

  it('bloquea con 403 PASSWORD_CHANGE_REQUIRED y permite me/password/logout', async () => {
    mocks.estado.mockResolvedValue({
      activo: true,
      debeCambiarClave: true,
      dependenciaActiva: true,
      tokenVersion: 1,
      becarioId: 'b1',
      dependenciaId: null,
    });

    const pushRes = await pushPost(
      new Request('https://bktrack.tech/api/v1/push/dispositivos', {
        method: 'POST',
        headers: { Authorization: bearer(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'ExponentPushToken[abc123]' }),
      }),
    );
    expect(pushRes.status).toBe(403);
    expect((await pushRes.json()).error.code).toBe('PASSWORD_CHANGE_REQUIRED');

    const meRes = await meGet(
      new Request('https://bktrack.tech/api/v1/auth/me', {
        headers: { Authorization: bearer() },
      }),
    );
    expect(meRes.status).toBe(200);

    mocks.cambiarClaveService.mockResolvedValueOnce({
      ok: true,
      data: { ok: true, mensaje: 'Contraseña actualizada.', debeCambiarClave: false },
    });
    const pwdRes = await passwordPost(
      new Request('https://bktrack.tech/api/v1/cuenta/password', {
        method: 'POST',
        headers: { Authorization: bearer(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actual: '12345678',
          nueva: 'NuevaClave123',
          confirmar: 'NuevaClave123',
        }),
      }),
    );
    expect(pwdRes.status).toBe(200);
  });

  it('rechaza Bearer JWT con tokenVersion revocado', async () => {
    mocks.estado.mockResolvedValue({
      activo: true,
      debeCambiarClave: false,
      dependenciaActiva: true,
      tokenVersion: 2,
      becarioId: 'b1',
      dependenciaId: null,
    });
    const res = await requireApiActor(
      new Request('https://bktrack.tech/api/v1/auth/me', {
        headers: { Authorization: bearer('BECARIO', 1) },
      }),
      { permitirCambioClave: true },
    );
    expect(res).toMatchObject({ ok: false, status: 401, code: 'UNAUTHORIZED' });
  });

  it('valida CSRF para mutaciones por cookie', () => {
    expect(
      validarCsrfCookie(
        new Request('https://bktrack.tech/api/v1/push/prueba', {
          method: 'POST',
          headers: { 'Sec-Fetch-Site': 'cross-site' },
        }),
      ),
    ).toBe(false);
    expect(
      validarCsrfCookie(
        new Request('https://bktrack.tech/api/v1/push/prueba', {
          method: 'POST',
          headers: { Origin: 'https://evil.example' },
        }),
      ),
    ).toBe(false);
    expect(
      validarCsrfCookie(
        new Request('https://bktrack.tech/api/v1/push/prueba', {
          method: 'POST',
          headers: { Origin: 'https://bktrack.tech' },
        }),
      ),
    ).toBe(true);
  });

  it('refresh rota sesión y logout revoca refresh/push', async () => {
    mocks.rotarSesionMovil.mockResolvedValueOnce({
      ok: true,
      accessToken: 'jwt-new',
      accessExpiresIn: 900,
      refreshToken: 'ref-new',
      refreshExpiresAt: new Date('2027-01-27T00:00:00.000Z'),
      user: {
        id: 'u1',
        rol: 'BECARIO',
        email: 'u@cuc.edu.co',
        name: 'Ana',
        debeCambiarClave: false,
        becarioId: 'b1',
        dependenciaId: null,
        tokenVersion: 1,
      },
    });
    const refRes = await refreshPost(
      new Request('https://bktrack.tech/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: 'ref-old' }),
      }),
    );
    expect(refRes.status).toBe(200);
    expect((await refRes.json()).data.refreshToken).toBe('ref-new');

    mocks.revocarFamiliaSesionMovilPorToken.mockResolvedValueOnce({ usuarioId: 'u1' });
    const outRes = await logoutPost(
      new Request('https://bktrack.tech/api/v1/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          refreshToken: 'ref-new',
          pushToken: 'ExponentPushToken[abc123]',
        }),
      }),
    );
    expect(outRes.status).toBe(200);
    expect(mocks.revocarFamiliaSesionMovilPorToken).toHaveBeenCalledWith(
      mocks.db,
      'ref-new',
      { pushToken: 'ExponentPushToken[abc123]' },
    );

    const badLogout = await logoutPost(
      new Request('https://bktrack.tech/api/v1/auth/logout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: '{invalid-json',
      }),
    );
    expect(badLogout.status).toBe(400);
    expect((await badLogout.json()).error.code).toBe('VALIDATION_ERROR');
  });

  it('registra, rechaza FCM, desactiva y envía prueba push', async () => {
    const fcmRes = await pushPost(
      new Request('https://bktrack.tech/api/v1/push/dispositivos', {
        method: 'POST',
        headers: { Authorization: bearer(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'fcm-token-123',
          proveedor: 'FCM',
          plataforma: 'ANDROID',
        }),
      }),
    );
    expect(fcmRes.status).toBe(400);
    expect((await fcmRes.json()).error.code).toBe('VALIDATION_ERROR');

    mocks.db.dispositivoPush.upsert.mockResolvedValueOnce({
      id: 'd1',
      proveedor: 'EXPO',
      plataforma: 'ANDROID',
      activo: true,
      ultimoUsoEn: new Date('2026-12-28T20:00:00.000Z'),
    });
    const regRes = await pushPost(
      new Request('https://bktrack.tech/api/v1/push/dispositivos', {
        method: 'POST',
        headers: { Authorization: bearer(), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: 'ExponentPushToken[abc123]',
          plataforma: 'ANDROID',
        }),
      }),
    );
    expect(regRes.status).toBe(200);

    mocks.db.dispositivoPush.updateMany.mockResolvedValueOnce({ count: 1 });
    const delRes = await pushDelete(
      new Request('https://bktrack.tech/api/v1/push/dispositivos', {
        method: 'DELETE',
        headers: { Authorization: bearer(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: 'ExponentPushToken[abc123]' }),
      }),
    );
    expect(delRes.status).toBe(200);

    mocks.enviarPushAUsuariosAhora.mockResolvedValueOnce({
      enviados: 1,
      desactivados: 0,
    });
    const pruebaRes = await pushPruebaPost(
      new Request('https://bktrack.tech/api/v1/push/prueba', {
        method: 'POST',
        headers: { Authorization: bearer(), 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    );
    expect(pruebaRes.status).toBe(200);
    expect((await pruebaRes.json()).data.ok).toBe(true);
  });

  it('pusher auth devuelve { auth } crudo solo para ADMIN', async () => {
    const form = () =>
      new URLSearchParams({
        socket_id: '123.456',
        channel_name: 'private-evento-ev1',
      });

    const resBecario = await pusherAuthPost(
      new Request('https://bktrack.tech/api/v1/realtime/pusher/auth', {
        method: 'POST',
        headers: { Authorization: bearer('BECARIO') },
        body: form(),
      }),
    );
    expect(resBecario.status).toBe(403);

    mocks.autorizarCanalEventoPusher.mockResolvedValueOnce({
      ok: true,
      auth: 'key:sig',
    });
    const resAdmin = await pusherAuthPost(
      new Request('https://bktrack.tech/api/v1/realtime/pusher/auth', {
        method: 'POST',
        headers: { Authorization: bearer('ADMIN') },
        body: form(),
      }),
    );
    expect(resAdmin.status).toBe(200);
    expect(await resAdmin.json()).toEqual({ auth: 'key:sig' });
  });
});

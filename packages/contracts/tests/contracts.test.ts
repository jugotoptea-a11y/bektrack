import { describe, expect, it } from 'vitest';
import {
  ChangePasswordRequestSchema,
  ChangePasswordResponseSchema,
  ClientPolicySchema,
  ERROR_CODE_VALUES,
  ERROR_HTTP_STATUS,
  ApiErrorEnvelopeSchema,
  HealthResponseSchema,
  LoginRequestSchema,
  LogoutRequestSchema,
  PRISMA_ENUM_REGISTRY,
  PaginationQuerySchema,
  RefreshRequestSchema,
  RegisterPushDeviceRequestSchema,
  esTokenExpoValido,
  moduloDeRuta,
  nombreModulo,
  puede,
  utf8ByteLength,
} from '../src';

describe('@becatrack/contracts — Paso 8.0b', () => {
  it('expone los 16 enums canónicos de Prisma', () => {
    expect(Object.keys(PRISMA_ENUM_REGISTRY)).toHaveLength(16);
    expect(PRISMA_ENUM_REGISTRY.Rol).toEqual(['ADMIN', 'BECARIO', 'DEPENDENCIA']);
    expect(PRISMA_ENUM_REGISTRY.ProveedorPush).toEqual(['EXPO', 'FCM']);
    expect(PRISMA_ENUM_REGISTRY.PlataformaMovil).toEqual(['ANDROID', 'IOS']);
    expect(PRISMA_ENUM_REGISTRY.EstadoUploadIntent).toEqual([
      'PENDIENTE',
      'CONFIRMADO',
      'EXPIRADO',
      'CANCELADO',
    ]);
    expect(PRISMA_ENUM_REGISTRY.ParticionCuotaR2).toEqual(['DISCIPLINA', 'PROYECTO']);
  });

  it('mapea todos los ErrorCode cerrados a un status HTTP válido', () => {
    expect(ERROR_CODE_VALUES).toContain('PASSWORD_CHANGE_REQUIRED');
    expect(ERROR_CODE_VALUES).toContain('APP_UPDATE_REQUIRED');
    for (const code of ERROR_CODE_VALUES) {
      expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
      expect(ERROR_HTTP_STATUS[code]).toBeLessThanOrEqual(599);
    }

    const parsed = ApiErrorEnvelopeSchema.safeParse({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Revisa los campos.',
        fieldErrors: { email: ['Requerido'] },
        requestId: 'req-123',
      },
    });
    expect(parsed.success).toBe(true);
  });

  it('acepta "admin" en LoginRequestSchema sin exigir formato email', () => {
    expect(
      LoginRequestSchema.safeParse({
        email: 'admin',
        password: 'clave-segura',
        plataforma: 'ANDROID',
        appVersion: '1.0.0',
      }).success,
    ).toBe(true);
    expect(
      LoginRequestSchema.safeParse({
        email: 'admin',
        password: 'clave-segura',
        appVersion: 'v1-invalid',
      }).success,
    ).toBe(false);
    expect(LoginRequestSchema.safeParse({ email: '   ', password: 'x' }).success).toBe(false);
  });

  it('valida SemverLikeSchema y límite .max(512) en Refresh y Logout', () => {
    const token512 = 't'.repeat(512);
    const token513 = 't'.repeat(513);

    expect(
      RefreshRequestSchema.safeParse({
        refreshToken: token512,
        appVersion: '1.2.3-beta.1',
      }).success,
    ).toBe(true);
    expect(
      RefreshRequestSchema.safeParse({
        refreshToken: token513,
      }).success,
    ).toBe(false);
    expect(
      RefreshRequestSchema.safeParse({
        refreshToken: 'valid-token',
        appVersion: 'bad-version',
      }).success,
    ).toBe(false);

    expect(
      LogoutRequestSchema.safeParse({
        refreshToken: token512,
        pushToken: token512,
      }).success,
    ).toBe(true);
    expect(
      LogoutRequestSchema.safeParse({
        refreshToken: token513,
      }).success,
    ).toBe(false);
    expect(
      LogoutRequestSchema.safeParse({
        pushToken: token513,
      }).success,
    ).toBe(false);
  });

  it('valida contraseñas en bytes UTF-8 usando TextEncoder (máx. 72 bytes)', () => {
    const exacta72 = 'a'.repeat(72);
    const multiByte74 = 'é'.repeat(37); // 37 * 2 bytes = 74 bytes
    expect(utf8ByteLength(exacta72)).toBe(72);
    expect(utf8ByteLength(multiByte74)).toBe(74);

    expect(
      ChangePasswordRequestSchema.safeParse({
        actual: 'old-password',
        nueva: exacta72,
        confirmar: exacta72,
      }).success,
    ).toBe(true);

    expect(
      ChangePasswordRequestSchema.safeParse({
        actual: 'old-password',
        nueva: multiByte74,
        confirmar: multiByte74,
      }).success,
    ).toBe(false);

    expect(
      ChangePasswordResponseSchema.safeParse({
        ok: true,
        mensaje: 'Contraseña actualizada.',
        debeCambiarClave: false,
      }).success,
    ).toBe(true);

    expect(
      ChangePasswordResponseSchema.safeParse({
        ok: true,
        mensaje: 'Contraseña actualizada.',
        debeCambiarClave: false,
        session: {
          accessToken: 'jwt',
          accessExpiresIn: 900,
          refreshToken: 'ref',
          refreshExpiresAt: '2027-01-27T20:00:00.000Z',
          user: {
            id: 'u1',
            rol: 'BECARIO',
            email: 'b@cuc.edu.co',
            name: 'Becario',
            debeCambiarClave: false,
          },
        },
      }).success,
    ).toBe(true);
  });

  it('limita paginación a pageSize <= 100', () => {
    expect(PaginationQuerySchema.parse({})).toEqual({ page: 1, pageSize: 25 });
    expect(PaginationQuerySchema.safeParse({ page: 1, pageSize: 101 }).success).toBe(false);
  });

  it('valida tokens Expo Push y permite tokens FCM no vacíos', () => {
    expect(esTokenExpoValido('ExponentPushToken[abc123]')).toBe(true);
    expect(esTokenExpoValido('ExpoPushToken[xyz]')).toBe(true);
    expect(esTokenExpoValido('invalid-token')).toBe(false);

    expect(
      RegisterPushDeviceRequestSchema.safeParse({
        token: 'ExponentPushToken[abc123]',
        proveedor: 'EXPO',
      }).success,
    ).toBe(true);
    expect(
      RegisterPushDeviceRequestSchema.safeParse({
        token: 'not-expo',
        proveedor: 'EXPO',
      }).success,
    ).toBe(false);
    expect(
      RegisterPushDeviceRequestSchema.safeParse({
        token: 'fcm-device-token-value',
        proveedor: 'FCM',
        plataforma: 'ANDROID',
      }).success,
    ).toBe(true);
  });

  it('preserva reglas de permisos y rutas de apps/web', () => {
    expect(puede('ADMIN', 'proyectos')).toBe(true);
    expect(puede('BECARIO', 'proyectos')).toBe(true);
    expect(puede('DEPENDENCIA', 'proyectos')).toBe(false);
    expect(nombreModulo('eventos', 'DEPENDENCIA')).toBe('Calendario de Staff');
    expect(moduloDeRuta('/dashboard/staff/123')).toBe('eventos');
    expect(moduloDeRuta('/dashboard/proyectos/abc')).toBe('proyectos');
  });

  it('valida respuestas de health y client-policy', () => {
    expect(
      HealthResponseSchema.safeParse({
        status: 'ok',
        version: '0.1.0',
        timestamp: '2026-12-28T20:00:00.000Z',
      }).success,
    ).toBe(true);

    expect(
      ClientPolicySchema.safeParse({
        minAppVersion: '1.0.0',
        latestAppVersion: '1.1.0',
        forceUpdate: false,
        maintenanceMode: false,
        notice: null,
        storeUrls: {
          android: 'https://play.google.com/store/apps/details?id=co.edu.cuc.becatrack',
          ios: null,
        },
        updatedAt: '2026-12-28T20:00:00.000Z',
      }).success,
    ).toBe(true);
  });
});

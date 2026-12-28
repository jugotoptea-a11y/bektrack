import { Prisma } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import {
  ApiErrorEnvelopeSchema,
  ChangePasswordRequestSchema,
  ChangePasswordResponseSchema,
  ClientPolicySchema,
  DeletePushDeviceRequestSchema,
  HealthResponseSchema,
  LoginRequestSchema,
  LoginResponseSchema,
  LogoutRequestSchema,
  MeResponseSchema,
  PRISMA_ENUM_REGISTRY,
  PushDeviceSchema,
  PushTestRequestSchema,
  PushTestResponseSchema,
  PusherAuthResponseSchema,
  RefreshRequestSchema,
  RefreshResponseSchema,
  RegisterPushDeviceRequestSchema,
  createApiSuccessEnvelopeSchema,
} from '@becatrack/contracts';
import { ETIQUETA_ROL, MODULOS, PERMISOS, moduloDeRuta, nombreModulo, puede } from '@/lib/permissions';

describe('paridad entre Prisma DMMF, backend y @becatrack/contracts', () => {
  it('declara exactamente los 16 enums de Prisma con los mismos valores y orden', () => {
    const prismaEnums = Prisma.dmmf.datamodel.enums;
    const contractEnumNames = Object.keys(PRISMA_ENUM_REGISTRY).sort();
    const prismaEnumNames = prismaEnums.map((e) => e.name).sort();

    expect(contractEnumNames).toHaveLength(16);
    expect(prismaEnumNames).toEqual(contractEnumNames);

    for (const prismaEnum of prismaEnums) {
      const expected =
        PRISMA_ENUM_REGISTRY[prismaEnum.name as keyof typeof PRISMA_ENUM_REGISTRY];
      const actualValues = prismaEnum.values.map((v) => v.name);
      expect(actualValues, `Valores distintos en enum ${prismaEnum.name}`).toEqual([
        ...expected,
      ]);
    }
  });

  it('re-exporta permisos y rutas desde @becatrack/contracts sin drift', () => {
    expect(ETIQUETA_ROL.ADMIN).toBe('Directiva OP-A');
    expect(Object.keys(MODULOS)).toHaveLength(13);
    expect(PERMISOS.ADMIN).toContain('proyectos');
    expect(puede('BECARIO', 'apoyosStaff')).toBe(true);
    expect(nombreModulo('eventos', 'DEPENDENCIA')).toBe('Calendario de Staff');
    expect(moduloDeRuta('/dashboard/proyectos/abc')).toBe('proyectos');
  });

  it('valida payloads representativos de auth, push, health, policy y errores /api/v1/*', () => {
    const nowIso = '2026-12-28T20:00:00.000Z';
    const user = {
      id: 'u1',
      rol: 'BECARIO' as const,
      email: 'becario@cuc.edu.co',
      name: 'Becario Demo',
      debeCambiarClave: false,
      becarioId: 'b1',
      dependenciaId: null,
    };

    expect(
      LoginRequestSchema.safeParse({
        email: 'admin',
        password: 'clave-segura',
        plataforma: 'ANDROID',
        appVersion: '1.0.0',
      }).success,
    ).toBe(true);

    expect(
      createApiSuccessEnvelopeSchema(LoginResponseSchema).safeParse({
        data: {
          accessToken: 'jwt-token',
          accessExpiresIn: 900,
          refreshToken: 'refresh-token',
          refreshExpiresAt: nowIso,
          user,
        },
        meta: { requestId: 'req-1' },
      }).success,
    ).toBe(true);

    expect(
      RefreshRequestSchema.safeParse({
        refreshToken: 'refresh-token',
        appVersion: '1.0.0',
      }).success,
    ).toBe(true);

    expect(
      RefreshResponseSchema.safeParse({
        accessToken: 'jwt-token-2',
        accessExpiresIn: 900,
        refreshToken: 'refresh-token-2',
        refreshExpiresAt: nowIso,
        user,
      }).success,
    ).toBe(true);

    expect(
      LogoutRequestSchema.safeParse({
        refreshToken: 'refresh-token-2',
        pushToken: 'ExponentPushToken[abc123]',
      }).success,
    ).toBe(true);

    expect(
      MeResponseSchema.safeParse({
        user,
        periodoActivo: { id: 'p1', codigo: '2026-2', nombre: 'Periodo 2026-2' },
      }).success,
    ).toBe(true);

    expect(
      ChangePasswordRequestSchema.safeParse({
        actual: 'clave-anterior',
        nueva: 'nueva-clave-segura',
        confirmar: 'nueva-clave-segura',
      }).success,
    ).toBe(true);

    expect(
      ChangePasswordResponseSchema.safeParse({
        ok: true,
        mensaje: 'Contraseña actualizada.',
        debeCambiarClave: false,
      }).success,
    ).toBe(true);

    expect(
      RegisterPushDeviceRequestSchema.safeParse({
        token: 'ExponentPushToken[abc123]',
        proveedor: 'EXPO',
        plataforma: 'ANDROID',
        appVersion: '1.0.0',
      }).success,
    ).toBe(true);

    expect(
      DeletePushDeviceRequestSchema.safeParse({
        token: 'ExponentPushToken[abc123]',
      }).success,
    ).toBe(true);

    expect(
      PushDeviceSchema.safeParse({
        id: 'd1',
        proveedor: 'EXPO',
        plataforma: 'ANDROID',
        activo: true,
        ultimoUsoEn: nowIso,
      }).success,
    ).toBe(true);

    expect(
      PushTestRequestSchema.safeParse({
        titulo: 'Prueba',
        cuerpo: 'Mensaje de prueba',
      }).success,
    ).toBe(true);

    expect(
      PushTestResponseSchema.safeParse({
        ok: true,
        enviados: 1,
        desactivados: 0,
        mensaje: 'Notificación enviada.',
      }).success,
    ).toBe(true);

    expect(
      HealthResponseSchema.safeParse({
        status: 'ok',
        version: 'dev',
        timestamp: nowIso,
        database: 'ok',
        r2: {
          disciplinaBytes: 1024,
          disciplinaMaxBytes: 2 * 1024 * 1024 * 1024,
          proyectosBytes: 2048,
          proyectosMaxBytes: Math.floor(7.5 * 1024 * 1024 * 1024),
        },
      }).success,
    ).toBe(true);

    expect(
      ClientPolicySchema.safeParse({
        minAppVersion: '1.0.0',
        latestAppVersion: '1.0.0',
        forceUpdate: false,
        maintenanceMode: false,
        notice: null,
        storeUrls: { android: null, ios: null },
        updatedAt: nowIso,
      }).success,
    ).toBe(true);

    expect(
      PusherAuthResponseSchema.safeParse({
        auth: 'key:signature',
      }).success,
    ).toBe(true);

    expect(
      ApiErrorEnvelopeSchema.safeParse({
        error: {
          code: 'APP_UPDATE_REQUIRED',
          message: 'Actualiza la app.',
          requestId: 'req-2',
        },
      }).success,
    ).toBe(true);
  });
});

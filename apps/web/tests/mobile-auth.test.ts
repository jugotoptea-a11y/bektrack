import { describe, expect, it } from 'vitest';
import {
  ACCESS_TOKEN_TTL_SEGUNDOS,
  extraerBearerToken,
  firmarTokenMovil,
  generarRefreshTokenOpaco,
  hashRefreshToken,
  limpiarSesionesMovilesExpiradas,
  rotarSesionMovil,
  verificarTokenMovil,
} from '@/lib/mobile-auth';
import {
  LimiteUploadIntentsError,
  MAX_UPLOAD_INTENTS_PENDIENTES_POR_USUARIO,
  verificarYLimpiarUploadIntentsUsuario,
} from '@/lib/r2-quota';

const SECRETO = 'secreto-pruebas-becatrack-2026';

describe('autenticación Bearer JWT y sesiones rotatorias (/api/v1/*)', () => {
  it('usa TTL de 15 minutos por defecto para Access JWT', () => {
    expect(ACCESS_TOKEN_TTL_SEGUNDOS).toBe(900);
  });

  it('firma y verifica un token válido con tokenVersion (tv)', () => {
    const ahora = 1_750_000_000_000;
    const token = firmarTokenMovil(
      {
        id: 'usr_123',
        rol: 'BECARIO',
        email: 'becario@cuc.edu.co',
        name: 'Ana Becaria',
        tv: 3,
      },
      { ahoraMs: ahora, ttlSegundos: 900, secreto: SECRETO },
    );

    const resultado = verificarTokenMovil(token, {
      ahoraMs: ahora + 60_000,
      secreto: SECRETO,
    });

    expect(resultado.ok).toBe(true);
    if (resultado.ok) {
      expect(resultado.user).toEqual({
        id: 'usr_123',
        rol: 'BECARIO',
        email: 'becario@cuc.edu.co',
        name: 'Ana Becaria',
        tv: 3,
      });
    }
  });

  it('rechaza tokens vencidos', () => {
    const ahora = 1_750_000_000_000;
    const token = firmarTokenMovil(
      { id: 'usr_1', rol: 'ADMIN', email: 'admin@cuc.edu.co', name: 'Admin' },
      { ahoraMs: ahora, ttlSegundos: 60, secreto: SECRETO },
    );

    const resultado = verificarTokenMovil(token, {
      ahoraMs: ahora + 61_000,
      secreto: SECRETO,
    });
    expect(resultado).toEqual({ ok: false, motivo: 'vencido' });
  });

  it('rechaza tokens firmados con otro secreto o manipulados', () => {
    const token = firmarTokenMovil(
      { id: 'usr_1', rol: 'BECARIO', email: 'a@cuc.edu.co', name: 'Ana' },
      { secreto: SECRETO },
    );

    expect(verificarTokenMovil(token, { secreto: 'otro-secreto' })).toEqual({
      ok: false,
      motivo: 'firma',
    });

    const partes = token.split('.');
    partes[1] = Buffer.from(
      JSON.stringify({
        sub: 'usr_1',
        rol: 'ADMIN',
        name: 'Ana',
        iss: 'becatrack',
        aud: 'becatrack-mobile',
        exp: 9_999_999_999,
      }),
    ).toString('base64url');
    expect(verificarTokenMovil(partes.join('.'), { secreto: SECRETO })).toEqual({
      ok: false,
      motivo: 'firma',
    });
  });

  it('extrae el Bearer token del encabezado Authorization', () => {
    const reqOk = new Request('https://example.com/api/v1/auth/me', {
      headers: { Authorization: 'Bearer abc.def.ghi' },
    });
    expect(extraerBearerToken(reqOk)).toBe('abc.def.ghi');

    const reqSinHeader = new Request('https://example.com/api/v1/auth/me');
    expect(extraerBearerToken(reqSinHeader)).toBeNull();

    const reqBasic = new Request('https://example.com/api/v1/auth/me', {
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    });
    expect(extraerBearerToken(reqBasic)).toBeNull();
  });

  it('genera refresh tokens opacos con hash SHA-256 determinista', () => {
    const par = generarRefreshTokenOpaco();
    expect(par.token.length).toBeGreaterThanOrEqual(32);
    expect(hashRefreshToken(par.token)).toBe(par.tokenHash);
    expect(par.tokenHash).toMatch(/^[a-f0-9]{64}$/);
  });

  it('rota refresh token y revoca la familia completa si detecta reuso', async () => {
    const ahora = 1_750_000_000_000;
    const { token, tokenHash } = generarRefreshTokenOpaco();

    const sesiones = new Map<
      string,
      {
        id: string;
        usuarioId: string;
        familiaId: string;
        tokenHash: string;
        dispositivoNombre: string | null;
        plataforma: 'ANDROID' | 'IOS' | null;
        appVersion: string | null;
        expiraEn: Date;
        rotadoEn: Date | null;
        revocadoEn: Date | null;
        reemplazadoPorId: string | null;
        ultimoUsoEn: Date;
      }
    >();

    sesiones.set('s1', {
      id: 's1',
      usuarioId: 'u1',
      familiaId: 'fam1',
      tokenHash,
      dispositivoNombre: 'Pixel',
      plataforma: 'ANDROID',
      appVersion: '1.0.0',
      expiraEn: new Date(ahora + 86_400_000),
      rotadoEn: null,
      revocadoEn: null,
      reemplazadoPorId: null,
      ultimoUsoEn: new Date(ahora),
    });

    const usuario = {
      id: 'u1',
      nombre: 'Ana',
      email: 'ana@cuc.edu.co',
      rol: 'BECARIO' as const,
      activo: true,
      debeCambiarClave: false,
      tokenVersion: 2,
      becario: { id: 'b1' },
      dependencia: null,
    };

    const fakeDb = {
      sesionMovil: {
        findUnique: async ({ where }: { where: { tokenHash: string } }) => {
          for (const s of sesiones.values()) {
            if (s.tokenHash === where.tokenHash) return { ...s, usuario };
          }
          return null;
        },
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const id = `s${sesiones.size + 1}`;
          sesiones.set(id, {
            id,
            usuarioId: data.usuarioId as string,
            familiaId: data.familiaId as string,
            tokenHash: data.tokenHash as string,
            dispositivoNombre: (data.dispositivoNombre as string | null) ?? null,
            plataforma: (data.plataforma as 'ANDROID' | 'IOS' | null) ?? null,
            appVersion: (data.appVersion as string | null) ?? null,
            expiraEn: data.expiraEn as Date,
            rotadoEn: null,
            revocadoEn: null,
            reemplazadoPorId: null,
            ultimoUsoEn: data.ultimoUsoEn as Date,
          });
          return { id };
        },
        updateMany: async ({
          where,
          data,
        }: {
          where: { id?: string; familiaId?: string; rotadoEn?: null; revocadoEn?: null };
          data: { rotadoEn?: Date; revocadoEn?: Date; reemplazadoPorId?: string; ultimoUsoEn?: Date };
        }) => {
          let count = 0;
          for (const s of sesiones.values()) {
            if (where.id && s.id !== where.id) continue;
            if (where.familiaId && s.familiaId !== where.familiaId) continue;
            if (where.rotadoEn === null && s.rotadoEn !== null) continue;
            if (where.revocadoEn === null && s.revocadoEn !== null) continue;
            if (data.rotadoEn !== undefined) s.rotadoEn = data.rotadoEn;
            if (data.revocadoEn !== undefined) s.revocadoEn = data.revocadoEn;
            if (data.reemplazadoPorId !== undefined) s.reemplazadoPorId = data.reemplazadoPorId;
            if (data.ultimoUsoEn !== undefined) s.ultimoUsoEn = data.ultimoUsoEn;
            count++;
          }
          return { count };
        },
      },
      usuario: {},
      $transaction: async <T>(fn: (tx: unknown) => Promise<T>) => fn(fakeDb),
    };

    const res1 = await rotarSesionMovil(fakeDb as never, {
      refreshToken: token,
      ahoraMs: ahora + 1000,
      secretoJwt: SECRETO,
    });
    expect(res1.ok).toBe(true);
    expect(sesiones.get('s1')?.rotadoEn).not.toBeNull();
    expect(sesiones.get('s2')?.revocadoEn).toBeNull();

    // Reutilizar el refresh token ya rotado debe revocar toda la familia (`s2`)
    const resReuso = await rotarSesionMovil(fakeDb as never, {
      refreshToken: token,
      ahoraMs: ahora + 2000,
      secretoJwt: SECRETO,
    });
    expect(resReuso).toEqual({ ok: false, motivo: 'reuso' });
    expect(sesiones.get('s2')?.revocadoEn).not.toBeNull();
  });

  it('limpia sesiones expiradas y limita UploadIntentR2 pendientes por usuario (<= 3)', async () => {
    let deletedSessions = 0;
    const fakeSessionClient = {
      sesionMovil: {
        deleteMany: async () => {
          deletedSessions = 2;
          return { count: 2 };
        },
      },
    };
    expect(await limpiarSesionesMovilesExpiradas(fakeSessionClient as never)).toBe(2);
    expect(deletedSessions).toBe(2);

    const fakeTxOk = {
      uploadIntentR2: {
        updateMany: async () => ({ count: 0 }),
        deleteMany: async () => ({ count: 0 }),
        count: async () => MAX_UPLOAD_INTENTS_PENDIENTES_POR_USUARIO - 1,
      },
    };
    await expect(
      verificarYLimpiarUploadIntentsUsuario(fakeTxOk as never, 'u1'),
    ).resolves.toBeUndefined();

    const fakeTxLimit = {
      uploadIntentR2: {
        updateMany: async () => ({ count: 0 }),
        deleteMany: async () => ({ count: 0 }),
        count: async () => MAX_UPLOAD_INTENTS_PENDIENTES_POR_USUARIO,
      },
    };
    await expect(
      verificarYLimpiarUploadIntentsUsuario(fakeTxLimit as never, 'u1'),
    ).rejects.toBeInstanceOf(LimiteUploadIntentsError);
  });
});

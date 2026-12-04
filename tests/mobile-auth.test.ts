import { describe, expect, it } from 'vitest';
import {
  extraerBearerToken,
  firmarTokenMovil,
  verificarTokenMovil,
} from '@/lib/mobile-auth';

const SECRETO = 'secreto-pruebas-becatrack-2026';

describe('autenticación Bearer JWT para API móvil (/api/mobile/*)', () => {
  it('firma y verifica un token válido para becario', () => {
    const ahora = 1_750_000_000_000;
    const token = firmarTokenMovil(
      {
        id: 'usr_123',
        rol: 'BECARIO',
        email: 'becario@cuc.edu.co',
        name: 'Ana Becaria',
      },
      { ahoraMs: ahora, ttlSegundos: 3600, secreto: SECRETO },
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
      JSON.stringify({ sub: 'usr_1', rol: 'ADMIN', name: 'Ana', iss: 'becatrack', aud: 'becatrack-mobile', exp: 9_999_999_999 }),
    ).toString('base64url');
    expect(verificarTokenMovil(partes.join('.'), { secreto: SECRETO })).toEqual({
      ok: false,
      motivo: 'firma',
    });
  });

  it('extrae el Bearer token del encabezado Authorization', () => {
    const reqOk = new Request('https://example.com/api/mobile/becario/resumen', {
      headers: { Authorization: 'Bearer abc.def.ghi' },
    });
    expect(extraerBearerToken(reqOk)).toBe('abc.def.ghi');

    const reqSinHeader = new Request('https://example.com/api/mobile/becario/resumen');
    expect(extraerBearerToken(reqSinHeader)).toBeNull();

    const reqBasic = new Request('https://example.com/api/mobile/becario/resumen', {
      headers: { Authorization: 'Basic dXNlcjpwYXNz' },
    });
    expect(extraerBearerToken(reqBasic)).toBeNull();
  });
});

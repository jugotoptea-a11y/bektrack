import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  CANTIDAD_LOTE_QR,
  PASO_LOTE_QR_MS,
  TOLERANCIA_RELOJ_QR_MS,
  VIGENCIA_TOKEN_MS,
  emitirLoteTokensQr,
  firmarToken,
  verificarToken,
} from '@/modules/asistencia/token';
import { contarAsistencia, estadoAsistencia, horasEntre } from '@/modules/asistencia/resumen';
import {
  EscaneoSchema,
  procesarEscaneoQr,
} from '@/modules/asistencia/procesar-escaneo';

const CLAVE = 'clave-de-prueba';

describe('token del QR', () => {
  const ahora = 1_700_000_000_000;

  it('acepta un token v2 recién firmado', () => {
    const token = firmarToken('becario1', ahora, CLAVE);
    expect(token.split('.')).toHaveLength(4);
    expect(verificarToken(token, ahora + 1000, CLAVE)).toEqual({
      ok: true,
      becarioId: 'becario1',
      version: 'v2',
    });
  });

  it('rechaza un token vencido', () => {
    const token = firmarToken('becario1', ahora, CLAVE);
    expect(verificarToken(token, ahora + VIGENCIA_TOKEN_MS + 1, CLAVE)).toEqual({
      ok: false,
      motivo: 'vencido',
    });
  });

  it('respeta nbfMs con tolerancia de reloj de 5 segundos', () => {
    const nbfMs = ahora + 30_000;
    const token = firmarToken('becario1', ahora, CLAVE, { nbfMs });
    expect(verificarToken(token, nbfMs - TOLERANCIA_RELOJ_QR_MS - 1, CLAVE)).toEqual({
      ok: false,
      motivo: 'no_vigente',
    });
    expect(verificarToken(token, nbfMs - TOLERANCIA_RELOJ_QR_MS, CLAVE)).toEqual({
      ok: true,
      becarioId: 'becario1',
      version: 'v2',
    });
  });

  it('mantiene compatibilidad temporal con tokens legacy de 3 partes', () => {
    const datos = `becario1.${ahora + VIGENCIA_TOKEN_MS}`;
    const sig = createHmac('sha256', CLAVE).update(datos).digest('base64url');
    expect(verificarToken(`${datos}.${sig}`, ahora + 1000, CLAVE)).toEqual({
      ok: true,
      becarioId: 'becario1',
      version: 'legacy',
    });
  });

  it('emite un lote escalonado de 8 tokens QR', () => {
    const lote = emitirLoteTokensQr('becario1', ahora, { clave: CLAVE });
    expect(lote.serverEpochMs).toBe(ahora);
    expect(lote.pasoMs).toBe(PASO_LOTE_QR_MS);
    expect(lote.vigenciaMs).toBe(VIGENCIA_TOKEN_MS);
    expect(lote.tokens).toHaveLength(CANTIDAD_LOTE_QR);
    expect(lote.tokens[0].nbfMs).toBe(ahora);
    expect(lote.tokens[1].nbfMs).toBe(ahora + PASO_LOTE_QR_MS);
    expect(verificarToken(lote.tokens[0].token, ahora, CLAVE).ok).toBe(true);
    expect(verificarToken(lote.tokens[7].token, ahora, CLAVE)).toEqual({
      ok: false,
      motivo: 'no_vigente',
    });
  });

  it('rechaza un token alterado o firmado con otra clave', () => {
    const token = firmarToken('becario1', ahora, CLAVE);
    const alterado = token.replace('becario1', 'becario2');
    expect(verificarToken(alterado, ahora, CLAVE)).toMatchObject({ ok: false, motivo: 'firma' });
    expect(verificarToken(token, ahora, 'otra-clave')).toMatchObject({ ok: false, motivo: 'firma' });
  });

  it('rechaza un QR con solo el documento', () => {
    expect(verificarToken('1001234567', ahora, CLAVE)).toMatchObject({ ok: false, motivo: 'formato' });
  });
});

describe('resumen de asistencia', () => {
  it('clasifica completa, parcial y ausente', () => {
    expect(estadoAsistencia(['INICIO', 'FIN'])).toBe('COMPLETA');
    expect(estadoAsistencia(['INICIO'])).toBe('PARCIAL');
    expect(estadoAsistencia([])).toBe('AUSENTE');
  });

  it('cuenta los estados', () => {
    expect(contarAsistencia(['COMPLETA', 'PARCIAL', 'AUSENTE', 'AUSENTE'])).toEqual({
      total: 4,
      COMPLETA: 1,
      PARCIAL: 1,
      AUSENTE: 2,
    });
  });

  it('calcula horas redondeadas a media hora', () => {
    const inicio = new Date('2026-11-25T14:00:00Z');
    expect(horasEntre(inicio, new Date('2026-11-25T15:40:00Z'))).toBe(1.5);
    expect(horasEntre(inicio, undefined)).toBeNull();
    expect(horasEntre(inicio, new Date('2026-11-25T13:00:00Z'))).toBeNull();
  });

  it('acepta eventoId y mantiene compatibilidad con reunionId en EscaneoSchema', () => {
    const porEvento = EscaneoSchema.safeParse({
      eventoId: 'ev_123',
      token: 'tok.123.sig',
      tipo: 'INICIO',
    });
    expect(porEvento.success).toBe(true);
    if (porEvento.success) expect(porEvento.data.eventoId).toBe('ev_123');

    const porReunion = EscaneoSchema.safeParse({
      reunionId: 'ev_legacy',
      token: 'tok.123.sig',
      tipo: 'FIN',
    });
    expect(porReunion.success).toBe(true);
    if (porReunion.success) expect(porReunion.data.eventoId).toBe('ev_legacy');

    const sinId = EscaneoSchema.safeParse({
      token: 'tok.123.sig',
      tipo: 'INICIO',
    });
    expect(sinId.success).toBe(false);
  });

  it('devuelve mensaje claro cuando procesarEscaneoQr recibe token no_vigente', async () => {
    const prevSecret = process.env.QR_SIGNING_SECRET;
    process.env.QR_SIGNING_SECRET = CLAVE;
    try {
      const futuro = Date.now() + 60_000;
      const token = firmarToken('becario1', Date.now(), CLAVE, { nbfMs: futuro });
      const res = await procesarEscaneoQr({
        eventoId: 'ev_123',
        token,
        tipo: 'INICIO',
      });
      expect(res.estado).toBe('error');
      if (res.estado === 'error') {
        expect(res.mensaje).toMatch(/vigente/i);
      }
    } finally {
      if (prevSecret === undefined) delete process.env.QR_SIGNING_SECRET;
      else process.env.QR_SIGNING_SECRET = prevSecret;
    }
  });
});

import { createHmac, timingSafeEqual } from 'node:crypto';

// El QR no lleva el documento en claro: lleva un token firmado con ventana temporal.
// Formato v2: `${becarioId}.${nbfMs}.${expMs}.${hmac}` usando `QR_SIGNING_SECRET`
// (con fallback a `AUTH_SECRET` durante transición y verificación legacy de 3 partes).
export const VIGENCIA_TOKEN_MS = 60_000;
export const RENOVACION_TOKEN_MS = 25_000;
export const PASO_LOTE_QR_MS = 30_000;
export const CANTIDAD_LOTE_QR = 8;
export const TOLERANCIA_RELOJ_QR_MS = 5_000;

function secretoQr(): string {
  const dedicado = process.env.QR_SIGNING_SECRET?.trim();
  const enProduccion =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production';

  if (dedicado) {
    if (enProduccion && dedicado.length < 32) {
      throw new Error('QR_SIGNING_SECRET debe tener al menos 32 caracteres en producción.');
    }
    return dedicado;
  }

  const permitirFallback = process.env.ALLOW_AUTH_SECRET_FALLBACK === 'true';
  if (enProduccion && !permitirFallback) {
    throw new Error(
      'Falta QR_SIGNING_SECRET en producción (o define ALLOW_AUTH_SECRET_FALLBACK=true en transición).',
    );
  }

  const fallback = process.env.AUTH_SECRET?.trim();
  if (!fallback) {
    throw new Error('Falta QR_SIGNING_SECRET o AUTH_SECRET para firmar los códigos QR.');
  }
  return fallback;
}

function secretoLegacy(): string {
  const s = process.env.AUTH_SECRET?.trim();
  if (!s) throw new Error('Falta AUTH_SECRET para verificar códigos QR legacy.');
  return s;
}

function firma(datos: string, clave: string) {
  return createHmac('sha256', clave).update(datos).digest('base64url');
}

function compararFirmaSegura(esperadaStr: string, dadaStr: string): boolean {
  const esperada = Buffer.from(esperadaStr);
  const dada = Buffer.from(dadaStr);
  return esperada.length === dada.length && timingSafeEqual(esperada, dada);
}

export function firmarToken(
  becarioId: string,
  ahora = Date.now(),
  clave = secretoQr(),
  opciones?: { nbfMs?: number; vigenciaMs?: number },
): string {
  const nbfMs = opciones?.nbfMs ?? ahora;
  const expMs = nbfMs + (opciones?.vigenciaMs ?? VIGENCIA_TOKEN_MS);
  const datos = `${becarioId}.${nbfMs}.${expMs}`;
  return `${datos}.${firma(datos, clave)}`;
}

export interface TokenQrLoteItem {
  token: string;
  nbfMs: number;
  expMs: number;
}

export function emitirLoteTokensQr(
  becarioId: string,
  ahora = Date.now(),
  opciones?: {
    cantidad?: number;
    pasoMs?: number;
    vigenciaMs?: number;
    clave?: string;
  },
): {
  serverEpochMs: number;
  pasoMs: number;
  vigenciaMs: number;
  tokens: TokenQrLoteItem[];
} {
  const cantidad = opciones?.cantidad ?? CANTIDAD_LOTE_QR;
  const pasoMs = opciones?.pasoMs ?? PASO_LOTE_QR_MS;
  const vigenciaMs = opciones?.vigenciaMs ?? VIGENCIA_TOKEN_MS;
  const clave = opciones?.clave ?? secretoQr();

  const tokens: TokenQrLoteItem[] = [];
  for (let i = 0; i < cantidad; i++) {
    const nbfMs = ahora + i * pasoMs;
    const expMs = nbfMs + vigenciaMs;
    tokens.push({
      token: firmarToken(becarioId, ahora, clave, { nbfMs, vigenciaMs }),
      nbfMs,
      expMs,
    });
  }

  return {
    serverEpochMs: ahora,
    pasoMs,
    vigenciaMs,
    tokens,
  };
}

export type ResultadoToken =
  | { ok: true; becarioId: string; version: 'v2' | 'legacy' }
  | { ok: false; motivo: 'formato' | 'firma' | 'vencido' | 'no_vigente' };

export function verificarToken(
  token: string,
  ahora = Date.now(),
  clave?: string,
): ResultadoToken {
  const partes = token.trim().split('.');

  // Formato v2: becarioId.nbfMs.expMs.hmac
  if (partes.length === 4) {
    const [becarioId, nbfStr, expStr, recibida] = partes;
    const nbfMs = Number(nbfStr);
    const expMs = Number(expStr);
    if (
      !becarioId ||
      !recibida ||
      !Number.isFinite(nbfMs) ||
      !Number.isFinite(expMs) ||
      expMs <= nbfMs
    ) {
      return { ok: false, motivo: 'formato' };
    }
    const claveV2 = clave ?? secretoQr();
    const esperada = firma(`${becarioId}.${nbfStr}.${expStr}`, claveV2);
    if (!compararFirmaSegura(esperada, recibida)) {
      return { ok: false, motivo: 'firma' };
    }
    if (ahora + TOLERANCIA_RELOJ_QR_MS < nbfMs) {
      return { ok: false, motivo: 'no_vigente' };
    }
    if (expMs < ahora) {
      return { ok: false, motivo: 'vencido' };
    }
    return { ok: true, becarioId, version: 'v2' };
  }

  // Fallback legacy: becarioId.expMs.hmac (firmado con AUTH_SECRET)
  if (partes.length === 3) {
    const [becarioId, expira, recibida] = partes;
    const vence = Number(expira);
    if (!becarioId || !recibida || !Number.isFinite(vence)) {
      return { ok: false, motivo: 'formato' };
    }
    const claveLeg = clave ?? secretoLegacy();
    const esperada = firma(`${becarioId}.${expira}`, claveLeg);
    if (!compararFirmaSegura(esperada, recibida)) {
      return { ok: false, motivo: 'firma' };
    }
    if (vence < ahora) {
      return { ok: false, motivo: 'vencido' };
    }
    return { ok: true, becarioId, version: 'legacy' };
  }

  return { ok: false, motivo: 'formato' };
}

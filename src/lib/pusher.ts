import { createHash, createHmac } from 'node:crypto';

const MAX_PAYLOAD_BYTES = 8 * 1024; // Margen seguro bajo el límite de 10 KB del plan Sandbox

export interface PusherConfig {
  appId: string;
  key: string;
  secret: string;
  cluster: string;
}

export function firmarCanalPrivado(config: PusherConfig, socketId: string, canal: string): string {
  const firma = createHmac('sha256', config.secret).update(`${socketId}:${canal}`).digest('hex');
  return `${config.key}:${firma}`;
}

// Contadores por instancia. El consumo global y las conexiones se consultan en Pusher.
let ventana = '';
let enviados = 0;
function registrarUsoPusher(ok: boolean) {
  const hoy = new Date().toISOString().slice(0, 10);
  if (ventana !== hoy) { ventana = hoy; enviados = 0; }
  if (!ok) {
    console.warn('[pusher] Error de publicación');
    return;
  }
  enviados++;
  if (enviados % 1000 === 0 || enviados === 160000) {
    console.info('[pusher] Publicaciones locales UTC', { dia: hoy, publicaciones: enviados, referenciaSandbox: 200000 });
  }
}

export function obtenerConfigPusher(): PusherConfig | null {
  const appId = process.env.PUSHER_APP_ID?.trim();
  const key = process.env.PUSHER_KEY?.trim();
  const secret = process.env.PUSHER_SECRET?.trim();
  const cluster = process.env.PUSHER_CLUSTER?.trim();
  if (!appId || !key || !secret || !cluster) return null;
  return { appId, key, secret, cluster };
}

export function construirPeticionPusher(
  config: PusherConfig,
  canal: string,
  evento: string,
  datos: Record<string, unknown>,
  timestampSeg = Math.floor(Date.now() / 1000),
): { url: string; body: string } {
  const dataJson = JSON.stringify(datos);
  if (Buffer.byteLength(dataJson, 'utf8') > MAX_PAYLOAD_BYTES) {
    throw new Error('El payload de Pusher supera el límite seguro de 8 KB.');
  }

  const body = JSON.stringify({
    name: evento,
    channel: canal,
    data: dataJson,
  });

  const bodyMd5 = createHash('md5').update(body, 'utf8').digest('hex');
  const path = `/apps/${config.appId}/events`;
  // Parámetros ordenados alfabéticamente según especificación REST de Pusher
  const queryString = [
    `auth_key=${config.key}`,
    `auth_timestamp=${timestampSeg}`,
    'auth_version=1.0',
    `body_md5=${bodyMd5}`,
  ].join('&');

  const stringToSign = `POST\n${path}\n${queryString}`;
  const authSignature = createHmac('sha256', config.secret)
    .update(stringToSign, 'utf8')
    .digest('hex');

  const url = `https://api-${config.cluster}.pusher.com${path}?${queryString}&auth_signature=${authSignature}`;
  return { url, body };
}

/**
 * Emite un evento ligero por Pusher Channels (plan Sandbox: 200k msg/día, 100 conexiones).
 * Solo se invoca ante mutaciones puntuales; nunca falla la operación principal si hay error de red.
 */
export async function emitirEventoPusher(
  canal: string,
  evento: string,
  datos: Record<string, unknown> = {},
): Promise<{ ok: boolean }> {
  const config = obtenerConfigPusher();
  if (!config) return { ok: false };

  try {
    const { url, body } = construirPeticionPusher(config, canal, evento, datos);
    const resp = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      signal: AbortSignal.timeout(4000),
    });
    registrarUsoPusher(resp.ok);
    return { ok: resp.ok };
  } catch {
    registrarUsoPusher(false);
    return { ok: false };
  }
}

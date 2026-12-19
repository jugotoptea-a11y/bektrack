import crypto from 'node:crypto';

export const MAX_BYTES_ARCHIVO = 3 * 1024 * 1024; // 3 MB por soporte
export const MAX_BYTES_BUCKET = Math.floor(9.5 * 1024 * 1024 * 1024); // 9.5 GB tope bajo el free tier de 10 GB
export const MIMES_PERMITIDOS_SOPORTE = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  host: string;
}

function getConfig(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const bucket = process.env.R2_BUCKET_NAME?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return null;
  return {
    accountId,
    bucket,
    accessKeyId,
    secretAccessKey,
    host: `${accountId}.r2.cloudflarestorage.com`,
  };
}

export function r2Configurado(): boolean {
  return getConfig() !== null;
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash('sha256').update(data).digest('hex');
}

function hmac(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function encodeRfc3986Path(path: string): string {
  return path
    .split('/')
    .map((seg) => encodeURIComponent(seg).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`))
    .join('/');
}

function firmarSolicitudR2(
  cfg: R2Config,
  method: 'PUT' | 'GET' | 'DELETE',
  key: string,
  payloadHash: string,
  extraHeaders: Record<string, string> = {},
): { url: string; headers: Record<string, string> } {
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const region = 'auto';
  const service = 's3';

  const canonicalUri = `/${cfg.bucket}/${encodeRfc3986Path(key.replace(/^\/+/, ''))}`;
  const headersMap: Record<string, string> = {
    host: cfg.host,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': amzDate,
    ...Object.fromEntries(
      Object.entries(extraHeaders).map(([k, v]) => [k.toLowerCase(), v.trim()]),
    ),
  };

  const sortedKeys = Object.keys(headersMap).sort();
  const canonicalHeaders = sortedKeys.map((k) => `${k}:${headersMap[k]}\n`).join('');
  const signedHeaders = sortedKeys.join(';');

  const canonicalRequest = [
    method,
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kDate = hmac(`AWS4${cfg.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign)
    .digest('hex');

  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  return {
    url: `https://${cfg.host}${canonicalUri}`,
    headers: {
      ...headersMap,
      Authorization: authorization,
    },
  };
}

export async function subirObjetoR2(
  key: string,
  body: Buffer,
  contentType: string,
): Promise<void> {
  const cfg = getConfig();
  if (!cfg) {
    throw new Error(
      'Cloudflare R2 no está configurado. Define R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID y R2_SECRET_ACCESS_KEY.',
    );
  }
  const payloadHash = sha256Hex(body);
  const { url, headers } = firmarSolicitudR2(cfg, 'PUT', key, payloadHash, {
    'content-type': contentType,
  });
  const res = await fetch(url, {
    method: 'PUT',
    headers,
    body: new Uint8Array(body),
  });
  if (!res.ok) {
    const detalle = await res.text().catch(() => '');
    throw new Error(`Error subiendo soporte a R2 (${res.status}): ${detalle.slice(0, 120)}`);
  }
}

export async function obtenerObjetoR2(
  key: string,
): Promise<{ body: ArrayBuffer; contentType: string }> {
  const cfg = getConfig();
  if (!cfg) {
    throw new Error('Cloudflare R2 no está configurado.');
  }
  const payloadHash = sha256Hex('');
  const { url, headers } = firmarSolicitudR2(cfg, 'GET', key, payloadHash);
  const res = await fetch(url, { method: 'GET', headers });
  if (!res.ok) {
    throw new Error(`No se pudo obtener el soporte desde R2 (${res.status}).`);
  }
  return {
    body: await res.arrayBuffer(),
    contentType: res.headers.get('content-type') || 'application/octet-stream',
  };
}

export async function eliminarObjetoR2(key: string): Promise<void> {
  const cfg = getConfig();
  if (!cfg) return;
  const payloadHash = sha256Hex('');
  const { url, headers } = firmarSolicitudR2(cfg, 'DELETE', key, payloadHash);
  await fetch(url, { method: 'DELETE', headers }).catch(() => {});
}

import crypto from 'node:crypto';

export const MAX_BYTES_ARCHIVO = 3 * 1024 * 1024; // 3 MB por soporte
export const MAX_BYTES_BUCKET = Math.floor(9.5 * 1024 * 1024 * 1024); // 9.5 GB tope bajo el free tier de 10 GB
export const MIMES_PERMITIDOS_SOPORTE = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

// MIME permitidos para evidencias de proyectos: PDF, imágenes y OOXML estricto (sin macros).
// Se excluyen HTML/SVG y formatos con macros (.docm/.xlsm/.pptm).
export const MIMES_PERMITIDOS_PROYECTO = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', // .docx
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', // .xlsx
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', // .pptx
] as const;

/**
 * Verifica los *magic bytes* del buffer contra el MIME declarado (defensa en profundidad).
 * No valida el contenido completo, solo el encabezado binario característico de cada formato.
 */
export function verificarMagicBytes(buffer: Buffer, mime: string): boolean {
  if (mime === 'application/pdf') {
    return buffer.length >= 5 && buffer.subarray(0, 5).toString('latin1') === '%PDF-';
  }
  if (mime === 'image/png') {
    return (
      buffer.length >= 8 &&
      buffer.subarray(0, 8).equals(
        Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
      )
    );
  }
  if (mime === 'image/jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mime === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('latin1') === 'RIFF' &&
      buffer.subarray(8, 12).toString('latin1') === 'WEBP'
    );
  }
  if (
    mime ===
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
    mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
    mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  ) {
    // OOXML es un contenedor ZIP: PK\x03\x04 (local), PK\x05\x06 (EOCD vacío) o PK\x07\x08 (spanned).
    return (
      buffer.length >= 4 &&
      buffer[0] === 0x50 &&
      buffer[1] === 0x4b &&
      ((buffer[2] === 0x03 && buffer[3] === 0x04) ||
        (buffer[2] === 0x05 && buffer[3] === 0x06) ||
        (buffer[2] === 0x07 && buffer[3] === 0x08))
    );
  }
  return false;
}

/** Sanitiza un nombre de archivo para almacenamiento y cabecera `Content-Disposition`. */
export function sanitizarNombreArchivo(nombre: string, maxLen = 200): string {
  return nombre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w.\-\s]/g, '_')
    .replace(/["\r\n]/g, '')
    .trim()
    .slice(0, maxLen);
}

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

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

function encodeRfc3986Path(path: string): string {
  return path.split('/').map(encodeRfc3986).join('/');
}

function claveFirmaAws(secretAccessKey: string, dateStamp: string): Buffer {
  const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, 'auto');
  const kService = hmac(kRegion, 's3');
  return hmac(kService, 'aws4_request');
}

function firmarSolicitudR2(
  cfg: R2Config,
  method: 'PUT' | 'GET' | 'DELETE' | 'HEAD',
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

  const kSigning = claveFirmaAws(cfg.secretAccessKey, dateStamp);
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

function generarUrlPrefirmadaR2(
  method: 'GET' | 'PUT',
  key: string,
  expiresInSegundos: number,
  opciones?: { contentType?: string; responseContentDisposition?: string },
): string {
  const cfg = getConfig();
  if (!cfg) {
    throw new Error('Cloudflare R2 no está configurado.');
  }
  const expires = Math.min(Math.max(Math.floor(expiresInSegundos), 1), 604_800);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/auto/s3/aws4_request`;
  const canonicalUri = `/${cfg.bucket}/${encodeRfc3986Path(key.replace(/^\/+/, ''))}`;

  const headersToSign: Record<string, string> = { host: cfg.host };
  if (method === 'PUT' && opciones?.contentType) {
    headersToSign['content-type'] = opciones.contentType.trim();
  }
  const sortedHeaders = Object.keys(headersToSign).sort();
  const canonicalHeaders = sortedHeaders.map((k) => `${k}:${headersToSign[k]}\n`).join('');
  const signedHeaders = sortedHeaders.join(';');

  const queryParams: Record<string, string> = {
    'X-Amz-Algorithm': 'AWS4-HMAC-SHA256',
    'X-Amz-Credential': `${cfg.accessKeyId}/${credentialScope}`,
    'X-Amz-Date': amzDate,
    'X-Amz-Expires': String(expires),
    'X-Amz-SignedHeaders': signedHeaders,
  };
  if (method === 'GET' && opciones?.responseContentDisposition) {
    queryParams['response-content-disposition'] = opciones.responseContentDisposition;
  }

  const canonicalQuery = Object.keys(queryParams)
    .sort()
    .map((k) => `${encodeRfc3986(k)}=${encodeRfc3986(queryParams[k])}`)
    .join('&');

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQuery,
    canonicalHeaders,
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');

  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join('\n');

  const kSigning = claveFirmaAws(cfg.secretAccessKey, dateStamp);
  const signature = crypto
    .createHmac('sha256', kSigning)
    .update(stringToSign)
    .digest('hex');

  return `https://${cfg.host}${canonicalUri}?${canonicalQuery}&X-Amz-Signature=${signature}`;
}

/** Genera una URL prefirmada de descarga GET SigV4 (por defecto 60 s, 0 egress Vercel). */
export function generarUrlPrefirmadaGetR2(
  key: string,
  expiresInSegundos = 60,
  opciones?: { responseContentDisposition?: string },
): string {
  return generarUrlPrefirmadaR2('GET', key, expiresInSegundos, opciones);
}

/** Genera una URL prefirmada de subida PUT SigV4 hacia `staging/` (por defecto 300 s). */
export function generarUrlPrefirmadaPutR2(
  key: string,
  contentType: string,
  expiresInSegundos = 300,
): string {
  return generarUrlPrefirmadaR2('PUT', key, expiresInSegundos, { contentType });
}

export async function headObjetoR2(
  key: string,
): Promise<{ exists: boolean; contentLength: number; contentType: string | null }> {
  const cfg = getConfig();
  if (!cfg) {
    throw new Error('Cloudflare R2 no está configurado.');
  }
  const payloadHash = sha256Hex('');
  const { url, headers } = firmarSolicitudR2(cfg, 'HEAD', key, payloadHash);
  const res = await fetch(url, { method: 'HEAD', headers });
  if (res.status === 404) {
    return { exists: false, contentLength: 0, contentType: null };
  }
  if (!res.ok) {
    throw new Error(`No se pudo consultar metadata del objeto en R2 (${res.status}).`);
  }
  const rawLen = Number(res.headers.get('content-length') ?? '0');
  return {
    exists: true,
    contentLength: Number.isFinite(rawLen) && rawLen >= 0 ? rawLen : 0,
    contentType: res.headers.get('content-type'),
  };
}

export async function leerCabeceraBytesR2(
  key: string,
  maxBytes = 16,
): Promise<Buffer> {
  const cfg = getConfig();
  if (!cfg) {
    throw new Error('Cloudflare R2 no está configurado.');
  }
  const limite = Math.max(1, Math.min(maxBytes, 1024));
  const payloadHash = sha256Hex('');
  const { url, headers } = firmarSolicitudR2(cfg, 'GET', key, payloadHash, {
    range: `bytes=0-${limite - 1}`,
  });
  const res = await fetch(url, { method: 'GET', headers });
  if (!res.ok && res.status !== 206) {
    throw new Error(`No se pudo leer cabecera de bytes en R2 (${res.status}).`);
  }
  return Buffer.from(await res.arrayBuffer());
}

export async function copiarObjetoR2(
  sourceKey: string,
  destKey: string,
  contentType?: string,
): Promise<void> {
  const cfg = getConfig();
  if (!cfg) {
    throw new Error('Cloudflare R2 no está configurado.');
  }
  const copySource = `/${cfg.bucket}/${encodeRfc3986Path(sourceKey.replace(/^\/+/, ''))}`;
  const extraHeaders: Record<string, string> = {
    'x-amz-copy-source': copySource,
  };
  if (contentType) {
    extraHeaders['x-amz-metadata-directive'] = 'REPLACE';
    extraHeaders['content-type'] = contentType.trim();
  }
  const payloadHash = sha256Hex('');
  const { url, headers } = firmarSolicitudR2(cfg, 'PUT', destKey, payloadHash, extraHeaders);
  const res = await fetch(url, { method: 'PUT', headers });
  if (!res.ok) {
    const detalle = await res.text().catch(() => '');
    throw new Error(`Error copiando objeto en R2 (${res.status}): ${detalle.slice(0, 120)}`);
  }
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
  const res = await fetch(url, { method: 'DELETE', headers }).catch(() => null);
  if (!res || !res.ok) {
    // Evita fugas silenciosas: registra la clave y el estado HTTP del borrado fallido.
    const status = res ? res.status : 'network';
    console.error(`[r2] No se pudo eliminar el objeto "${key}" (HTTP ${status}).`);
  }
}

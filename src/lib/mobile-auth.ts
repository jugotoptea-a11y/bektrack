import { createHmac, timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import type { Rol } from '@/lib/permissions';

export const MOBILE_JWT_TTL_SEGUNDOS = 60 * 60 * 24 * 7; // 7 días
const JWT_ISSUER = 'becatrack';
const JWT_AUDIENCE = 'becatrack-mobile';

export interface MobileUserPayload {
  id: string;
  rol: Rol;
  email: string | null;
  name: string;
}

interface MobileJwtClaims extends MobileUserPayload {
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
}

function obtenerSecretoJwt(secretoOverride?: string): string {
  const s = secretoOverride ?? process.env.AUTH_SECRET;
  if (!s) throw new Error('Falta AUTH_SECRET para firmar tokens móviles.');
  return s;
}

function base64UrlJson(obj: unknown): string {
  return Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
}

function firmarHmac(input: string, secreto: string): string {
  return createHmac('sha256', secreto).update(input).digest('base64url');
}

export function firmarTokenMovil(
  usuario: MobileUserPayload,
  opciones?: { ttlSegundos?: number; ahoraMs?: number; secreto?: string },
): string {
  const secreto = obtenerSecretoJwt(opciones?.secreto);
  const iat = Math.floor((opciones?.ahoraMs ?? Date.now()) / 1000);
  const exp = iat + (opciones?.ttlSegundos ?? MOBILE_JWT_TTL_SEGUNDOS);

  const header = base64UrlJson({ alg: 'HS256', typ: 'JWT' });
  const payload = base64UrlJson({
    sub: usuario.id,
    id: usuario.id,
    rol: usuario.rol,
    email: usuario.email,
    name: usuario.name,
    iss: JWT_ISSUER,
    aud: JWT_AUDIENCE,
    iat,
    exp,
  } satisfies MobileJwtClaims);

  const cuerpo = `${header}.${payload}`;
  const firma = firmarHmac(cuerpo, secreto);
  return `${cuerpo}.${firma}`;
}

export type ResultadoJwtMovil =
  | { ok: true; user: MobileUserPayload; exp: number }
  | { ok: false; motivo: 'formato' | 'firma' | 'vencido' | 'claims' };

const ROLES_VALIDOS = new Set<Rol>(['ADMIN', 'BECARIO', 'DEPENDENCIA']);

export function verificarTokenMovil(
  token: string,
  opciones?: { ahoraMs?: number; secreto?: string },
): ResultadoJwtMovil {
  const partes = token.trim().split('.');
  if (partes.length !== 3) return { ok: false, motivo: 'formato' };

  const [headerStr, payloadStr, firmaRecibida] = partes;
  if (!headerStr || !payloadStr || !firmaRecibida) {
    return { ok: false, motivo: 'formato' };
  }

  const secreto = obtenerSecretoJwt(opciones?.secreto);
  const firmaEsperada = Buffer.from(firmarHmac(`${headerStr}.${payloadStr}`, secreto));
  const firmaDada = Buffer.from(firmaRecibida);
  if (
    firmaEsperada.length !== firmaDada.length ||
    !timingSafeEqual(firmaEsperada, firmaDada)
  ) {
    return { ok: false, motivo: 'firma' };
  }

  try {
    const header = JSON.parse(Buffer.from(headerStr, 'base64url').toString('utf8')) as {
      alg?: string;
    };
    if (header.alg !== 'HS256') return { ok: false, motivo: 'formato' };

    const claims = JSON.parse(
      Buffer.from(payloadStr, 'base64url').toString('utf8'),
    ) as Partial<MobileJwtClaims>;

    if (
      claims.iss !== JWT_ISSUER ||
      claims.aud !== JWT_AUDIENCE ||
      typeof claims.sub !== 'string' ||
      typeof claims.name !== 'string' ||
      typeof claims.exp !== 'number' ||
      !claims.rol ||
      !ROLES_VALIDOS.has(claims.rol)
    ) {
      return { ok: false, motivo: 'claims' };
    }

    const ahoraSeg = Math.floor((opciones?.ahoraMs ?? Date.now()) / 1000);
    if (claims.exp <= ahoraSeg) {
      return { ok: false, motivo: 'vencido' };
    }

    return {
      ok: true,
      exp: claims.exp,
      user: {
        id: claims.sub,
        rol: claims.rol,
        email: typeof claims.email === 'string' ? claims.email : null,
        name: claims.name,
      },
    };
  } catch {
    return { ok: false, motivo: 'formato' };
  }
}

export function extraerBearerToken(request: Request): string | null {
  const authHeader = request.headers.get('authorization');
  if (!authHeader) return null;
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  return match?.[1]?.trim() || null;
}

export async function requireMobileUser(
  request: Request,
): Promise<
  { ok: true; user: MobileUserPayload } | { ok: false; response: NextResponse }
> {
  const token = extraerBearerToken(request);
  if (!token) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Falta el encabezado Authorization: Bearer <token>.' },
        { status: 401 },
      ),
    };
  }

  const resultado = verificarTokenMovil(token);
  if (!resultado.ok) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error:
            resultado.motivo === 'vencido'
              ? 'La sesión móvil venció. Inicia sesión nuevamente.'
              : 'Token de autenticación inválido.',
        },
        { status: 401 },
      ),
    };
  }

  const usuarioDb = await db.usuario.findUnique({
    where: { id: resultado.user.id },
    select: {
      id: true,
      nombre: true,
      email: true,
      rol: true,
      activo: true,
      dependencia: { select: { activa: true, email: true } },
    },
  });

  if (
    !usuarioDb ||
    !usuarioDb.activo ||
    (usuarioDb.rol === 'DEPENDENCIA' && usuarioDb.dependencia?.activa === false)
  ) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Tu cuenta está inactiva o fue deshabilitada.' },
        { status: 403 },
      ),
    };
  }

  return {
    ok: true,
    user: {
      id: usuarioDb.id,
      rol: usuarioDb.rol,
      email: usuarioDb.dependencia?.email ?? usuarioDb.email,
      name: usuarioDb.nombre,
    },
  };
}

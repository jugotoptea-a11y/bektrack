import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { NextResponse } from 'next/server';
import type { PlataformaMovil } from '@becatrack/contracts';
import { db } from '@/lib/db';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import type { Rol } from '@/lib/permissions';

export const ACCESS_TOKEN_TTL_SEGUNDOS = 60 * 15; // 15 minutos
export const MOBILE_JWT_TTL_SEGUNDOS = ACCESS_TOKEN_TTL_SEGUNDOS;
export const REFRESH_TOKEN_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 días

const JWT_ISSUER = 'becatrack';
const JWT_AUDIENCE = 'becatrack-mobile';
const LIMPIEZA_SESIONES_INTERVALO_MS = 10 * 60_000;
const RETENCION_SESION_EXPIRADA_MS = 7 * 24 * 60 * 60 * 1000;
const RETENCION_SESION_REVOCADA_MS = 30 * 24 * 60 * 60 * 1000;
let ultimaLimpiezaSesionesMs = 0;

export interface MobileUserPayload {
  id: string;
  rol: Rol;
  email: string | null;
  name: string;
  tv?: number;
}

interface MobileJwtClaims extends MobileUserPayload {
  sub: string;
  iss: string;
  aud: string;
  iat: number;
  exp: number;
  tv: number;
}

function obtenerSecretoJwt(secretoOverride?: string): string {
  if (secretoOverride) return secretoOverride;

  const dedicado = process.env.MOBILE_JWT_SECRET?.trim();
  if (dedicado) {
    if (
      (process.env.NODE_ENV === 'production' ||
        process.env.VERCEL_ENV === 'production') &&
      dedicado.length < 32
    ) {
      throw new Error('MOBILE_JWT_SECRET debe tener al menos 32 caracteres en producción.');
    }
    return dedicado;
  }

  const enProduccion =
    process.env.NODE_ENV === 'production' ||
    process.env.VERCEL_ENV === 'production';
  const permitirFallback = process.env.ALLOW_AUTH_SECRET_FALLBACK === 'true';

  if (enProduccion && !permitirFallback) {
    throw new Error(
      'Falta MOBILE_JWT_SECRET en producción (o define ALLOW_AUTH_SECRET_FALLBACK=true en transición).',
    );
  }

  const fallback = process.env.AUTH_SECRET?.trim();
  if (!fallback) {
    throw new Error('Falta MOBILE_JWT_SECRET o AUTH_SECRET para firmar tokens móviles.');
  }
  return fallback;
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
  const exp = iat + (opciones?.ttlSegundos ?? ACCESS_TOKEN_TTL_SEGUNDOS);
  const tv = usuario.tv ?? 1;

  const header = base64UrlJson({ alg: 'HS256', typ: 'JWT' });
  const payload = base64UrlJson({
    sub: usuario.id,
    id: usuario.id,
    rol: usuario.rol,
    email: usuario.email,
    name: usuario.name,
    tv,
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
  | { ok: true; user: MobileUserPayload & { tv: number }; exp: number }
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

    if (
      typeof claims.tv !== 'number' ||
      !Number.isInteger(claims.tv) ||
      claims.tv < 1
    ) {
      return { ok: false, motivo: 'claims' };
    }

    return {
      ok: true,
      exp: claims.exp,
      user: {
        id: claims.sub,
        rol: claims.rol,
        email: typeof claims.email === 'string' ? claims.email : null,
        name: claims.name,
        tv: claims.tv,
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

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token.trim(), 'utf8').digest('hex');
}

export function generarRefreshTokenOpaco(): { token: string; tokenHash: string } {
  const token = randomBytes(32).toString('base64url');
  return { token, tokenHash: hashRefreshToken(token) };
}

type ClienteSesion = Pick<PrismaClient, 'sesionMovil' | 'usuario' | '$transaction'>;

export async function crearSesionMovil(
  client: Pick<PrismaClient, 'sesionMovil'>,
  params: {
    usuarioId: string;
    dispositivoNombre?: string;
    plataforma?: PlataformaMovil;
    appVersion?: string;
    ahoraMs?: number;
  },
): Promise<{
  sesionId: string;
  familiaId: string;
  refreshToken: string;
  refreshExpiresAt: Date;
}> {
  const ahoraMs = params.ahoraMs ?? Date.now();
  const refreshExpiresAt = new Date(ahoraMs + REFRESH_TOKEN_TTL_MS);
  const familiaId = randomUUID();
  const { token, tokenHash } = generarRefreshTokenOpaco();

  const sesion = await client.sesionMovil.create({
    data: {
      usuarioId: params.usuarioId,
      familiaId,
      tokenHash,
      dispositivoNombre: params.dispositivoNombre ?? null,
      plataforma: params.plataforma ?? null,
      appVersion: params.appVersion ?? null,
      expiraEn: refreshExpiresAt,
      ultimoUsoEn: new Date(ahoraMs),
    },
    select: { id: true, familiaId: true },
  });

  if (
    client === db &&
    ahoraMs - ultimaLimpiezaSesionesMs >= LIMPIEZA_SESIONES_INTERVALO_MS
  ) {
    ultimaLimpiezaSesionesMs = ahoraMs;
    void limpiarSesionesMovilesExpiradas(client, ahoraMs).catch(() => {});
  }

  return {
    sesionId: sesion.id,
    familiaId: sesion.familiaId,
    refreshToken: token,
    refreshExpiresAt,
  };
}

export async function limpiarSesionesMovilesExpiradas(
  client: Pick<PrismaClient, 'sesionMovil'>,
  ahoraMs = Date.now(),
): Promise<number> {
  if (typeof client.sesionMovil?.deleteMany !== 'function') return 0;
  const corteExpiradas = new Date(ahoraMs - RETENCION_SESION_EXPIRADA_MS);
  const corteRevocadas = new Date(ahoraMs - RETENCION_SESION_REVOCADA_MS);
  const res = await client.sesionMovil.deleteMany({
    where: {
      OR: [
        { expiraEn: { lt: corteExpiradas } },
        { revocadoEn: { lt: corteRevocadas } },
      ],
    },
  });
  return res.count;
}

export type ResultadoRotacionSesion =
  | {
      ok: true;
      accessToken: string;
      accessExpiresIn: number;
      refreshToken: string;
      refreshExpiresAt: Date;
      user: {
        id: string;
        rol: Rol;
        email: string | null;
        name: string;
        debeCambiarClave: boolean;
        becarioId: string | null;
        dependenciaId: string | null;
        tokenVersion: number;
      };
    }
  | { ok: false; motivo: 'invalido' | 'vencido' | 'revocado' | 'reuso' | 'inactivo' };

export async function rotarSesionMovil(
  client: ClienteSesion,
  params: {
    refreshToken: string;
    appVersion?: string;
    ahoraMs?: number;
    secretoJwt?: string;
  },
): Promise<ResultadoRotacionSesion> {
  const ahoraMs = params.ahoraMs ?? Date.now();
  const ahoraDate = new Date(ahoraMs);
  const tokenHash = hashRefreshToken(params.refreshToken);

  const actual = await client.sesionMovil.findUnique({
    where: { tokenHash },
    include: {
      usuario: {
        select: {
          id: true,
          nombre: true,
          email: true,
          rol: true,
          activo: true,
          debeCambiarClave: true,
          tokenVersion: true,
          becario: { select: { id: true } },
          dependencia: { select: { id: true, activa: true, email: true } },
        },
      },
    },
  });

  if (!actual) return { ok: false, motivo: 'invalido' };

  // Detección de reutilización: un refresh ya rotado revoca toda su familia.
  if (actual.rotadoEn !== null) {
    await client.sesionMovil.updateMany({
      where: { familiaId: actual.familiaId, revocadoEn: null },
      data: { revocadoEn: ahoraDate },
    });
    return { ok: false, motivo: 'reuso' };
  }

  if (actual.revocadoEn !== null) return { ok: false, motivo: 'revocado' };
  if (actual.expiraEn.getTime() <= ahoraMs) return { ok: false, motivo: 'vencido' };

  const u = actual.usuario;
  if (!u || !u.activo || (u.rol === 'DEPENDENCIA' && !u.dependencia?.activa)) {
    return { ok: false, motivo: 'inactivo' };
  }

  const refreshExpiresAt = new Date(ahoraMs + REFRESH_TOKEN_TTL_MS);
  const { token: nuevoRefresh, tokenHash: nuevoHash } = generarRefreshTokenOpaco();

  const rotado = await client.$transaction(async (tx: Prisma.TransactionClient) => {
    const nuevo = await tx.sesionMovil.create({
      data: {
        usuarioId: u.id,
        familiaId: actual.familiaId,
        tokenHash: nuevoHash,
        dispositivoNombre: actual.dispositivoNombre,
        plataforma: actual.plataforma,
        appVersion: params.appVersion ?? actual.appVersion,
        expiraEn: refreshExpiresAt,
        ultimoUsoEn: ahoraDate,
      },
      select: { id: true },
    });

    const res = await tx.sesionMovil.updateMany({
      where: { id: actual.id, rotadoEn: null, revocadoEn: null },
      data: {
        rotadoEn: ahoraDate,
        reemplazadoPorId: nuevo.id,
        ultimoUsoEn: ahoraDate,
      },
    });

    if (res.count === 0) {
      await tx.sesionMovil.updateMany({
        where: { familiaId: actual.familiaId, revocadoEn: null },
        data: { revocadoEn: ahoraDate },
      });
      return false;
    }
    return true;
  });

  if (!rotado) return { ok: false, motivo: 'reuso' };

  const email = u.dependencia?.email ?? u.email;
  const tv = u.tokenVersion ?? 1;
  const accessToken = firmarTokenMovil(
    { id: u.id, rol: u.rol, email, name: u.nombre, tv },
    { ahoraMs, secreto: params.secretoJwt },
  );

  return {
    ok: true,
    accessToken,
    accessExpiresIn: ACCESS_TOKEN_TTL_SEGUNDOS,
    refreshToken: nuevoRefresh,
    refreshExpiresAt,
    user: {
      id: u.id,
      rol: u.rol,
      email,
      name: u.nombre,
      debeCambiarClave: u.debeCambiarClave,
      becarioId: u.becario?.id ?? null,
      dependenciaId: u.dependencia?.id ?? null,
      tokenVersion: tv,
    },
  };
}

export async function revocarSesionMovilPorToken(
  client: Pick<PrismaClient, 'sesionMovil'>,
  refreshToken: string,
  ahora = new Date(),
): Promise<void> {
  const tokenHash = hashRefreshToken(refreshToken);
  await client.sesionMovil.updateMany({
    where: { tokenHash, revocadoEn: null },
    data: { revocadoEn: ahora },
  });
}

/**
 * Revoca toda la familia de un `refreshToken` válido (no revocado y no expirado)
 * y, si se provee `pushToken`, desactiva el dispositivo del mismo propietario en
 * una sola transacción. Nunca desactiva por `pushToken` sin probar propiedad.
 */
export async function revocarFamiliaSesionMovilPorToken(
  client: Pick<PrismaClient, 'sesionMovil' | 'dispositivoPush' | '$transaction'>,
  refreshToken: string,
  opciones?: { pushToken?: string; ahora?: Date },
): Promise<{ usuarioId: string | null }> {
  const ahora = opciones?.ahora ?? new Date();
  const tokenHash = hashRefreshToken(refreshToken);
  const sesion = await client.sesionMovil.findUnique({
    where: { tokenHash },
    select: {
      usuarioId: true,
      familiaId: true,
      revocadoEn: true,
      expiraEn: true,
    },
  });

  if (!sesion || sesion.revocadoEn !== null || sesion.expiraEn.getTime() <= ahora.getTime()) {
    return { usuarioId: null };
  }

  await client.$transaction(async (tx) => {
    await tx.sesionMovil.updateMany({
      where: { familiaId: sesion.familiaId, revocadoEn: null },
      data: { revocadoEn: ahora },
    });
    if (opciones?.pushToken) {
      await tx.dispositivoPush.updateMany({
        where: {
          token: opciones.pushToken,
          usuarioId: sesion.usuarioId,
          activo: true,
        },
        data: { activo: false },
      });
    }
  });

  return { usuarioId: sesion.usuarioId };
}

export async function revocarSesionesMovilesUsuario(
  tx: Pick<Prisma.TransactionClient, 'sesionMovil'>,
  usuarioId: string,
  ahora = new Date(),
): Promise<void> {
  await tx.sesionMovil.updateMany({
    where: { usuarioId, revocadoEn: null },
    data: { revocadoEn: ahora },
  });
}

export async function revocarSesionesMovilesUsuarios(
  tx: Pick<Prisma.TransactionClient, 'sesionMovil'>,
  usuarioIds: string[],
  ahora = new Date(),
): Promise<void> {
  if (usuarioIds.length === 0) return;
  await tx.sesionMovil.updateMany({
    where: { usuarioId: { in: usuarioIds }, revocadoEn: null },
    data: { revocadoEn: ahora },
  });
}

/**
 * Wrapper retrocompatible para rutas legacy que solo aceptan Bearer JWT.
 * Valida `tokenVersion` contra `estado-usuario.ts` y estado activo.
 */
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

  const estado = await obtenerEstadoUsuario(resultado.user.id);
  const bloqueadoPorDependencia =
    resultado.user.rol === 'DEPENDENCIA' && !estado.dependenciaActiva;

  if (!estado.activo || bloqueadoPorDependencia) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Tu cuenta está inactiva o fue deshabilitada.' },
        { status: 403 },
      ),
    };
  }

  if (resultado.user.tv !== estado.tokenVersion) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'La sesión fue revocada. Inicia sesión nuevamente.' },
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
      dependencia: { select: { email: true } },
    },
  });

  if (!usuarioDb) {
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
      tv: estado.tokenVersion,
    },
  };
}

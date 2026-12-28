import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import type { ErrorCode } from '@becatrack/contracts';
import { obtenerEstadoUsuario } from './estado-usuario';
import { extraerBearerToken, verificarTokenMovil } from './mobile-auth';
import type { Rol } from './permissions';

export const CABECERAS_DESCARGA_PRIVADA = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'private, no-store',
} as const;

export interface ApiUsuario {
  id: string;
  rol: Rol;
  name?: string | null;
  email?: string | null;
}

export type ResultadoApiAuth =
  | { ok: true; usuario: ApiUsuario }
  | { ok: false; response: NextResponse };

export interface ApiActor {
  id: string;
  rol: Rol;
  name: string;
  email: string | null;
  debeCambiarClave: boolean;
  tokenVersion: number;
  becarioId: string | null;
  dependenciaId: string | null;
  origenAuth: 'bearer' | 'cookie';
}

export type ResultadoApiActor =
  | { ok: true; actor: ApiActor }
  | { ok: false; status: number; code: ErrorCode; message: string };

const METODOS_SEGUROS = new Set(['GET', 'HEAD', 'OPTIONS']);

function extraerOrigenDeHeader(valor: string | null): string | null {
  if (!valor) return null;
  try {
    return new URL(valor).origin;
  } catch {
    return null;
  }
}

/**
 * Validación CSRF para mutaciones autenticadas por cookie.
 * Exige `Sec-Fetch-Site: same-origin` u `Origin` coincidente con `AUTH_URL` o el host actual.
 */
export function validarCsrfCookie(request: Request): boolean {
  if (METODOS_SEGUROS.has(request.method.toUpperCase())) return true;

  const secFetchSite = request.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site') return false;
  if (secFetchSite === 'same-origin') return true;

  const origin = extraerOrigenDeHeader(request.headers.get('origin'));
  if (!origin) return false;

  const origenesPermitidos = new Set<string>();
  const authUrlOrigin = extraerOrigenDeHeader(process.env.AUTH_URL ?? null);
  if (authUrlOrigin) origenesPermitidos.add(authUrlOrigin);

  const vercelUrl = process.env.VERCEL_URL?.trim();
  if (vercelUrl) {
    const derivadoVercel = extraerOrigenDeHeader(
      vercelUrl.startsWith('http') ? vercelUrl : `https://${vercelUrl}`,
    );
    if (derivadoVercel) origenesPermitidos.add(derivadoVercel);
  }

  try {
    origenesPermitidos.add(new URL(request.url).origin);
  } catch {
    // URL relativa o inválida
  }

  // Confiar en headers forwarded únicamente detrás de Vercel (sobrescribe el valor del cliente).
  if (process.env.VERCEL === '1') {
    const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
    const proto = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() || 'https';
    if (forwardedHost) {
      const derivado = extraerOrigenDeHeader(`${proto}://${forwardedHost}`);
      if (derivado) origenesPermitidos.add(derivado);
    }
  }

  return origenesPermitidos.has(origin);
}

/**
 * Autentica un actor de `/api/v1/*` por Bearer JWT o cookie de Auth.js.
 * Revalida `activo`, `dependenciaActiva`, `tokenVersion` (para Bearer),
 * bloqueo duro `debeCambiarClave` (`403 PASSWORD_CHANGE_REQUIRED`) y CSRF en cookies.
 */
export async function requireApiActor(
  request: Request,
  opciones?: {
    rolesPermitidos?: readonly Rol[];
    permitirCambioClave?: boolean;
  },
): Promise<ResultadoApiActor> {
  const bearer = extraerBearerToken(request);
  let id: string;
  let rol: Rol;
  let name: string;
  let email: string | null;
  let origenAuth: 'bearer' | 'cookie';
  let claimTv: number | null = null;

  if (bearer) {
    const ver = verificarTokenMovil(bearer);
    if (!ver.ok) {
      return {
        ok: false,
        status: 401,
        code: 'UNAUTHORIZED',
        message:
          ver.motivo === 'vencido'
            ? 'La sesión venció. Inicia sesión nuevamente.'
            : 'Token de autenticación inválido.',
      };
    }
    id = ver.user.id;
    rol = ver.user.rol;
    name = ver.user.name;
    email = ver.user.email;
    claimTv = ver.user.tv;
    origenAuth = 'bearer';
  } else {
    if (!validarCsrfCookie(request)) {
      return {
        ok: false,
        status: 403,
        code: 'FORBIDDEN',
        message: 'Solicitud rechazada por validación de origen (CSRF).',
      };
    }
    const session = await auth();
    const usuario = session?.user;
    if (!usuario) {
      return {
        ok: false,
        status: 401,
        code: 'UNAUTHORIZED',
        message: 'No autenticado.',
      };
    }
    id = usuario.id;
    rol = usuario.rol;
    name = usuario.name ?? '';
    email = usuario.email ?? null;
    origenAuth = 'cookie';
  }

  const estado = await obtenerEstadoUsuario(id);
  const bloqueadoPorDependencia = rol === 'DEPENDENCIA' && !estado.dependenciaActiva;

  if (!estado.activo || bloqueadoPorDependencia) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      message: 'Tu cuenta está inactiva o fue deshabilitada.',
    };
  }

  if (origenAuth === 'bearer' && claimTv !== null && claimTv !== estado.tokenVersion) {
    return {
      ok: false,
      status: 401,
      code: 'UNAUTHORIZED',
      message: 'La sesión fue revocada. Inicia sesión nuevamente.',
    };
  }

  if (!opciones?.permitirCambioClave && estado.debeCambiarClave) {
    return {
      ok: false,
      status: 403,
      code: 'PASSWORD_CHANGE_REQUIRED',
      message: 'Debes actualizar tu contraseña inicial antes de continuar.',
    };
  }

  if (opciones?.rolesPermitidos && !opciones.rolesPermitidos.includes(rol)) {
    return {
      ok: false,
      status: 403,
      code: 'FORBIDDEN',
      message: 'No autorizado para realizar esta acción.',
    };
  }

  return {
    ok: true,
    actor: {
      id,
      rol,
      name,
      email,
      debeCambiarClave: estado.debeCambiarClave,
      tokenVersion: estado.tokenVersion,
      becarioId: estado.becarioId,
      dependenciaId: estado.dependenciaId,
      origenAuth,
    },
  };
}

/**
 * Autentica y revalida estado activo en endpoints API (sin `redirect()` de Next.js).
 * Si se especifican `rolesPermitidos`, exige que `usuario.rol` esté incluido.
 */
export async function requireApiUser(
  rolesPermitidos?: readonly Rol[],
): Promise<ResultadoApiAuth> {
  const session = await auth();
  const usuario = session?.user;
  if (!usuario) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'No autenticado' },
        { status: 401, headers: CABECERAS_DESCARGA_PRIVADA },
      ),
    };
  }

  const estado = await obtenerEstadoUsuario(usuario.id);
  const bloqueadoPorDependencia =
    usuario.rol === 'DEPENDENCIA' && !estado.dependenciaActiva;

  if (!estado.activo || bloqueadoPorDependencia) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'Tu cuenta está inactiva.' },
        { status: 403, headers: CABECERAS_DESCARGA_PRIVADA },
      ),
    };
  }

  if (rolesPermitidos && !rolesPermitidos.includes(usuario.rol)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'No autorizado' },
        { status: 403, headers: CABECERAS_DESCARGA_PRIVADA },
      ),
    };
  }

  return { ok: true, usuario };
}

import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { obtenerEstadoUsuario } from './estado-usuario';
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

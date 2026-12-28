import { db } from './db';

export interface EstadoUsuario {
  activo: boolean;
  debeCambiarClave: boolean;
  dependenciaActiva: boolean;
  tokenVersion: number;
  becarioId: string | null;
  dependenciaId: string | null;
}

const TTL_MS = 60_000;
const cacheEstado = new Map<string, { expira: number; valor: EstadoUsuario }>();
const enVuelo = new Map<string, Promise<EstadoUsuario>>();

export async function obtenerEstadoUsuario(userId: string): Promise<EstadoUsuario> {
  // En entornos serverless multi-instancia (Vercel) se evita la caché local de 60 s
  // para que las desactivaciones y rotaciones de tokenVersion se reflejen de inmediato.
  const usarCacheLocal = process.env.VERCEL !== '1';
  const ahora = Date.now();
  if (usarCacheLocal) {
    const entrada = cacheEstado.get(userId);
    if (entrada && entrada.expira > ahora) {
      return entrada.valor;
    }
  }

  const pendiente = enVuelo.get(userId);
  if (pendiente) return pendiente;

  const promesa = (async () => {
    try {
      const usuario = await db.usuario.findUnique({
        where: { id: userId },
        select: {
          activo: true,
          debeCambiarClave: true,
          tokenVersion: true,
          becario: { select: { id: true } },
          dependencia: { select: { id: true, activa: true } },
        },
      });
      const valor: EstadoUsuario = usuario
        ? {
            activo: usuario.activo,
            debeCambiarClave: usuario.debeCambiarClave,
            dependenciaActiva: Boolean(usuario.activo && usuario.dependencia?.activa),
            tokenVersion: usuario.tokenVersion ?? 1,
            becarioId: usuario.becario?.id ?? null,
            dependenciaId: usuario.dependencia?.id ?? null,
          }
        : {
            activo: false,
            debeCambiarClave: false,
            dependenciaActiva: false,
            tokenVersion: 0,
            becarioId: null,
            dependenciaId: null,
          };

      if (usarCacheLocal) {
        cacheEstado.set(userId, { expira: Date.now() + TTL_MS, valor });
      }
      return valor;
    } finally {
      enVuelo.delete(userId);
    }
  })();

  enVuelo.set(userId, promesa);
  return promesa;
}

export function invalidarEstadoUsuarios(userId?: string) {
  if (userId) {
    cacheEstado.delete(userId);
    enVuelo.delete(userId);
  } else {
    cacheEstado.clear();
    enVuelo.clear();
  }
}

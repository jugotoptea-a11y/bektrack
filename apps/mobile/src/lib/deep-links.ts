import * as Linking from 'expo-linking';
import * as Notifications from 'expo-notifications';
import type { Rol } from '@becatrack/contracts';

export function getHomeRouteForRole(rol: Rol): string {
  if (rol === 'ADMIN') return '/(app)/(admin)';
  if (rol === 'DEPENDENCIA') return '/(app)/(dependencia)';
  return '/(app)/(becario)';
}

function normalizePushTipo(raw: string): string {
  const normalized = raw.trim().toLowerCase();
  if (normalized === 'registro_horas') return 'horas';
  if (normalized === 'apoyo_staff') return 'staff';
  return normalized;
}

/**
 * Traduce rutas o notificaciones push (`becatrack://...` o `{ tipo, id }`)
 * a una ruta segura dentro del grupo del rol autenticado.
 * Acepta alias retrocompatibles (`registro_horas`, `apoyo_staff`, `solicitudId`).
 */
export function resolveDeepLinkForRole(
  rol: Rol,
  payload: {
    url?: string | null;
    tipo?: string | null;
    id?: string | null;
    solicitudId?: string | null;
  },
): string | null {
  const targetId = payload.id ?? payload.solicitudId ?? null;

  if (payload.tipo) {
    const tipo = normalizePushTipo(payload.tipo);
    if (rol === 'BECARIO') {
      if (tipo === 'horas') return '/(app)/(becario)/horas';
      if (tipo === 'staff') return '/(app)/(becario)/apoyos-staff';
      if (tipo === 'disciplina' || tipo === 'acta') return '/(app)/(becario)/disciplina';
      if (tipo === 'proyecto' && targetId) {
        return `/(app)/(becario)/proyectos/${encodeURIComponent(targetId)}`;
      }
      if (tipo === 'calendario' || tipo === 'evento') return '/(app)/(becario)/calendario';
    }
    if (rol === 'DEPENDENCIA') {
      if (tipo === 'horas') return '/(app)/(dependencia)/registro-horas';
      if (tipo === 'staff') return '/(app)/(dependencia)/solicitudes-staff';
      if (tipo === 'calendario') return '/(app)/(dependencia)/calendario';
    }
    if (rol === 'ADMIN') {
      if (tipo === 'escanear' && targetId) {
        return `/(app)/(admin)/escanear/${encodeURIComponent(targetId)}`;
      }
      if (tipo === 'evento' && targetId) {
        return `/(app)/(admin)/eventos/${encodeURIComponent(targetId)}`;
      }
      if (tipo === 'staff' && targetId) {
        return `/(app)/(admin)/staff/${encodeURIComponent(targetId)}`;
      }
      if (tipo === 'staff') return '/(app)/(admin)/staff';
      if (tipo === 'disciplina') return '/(app)/(admin)/disciplina';
      if (tipo === 'proyecto' && targetId) {
        return `/(app)/(admin)/proyectos/${encodeURIComponent(targetId)}`;
      }
    }
  }

  if (payload.url) {
    const parsed = Linking.parse(payload.url);
    const path = (parsed.path ?? '').replace(/^\/+/, '');
    if (!path) return null;

    if (rol === 'BECARIO') {
      if (path.startsWith('horas')) return '/(app)/(becario)/horas';
      if (path.startsWith('apoyos-staff')) return '/(app)/(becario)/apoyos-staff';
      if (path.startsWith('disciplina')) return '/(app)/(becario)/disciplina';
      if (path.startsWith('calendario')) return '/(app)/(becario)/calendario';
      if (path.startsWith('proyectos/')) {
        const id = path.slice('proyectos/'.length);
        return id ? `/(app)/(becario)/proyectos/${encodeURIComponent(id)}` : '/(app)/(becario)/proyectos';
      }
    } else if (rol === 'DEPENDENCIA') {
      if (path.startsWith('registro-horas')) return '/(app)/(dependencia)/registro-horas';
      if (path.startsWith('solicitudes-staff')) return '/(app)/(dependencia)/solicitudes-staff';
      if (path.startsWith('calendario')) return '/(app)/(dependencia)/calendario';
    } else if (rol === 'ADMIN') {
      if (path.startsWith('escanear/')) {
        const id = path.slice('escanear/'.length);
        return id ? `/(app)/(admin)/escanear/${encodeURIComponent(id)}` : '/(app)/(admin)/escanear';
      }
      if (path.startsWith('eventos/')) {
        const id = path.slice('eventos/'.length);
        return id ? `/(app)/(admin)/eventos/${encodeURIComponent(id)}` : '/(app)/(admin)/eventos';
      }
      if (path.startsWith('staff/')) {
        const id = path.slice('staff/'.length);
        return id ? `/(app)/(admin)/staff/${encodeURIComponent(id)}` : '/(app)/(admin)/staff';
      }
    }
  }

  return null;
}

export function subscribeNotificationDeepLinks(
  getRol: () => Rol | null,
  navigate: (route: string) => void,
): () => void {
  const sub = Notifications.addNotificationResponseReceivedListener((response) => {
    const rol = getRol();
    if (!rol) return;
    const data = response.notification.request.content.data as
      | Record<string, unknown>
      | undefined;
    const route = resolveDeepLinkForRole(rol, {
      url: typeof data?.url === 'string' ? data.url : null,
      tipo: typeof data?.tipo === 'string' ? data.tipo : null,
      id: typeof data?.id === 'string' ? data.id : null,
      solicitudId: typeof data?.solicitudId === 'string' ? data.solicitudId : null,
    });
    if (route) {
      navigate(route);
    }
  });

  return () => {
    sub.remove();
  };
}

import Pusher from 'pusher-js';
import type { PusherAuthResponse } from '@becatrack/contracts';
import { getApiBaseUrl, getAppVersion, refreshAccessToken } from './api-client';
import { getCachedSession } from './auth-store';

export interface EventScannerSubscription {
  connected: boolean;
  disconnect: () => void;
}

export function isPusherConfigured(): boolean {
  return Boolean(
    process.env.EXPO_PUBLIC_PUSHER_KEY?.trim() &&
      process.env.EXPO_PUBLIC_PUSHER_CLUSTER?.trim(),
  );
}

async function authorizePrivateChannel(
  socketId: string,
  channelName: string,
): Promise<PusherAuthResponse> {
  const url = `${getApiBaseUrl()}/api/v1/realtime/pusher/auth`;

  async function requestAuth(token: string | null): Promise<Response> {
    const body = new URLSearchParams({
      socket_id: socketId,
      channel_name: channelName,
    }).toString();

    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'X-App-Version': getAppVersion(),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body,
    });
  }

  let response = await requestAuth(getCachedSession()?.accessToken ?? null);
  if (response.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      response = await requestAuth(refreshed);
    }
  }

  if (!response.ok) {
    throw new Error(`No autorizado en canal Pusher (${response.status}).`);
  }

  const data = (await response.json()) as PusherAuthResponse;
  if (!data?.auth) {
    throw new Error('Respuesta de autorización Pusher incompleta.');
  }
  return data;
}

/**
 * Conecta Pusher exclusivamente para el canal privado `private-evento-<id>`
 * de la pantalla activa de escáner/asistencia de ADMIN (tope 100 conexiones Sandbox).
 */
export function subscribeEventScannerRealtime(params: {
  eventoId: string;
  onScanEvent: () => void;
  onStateChange?: (connected: boolean) => void;
}): EventScannerSubscription {
  const key = process.env.EXPO_PUBLIC_PUSHER_KEY?.trim();
  const cluster = process.env.EXPO_PUBLIC_PUSHER_CLUSTER?.trim();

  if (!key || !cluster) {
    params.onStateChange?.(false);
    return {
      connected: false,
      disconnect: () => undefined,
    };
  }

  const channelName = `private-evento-${params.eventoId}`;
  const pusher = new Pusher(key, {
    cluster,
    forceTLS: true,
    channelAuthorization: {
      customHandler: (authParams, callback) => {
        void authorizePrivateChannel(authParams.socketId, authParams.channelName)
          .then((authData) => callback(null, authData))
          .catch((err) =>
            callback(err instanceof Error ? err : new Error('Error Pusher auth'), null),
          );
      },
    },
  });

  const channel = pusher.subscribe(channelName);
  channel.bind('escaneo-registrado', () => {
    params.onScanEvent();
  });

  pusher.connection.bind('connected', () => params.onStateChange?.(true));
  pusher.connection.bind('disconnected', () => params.onStateChange?.(false));
  pusher.connection.bind('error', () => params.onStateChange?.(false));

  return {
    connected: true,
    disconnect: () => {
      try {
        channel.unbind_all();
        pusher.unsubscribe(channelName);
        pusher.disconnect();
      } catch {
        // Ignorar errores al cerrar socket ya desconectado.
      }
      params.onStateChange?.(false);
    },
  };
}

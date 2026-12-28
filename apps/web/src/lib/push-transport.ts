import type { PrismaClient } from '@prisma/client';
import { db } from './db';
import { dividirEnLotes, esTokenExpoValido, type MensajeExpoPush } from './expo-push';
import { logJson } from './logger';
import { ejecutarPostRespuesta } from './post-response';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const LOTE_MAX = 100;

export interface PushDispatchResult {
  enviados: number;
  tokensInvalidos: string[];
}

export interface PushTransport {
  enviar(mensajes: MensajeExpoPush[]): Promise<PushDispatchResult>;
}

interface ExpoTicket {
  status?: 'ok' | 'error';
  details?: { error?: string };
}

/**
 * Transporte oficial Expo Push Service (FCM v1 Android / APNs iOS vía EAS).
 * Usa `EXPO_ACCESS_TOKEN` si está definido y detecta tickets `DeviceNotRegistered`.
 */
export const expoPushTransport: PushTransport = {
  async enviar(mensajes: MensajeExpoPush[]): Promise<PushDispatchResult> {
    const validos = mensajes.filter((m) => esTokenExpoValido(m.to));
    if (validos.length === 0) return { enviados: 0, tokensInvalidos: [] };

    const headers: Record<string, string> = {
      Accept: 'application/json',
      'Content-Type': 'application/json',
    };
    const accessToken = process.env.EXPO_ACCESS_TOKEN?.trim();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }

    let enviados = 0;
    const tokensInvalidos: string[] = [];

    for (const lote of dividirEnLotes(validos, LOTE_MAX)) {
      try {
        const resp = await fetch(EXPO_PUSH_URL, {
          method: 'POST',
          headers,
          body: JSON.stringify(
            lote.map((m) => ({
              to: m.to.trim(),
              sound: 'default',
              title: m.title,
              body: m.body,
              data: m.data,
            })),
          ),
          signal: AbortSignal.timeout(5000),
        });

        if (!resp.ok) {
          logJson('warn', 'push_expo_http_error', { status: resp.status });
          continue;
        }

        const payload = (await resp.json().catch(() => null)) as {
          data?: ExpoTicket[];
        } | null;

        if (Array.isArray(payload?.data)) {
          payload.data.forEach((ticket, idx) => {
            if (ticket?.status === 'ok') {
              enviados++;
            } else if (ticket?.details?.error === 'DeviceNotRegistered') {
              const token = lote[idx]?.to;
              if (token) tokensInvalidos.push(token.trim());
            }
          });
        } else {
          logJson('warn', 'push_expo_unexpected_payload', { lote: lote.length });
        }
      } catch (err) {
        logJson('warn', 'push_expo_network_error', { error: err });
      }
    }

    return { enviados, tokensInvalidos };
  },
};

export async function desactivarTokensPushInvalidos(
  tokens: string[],
  client: Pick<PrismaClient, 'dispositivoPush'> = db,
): Promise<number> {
  if (tokens.length === 0) return 0;
  const unicos = Array.from(new Set(tokens.map((t) => t.trim()).filter(Boolean)));
  if (unicos.length === 0) return 0;

  const res = await client.dispositivoPush.updateMany({
    where: { token: { in: unicos }, activo: true },
    data: { activo: false },
  });
  return res.count;
}

export async function enviarPushAUsuariosAhora(
  usuarioIds: string[],
  notificacion: { title: string; body: string; data?: Record<string, unknown> },
  opciones?: {
    transport?: PushTransport;
    client?: Pick<PrismaClient, 'dispositivoPush'>;
  },
): Promise<{ enviados: number; desactivados: number }> {
  const client = opciones?.client ?? db;
  const transport = opciones?.transport ?? expoPushTransport;
  const ids = Array.from(new Set(usuarioIds.filter(Boolean)));
  if (ids.length === 0) return { enviados: 0, desactivados: 0 };

  const dispositivos = await client.dispositivoPush.findMany({
    where: { usuarioId: { in: ids }, activo: true, proveedor: 'EXPO' },
    select: { token: true },
  });

  if (dispositivos.length === 0) return { enviados: 0, desactivados: 0 };

  const mensajes: MensajeExpoPush[] = dispositivos.map((d) => ({
    to: d.token,
    title: notificacion.title,
    body: notificacion.body,
    data: notificacion.data,
  }));

  const resultado = await transport.enviar(mensajes);
  const desactivados = await desactivarTokensPushInvalidos(
    resultado.tokensInvalidos,
    client,
  );
  return { enviados: resultado.enviados, desactivados };
}

/**
 * Encola el envío de push notifications después de responder el request (`after()`).
 */
export function notificarUsuariosPush(
  usuarioIds: string[],
  notificacion: { title: string; body: string; data?: Record<string, unknown> },
): void {
  if (usuarioIds.length === 0) return;
  ejecutarPostRespuesta(async () => {
    await enviarPushAUsuariosAhora(usuarioIds, notificacion);
  });
}

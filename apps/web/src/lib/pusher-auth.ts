import { db } from '@/lib/db';
import { firmarCanalPrivado, obtenerConfigPusher } from '@/lib/pusher';

const SOCKET_ID_REGEX = /^\d{1,20}\.\d{1,20}$/;
const CANAL_EVENTO_REGEX = /^private-evento-[a-zA-Z0-9_-]{1,100}$/;

export type ResultadoAuthPusher =
  | { ok: true; auth: string }
  | { ok: false; status: 400 | 404 | 503; error: string };

/**
 * Lógica compartida de autorización de canales privados de asistencia en vivo
 * entre `/api/pusher/autorizar` (web) y `/api/v1/realtime/pusher/auth` (móvil/API v1).
 */
export async function autorizarCanalEventoPusher(
  socketId: unknown,
  canal: unknown,
): Promise<ResultadoAuthPusher> {
  if (
    typeof socketId !== 'string' ||
    !SOCKET_ID_REGEX.test(socketId) ||
    typeof canal !== 'string' ||
    !CANAL_EVENTO_REGEX.test(canal)
  ) {
    return { ok: false, status: 400, error: 'Solicitud inválida' };
  }

  const config = obtenerConfigPusher();
  if (!config) {
    return { ok: false, status: 503, error: 'Pusher no configurado' };
  }

  const eventoId = canal.slice('private-evento-'.length);
  const evento = await db.evento.findUnique({
    where: { id: eventoId },
    select: { id: true },
  });
  if (!evento) {
    return { ok: false, status: 404, error: 'Evento no encontrado' };
  }

  return { ok: true, auth: firmarCanalPrivado(config, socketId, canal) };
}

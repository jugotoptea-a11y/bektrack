import { db } from '@/lib/db';
import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { firmarCanalPrivado, obtenerConfigPusher } from '@/lib/pusher';

export async function POST(req: Request) {
  const headers = CABECERAS_DESCARGA_PRIVADA;
  const authRes = await requireApiUser(['ADMIN']);
  if (!authRes.ok) return authRes.response;
  const body = await req.formData().catch(() => null);
  const socketId = body?.get('socket_id');
  const canal = body?.get('channel_name');
  if (typeof socketId !== 'string' || !/^\d{1,20}\.\d{1,20}$/.test(socketId) ||
      typeof canal !== 'string' || !/^private-evento-[a-zA-Z0-9_-]{1,100}$/.test(canal)) {
    return Response.json({ error: 'Solicitud inválida' }, { status: 400, headers });
  }
  const config = obtenerConfigPusher();
  if (!config) return Response.json({ error: 'Pusher no configurado' }, { status: 503, headers });
  const evento = await db.evento.findUnique({ where: { id: canal.slice('private-evento-'.length) }, select: { id: true } });
  if (!evento) return Response.json({ error: 'Evento no encontrado' }, { status: 404, headers });
  return Response.json({ auth: firmarCanalPrivado(config, socketId, canal) }, { headers });
}

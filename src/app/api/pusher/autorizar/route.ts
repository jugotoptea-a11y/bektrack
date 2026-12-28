import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { autorizarCanalEventoPusher } from '@/lib/pusher-auth';

export async function POST(req: Request) {
  const headers = CABECERAS_DESCARGA_PRIVADA;
  const authRes = await requireApiUser(['ADMIN']);
  if (!authRes.ok) return authRes.response;

  const body = await req.formData().catch(() => null);
  const res = await autorizarCanalEventoPusher(
    body?.get('socket_id'),
    body?.get('channel_name'),
  );
  if (!res.ok) {
    return Response.json({ error: res.error }, { status: res.status, headers });
  }
  return Response.json({ auth: res.auth }, { headers });
}

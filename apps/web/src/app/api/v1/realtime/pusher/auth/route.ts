import { CABECERAS_DESCARGA_PRIVADA, requireApiActor } from '@/lib/api-guards';
import { handleApiV1, jsonApiError } from '@/lib/api-v1';
import { autorizarCanalEventoPusher } from '@/lib/pusher-auth';

export const runtime = 'nodejs';

/**
 * Excepción documentada al sobre canónico `/api/v1/*` (SDD §10.3):
 * Pusher Channels exige `application/x-www-form-urlencoded` y respuesta `{ auth }` cruda.
 */
export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { rolesPermitidos: ['ADMIN'] });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }

    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });

    const body = await request.formData().catch(() => null);
    const res = await autorizarCanalEventoPusher(
      body?.get('socket_id'),
      body?.get('channel_name'),
    );
    if (!res.ok) {
      return Response.json(
        { error: res.error },
        {
          status: res.status,
          headers: { ...CABECERAS_DESCARGA_PRIVADA, 'X-Request-Id': requestId },
        },
      );
    }

    return Response.json(
      { auth: res.auth },
      {
        headers: { ...CABECERAS_DESCARGA_PRIVADA, 'X-Request-Id': requestId },
      },
    );
  });
}

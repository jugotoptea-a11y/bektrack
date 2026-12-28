import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import { cambiarClaveService } from '@/modules/cuenta/service';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { permitirCambioClave: true });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }

    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });

    const body = await leerJsonBody(request);
    if (!body.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }

    const result = await cambiarClaveService(authRes.actor, body.data);
    return responderServiceResult(result, requestId);
  });
}

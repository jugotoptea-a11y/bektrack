import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  responderServiceResult,
} from '@/lib/api-v1';
import { enviarEtapaARevisionService } from '@/modules/proyectos/service';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; etapaId: string }> },
) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, {
      rolesPermitidos: ['ADMIN', 'BECARIO'],
    });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
    const { id, etapaId } = await params;
    const res = await enviarEtapaARevisionService(authRes.actor, etapaId, id);
    return responderServiceResult(res, requestId);
  });
}

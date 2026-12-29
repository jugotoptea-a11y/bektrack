import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import { revisarEtapaProyectoService } from '@/modules/proyectos/service';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string; etapaId: string }> },
) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { rolesPermitidos: ['ADMIN'] });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
    const bodyRes = await leerJsonBody(request);
    if (!bodyRes.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }
    const { id, etapaId } = await params;
    const res = await revisarEtapaProyectoService(
      authRes.actor,
      etapaId,
      bodyRes.data,
      id,
    );
    return responderServiceResult(res, requestId);
  });
}

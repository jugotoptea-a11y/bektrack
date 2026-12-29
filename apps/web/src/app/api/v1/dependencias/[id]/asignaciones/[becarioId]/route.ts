import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  responderServiceResult,
} from '@/lib/api-v1';
import { quitarBecarioDependenciaService } from '@/modules/dependencias/service';

export const runtime = 'nodejs';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string; becarioId: string }> },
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
    const { id, becarioId } = await params;
    const res = await quitarBecarioDependenciaService(authRes.actor, id, becarioId);
    return responderServiceResult(res, requestId);
  });
}

import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  responderServiceResult,
} from '@/lib/api-v1';
import { cerrarAsistenciaYEmitirLlamadosService } from '@/modules/disciplina/service';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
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
    const { id } = await params;
    const res = await cerrarAsistenciaYEmitirLlamadosService(authRes.actor, id);
    return responderServiceResult(res, requestId);
  });
}

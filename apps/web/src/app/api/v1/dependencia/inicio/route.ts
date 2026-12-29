import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  responderServiceResult,
} from '@/lib/api-v1';
import { obtenerInicioDependenciaService } from '@/modules/horas/service';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, {
      rolesPermitidos: ['DEPENDENCIA'],
    });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
    const periodo = new URL(request.url).searchParams.get('periodo')?.trim() || undefined;
    const res = await obtenerInicioDependenciaService(authRes.actor, periodo);
    return responderServiceResult(res, requestId);
  });
}

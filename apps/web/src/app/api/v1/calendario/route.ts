import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  responderServiceResult,
} from '@/lib/api-v1';
import { obtenerCalendarioPorRolService } from '@/modules/asistencia/service';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request);
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
    const params = new URL(request.url).searchParams;
    const periodoCodigo = params.get('periodo')?.trim() || undefined;
    const proyectoId = params.get('proyecto')?.trim() || undefined;
    const res = await obtenerCalendarioPorRolService(authRes.actor, {
      periodoCodigo,
      proyectoId,
    });
    return responderServiceResult(res, requestId);
  });
}

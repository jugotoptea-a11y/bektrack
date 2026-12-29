import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  responderServiceResult,
} from '@/lib/api-v1';
import { obtenerDisciplinaAdminService } from '@/modules/disciplina/service';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { rolesPermitidos: ['ADMIN'] });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
    const sp = new URL(request.url).searchParams;
    const periodoCodigo = sp.get('periodo')?.trim() || undefined;
    const incluirAnulados = sp.get('incluirAnulados') === 'true' || sp.get('incluirAnulados') === '1';
    const res = await obtenerDisciplinaAdminService(authRes.actor, {
      periodoCodigo,
      incluirAnulados,
    });
    return responderServiceResult(res, requestId);
  });
}

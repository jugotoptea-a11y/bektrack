import { requireApiActor } from '@/lib/api-guards';
import { handleApiV1, jsonApiError, jsonApiOk } from '@/lib/api-v1';
import { obtenerMetricasResumen } from '@/modules/metricas/queries';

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
    const periodo = new URL(request.url).searchParams.get('periodo')?.trim() || undefined;
    const metricas = await obtenerMetricasResumen(periodo);
    return jsonApiOk(metricas, { requestId });
  });
}

import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import { actualizarHorasRequeridasService } from '@/modules/crm/service';

export const runtime = 'nodejs';

export async function PATCH(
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
    const bodyRes = await leerJsonBody<{ horasRequeridas?: unknown }>(request);
    if (!bodyRes.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }
    const { id } = await params;
    const res = await actualizarHorasRequeridasService(
      authRes.actor,
      id,
      bodyRes.data?.horasRequeridas,
    );
    return responderServiceResult(res, requestId);
  });
}

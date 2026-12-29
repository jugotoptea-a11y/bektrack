import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import {
  crearBecarioService,
  listarBecariosCrmService,
} from '@/modules/crm/service';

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
    const q = sp.get('q')?.trim() || undefined;
    const soloActivos = sp.get('soloActivos') === 'true' || sp.get('soloActivos') === '1';
    const res = await listarBecariosCrmService(authRes.actor, { q, soloActivos });
    return responderServiceResult(res, requestId);
  });
}

export async function POST(request: Request) {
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
    const res = await crearBecarioService(authRes.actor, bodyRes.data);
    return responderServiceResult(res, requestId, { status: 201 });
  });
}

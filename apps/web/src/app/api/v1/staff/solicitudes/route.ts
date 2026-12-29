import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import {
  crearSolicitudStaffService,
  listarSolicitudesStaffService,
} from '@/modules/solicitudes-staff/service';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, {
      rolesPermitidos: ['ADMIN', 'DEPENDENCIA'],
    });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
    const periodo = new URL(request.url).searchParams.get('periodo')?.trim() || undefined;
    const res = await listarSolicitudesStaffService(authRes.actor, periodo);
    return responderServiceResult(res, requestId);
  });
}

export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, {
      rolesPermitidos: ['ADMIN', 'DEPENDENCIA'],
    });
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
    const res = await crearSolicitudStaffService(authRes.actor, bodyRes.data);
    return responderServiceResult(res, requestId, { status: 201 });
  });
}

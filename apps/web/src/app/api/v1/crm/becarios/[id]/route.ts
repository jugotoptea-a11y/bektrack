import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import {
  cambiarEstadoBecarioService,
  editarBecarioService,
  eliminarBecarioService,
  obtenerFichaBecarioService,
} from '@/modules/crm/service';

export const runtime = 'nodejs';

export async function GET(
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
    const res = await obtenerFichaBecarioService(authRes.actor, id);
    return responderServiceResult(res, requestId);
  });
}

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
    const bodyRes = await leerJsonBody<Record<string, unknown>>(request);
    if (!bodyRes.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }
    const { id } = await params;
    if (bodyRes.data?.accion === 'ESTADO') {
      const res = await cambiarEstadoBecarioService(
        authRes.actor,
        id,
        Boolean(bodyRes.data.activo),
        typeof bodyRes.data.motivo === 'string' ? bodyRes.data.motivo : undefined,
      );
      return responderServiceResult(res, requestId);
    }
    const res = await editarBecarioService(authRes.actor, id, bodyRes.data);
    return responderServiceResult(res, requestId);
  });
}

export async function DELETE(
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
    const res = await eliminarBecarioService(authRes.actor, id);
    return responderServiceResult(res, requestId);
  });
}

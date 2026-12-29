import { EliminarEtapaProyectoRequestSchema } from '@becatrack/contracts';
import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import {
  crearEtapaProyectoService,
  editarEtapaProyectoService,
  eliminarEtapaProyectoService,
} from '@/modules/proyectos/service';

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
    const bodyRes = await leerJsonBody(request);
    if (!bodyRes.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }
    const { id } = await params;
    const res = await crearEtapaProyectoService(authRes.actor, id, bodyRes.data);
    return responderServiceResult(res, requestId, { status: 201 });
  });
}

export async function PATCH(request: Request) {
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
    const res = await editarEtapaProyectoService(authRes.actor, bodyRes.data);
    return responderServiceResult(res, requestId);
  });
}

export async function DELETE(request: Request) {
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
    const parsed = EliminarEtapaProyectoRequestSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return jsonApiError('VALIDATION_ERROR', 'etapaId inválido.', { requestId });
    }
    const res = await eliminarEtapaProyectoService(authRes.actor, parsed.data.etapaId);
    return responderServiceResult(res, requestId);
  });
}

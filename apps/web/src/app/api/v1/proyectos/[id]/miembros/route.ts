import { DesvincularMiembroProyectoRequestSchema } from '@becatrack/contracts';
import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import {
  desvincularMiembroProyectoService,
  vincularMiembroProyectoService,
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
    const res = await vincularMiembroProyectoService(authRes.actor, id, bodyRes.data);
    return responderServiceResult(res, requestId, { status: 201 });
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
    const parsed = DesvincularMiembroProyectoRequestSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return jsonApiError('VALIDATION_ERROR', 'miembroId inválido.', { requestId });
    }
    const res = await desvincularMiembroProyectoService(
      authRes.actor,
      parsed.data.miembroId,
    );
    return responderServiceResult(res, requestId);
  });
}

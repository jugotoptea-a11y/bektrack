import { AsignarBecarioDependenciaRequestSchema } from '@becatrack/contracts';
import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
  zodFieldErrors,
} from '@/lib/api-v1';
import { hoyBogotaYmd } from '@/lib/fechas';
import { trasladarBecarioDependenciaService } from '@/modules/dependencias/service';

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
    const parsed = AsignarBecarioDependenciaRequestSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Datos de asignación inválidos.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }
    const { id: dependenciaId } = await params;
    const res = await trasladarBecarioDependenciaService(authRes.actor, {
      becarioId: parsed.data.becarioId,
      dependenciaId,
      fechaEfectiva: parsed.data.fechaEfectiva ?? hoyBogotaYmd(),
      motivoCambio: parsed.data.motivoCambio,
    });
    return responderServiceResult(res, requestId, { status: 201 });
  });
}

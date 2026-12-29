import { EscanearQrRequestSchema } from '@becatrack/contracts';
import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  jsonApiOk,
  leerJsonBody,
  zodFieldErrors,
} from '@/lib/api-v1';
import { procesarEscaneoQr } from '@/modules/asistencia/procesar-escaneo';

export const runtime = 'nodejs';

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
    const parsed = EscanearQrRequestSchema.safeParse(bodyRes.data);
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Datos de escaneo inválidos.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }

    const resultado = await procesarEscaneoQr(parsed.data);
    return jsonApiOk(resultado, { requestId });
  });
}

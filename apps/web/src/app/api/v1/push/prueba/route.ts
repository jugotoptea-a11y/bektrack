import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  jsonApiOk,
  leerJsonBody,
  zodFieldErrors,
} from '@/lib/api-v1';
import { PushTestRequestSchema } from '@becatrack/contracts';
import { enviarPushAUsuariosAhora } from '@/lib/push-transport';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request);
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }

    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });

    const rawBody = await leerJsonBody(request);
    const parsed = PushTestRequestSchema.safeParse(rawBody.ok ? rawBody.data : {});
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Solicitud de prueba push inválida.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }

    const titulo = parsed.data.titulo ?? 'BecaTrack';
    const cuerpo =
      parsed.data.cuerpo ?? 'Notificación de prueba enviada correctamente.';

    const { enviados, desactivados } = await enviarPushAUsuariosAhora(
      [authRes.actor.id],
      {
        title: titulo,
        body: cuerpo,
        data: { tipo: 'prueba', ts: Date.now() },
      },
    );

    return jsonApiOk(
      {
        ok: enviados > 0,
        enviados,
        desactivados,
        mensaje:
          enviados > 0
            ? `Notificación de prueba enviada a ${enviados} dispositivo(s).`
            : 'No se encontraron dispositivos push activos para esta cuenta.',
      },
      { requestId },
    );
  });
}

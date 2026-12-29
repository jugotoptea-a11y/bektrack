import {
  TipoArchivoPrivadoSchema,
  UrlDescargaRequestSchema,
} from '@becatrack/contracts';
import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  leerJsonBody,
  responderServiceResult,
} from '@/lib/api-v1';
import { generarUrlDescargaPrivadaService } from '@/lib/archivos-privados';

export const runtime = 'nodejs';

export async function POST(
  request: Request,
  { params }: { params: Promise<{ tipo: string; id: string }> },
) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, {
      rolesPermitidos: ['ADMIN', 'BECARIO'],
    });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });

    const { tipo, id } = await params;
    const tipoParsed = TipoArchivoPrivadoSchema.safeParse(tipo);
    if (!tipoParsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        'Tipo de archivo inválido (excusa, acta o proyecto).',
        { requestId },
      );
    }

    const bodyRes = await leerJsonBody(request);
    const modoParsed = UrlDescargaRequestSchema.safeParse(
      bodyRes.ok ? bodyRes.data : {},
    );
    const modo = modoParsed.success ? modoParsed.data.modo : 'descargar';

    const res = await generarUrlDescargaPrivadaService(
      authRes.actor,
      tipoParsed.data,
      id,
      modo,
    );
    return responderServiceResult(res, requestId);
  });
}

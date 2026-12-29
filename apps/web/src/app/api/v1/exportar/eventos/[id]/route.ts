import { CABECERAS_DESCARGA_PRIVADA, requireApiActor } from '@/lib/api-guards';
import { handleApiV1, jsonApiError } from '@/lib/api-v1';
import { generarExcelEventoAsistenciaService } from '@/modules/asistencia/exportar';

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
    const res = await generarExcelEventoAsistenciaService(authRes.actor, id);
    if (!res.ok) {
      return jsonApiError(res.error.code, res.error.message, { requestId });
    }
    return new Response(res.data.buffer, {
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'X-Request-Id': requestId,
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${res.data.filename}"`,
      },
    });
  });
}

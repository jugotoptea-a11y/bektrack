import { CABECERAS_DESCARGA_PRIVADA, requireApiActor } from '@/lib/api-guards';
import { handleApiV1, jsonApiError } from '@/lib/api-v1';
import { generarExcelProyectosService } from '@/modules/proyectos/exportar';

export const runtime = 'nodejs';

export async function GET(request: Request) {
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
    const params = new URL(request.url).searchParams;
    const res = await generarExcelProyectosService(authRes.actor, {
      proyectoId: params.get('proyectoId'),
      becarioId: params.get('becarioId'),
      codigoPeriodo: params.get('periodo')?.trim() || undefined,
    });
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

import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { generarExcelProyectosService } from '@/modules/proyectos/exportar';

export async function GET(req: Request) {
  const authRes = await requireApiUser(['ADMIN', 'BECARIO']);
  if (!authRes.ok) return authRes.response;

  const params = new URL(req.url).searchParams;
  const res = await generarExcelProyectosService(authRes.usuario, {
    proyectoId: params.get('proyectoId'),
    becarioId: params.get('becarioId'),
    codigoPeriodo: params.get('periodo')?.trim() || undefined,
  });

  if (!res.ok) {
    return Response.json(
      { error: res.error.message },
      { status: 403, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  return new Response(res.data.buffer, {
    headers: {
      ...CABECERAS_DESCARGA_PRIVADA,
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${res.data.filename}"`,
    },
  });
}

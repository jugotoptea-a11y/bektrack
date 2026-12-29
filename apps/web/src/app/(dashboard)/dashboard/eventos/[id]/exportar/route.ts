import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { generarExcelEventoAsistenciaService } from '@/modules/asistencia/exportar';

export const runtime = 'nodejs';
export const maxDuration = 15;

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(['ADMIN']);
  if (!authRes.ok) return authRes.response;

  const { id } = await params;
  const res = await generarExcelEventoAsistenciaService(authRes.usuario, id);
  if (!res.ok) {
    return Response.json(
      { error: res.error.message },
      {
        status: res.error.code === 'NOT_FOUND' ? 404 : 403,
        headers: CABECERAS_DESCARGA_PRIVADA,
      },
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

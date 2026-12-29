import { z } from 'zod';
import { CABECERAS_DESCARGA_PRIVADA, requireApiActor } from '@/lib/api-guards';
import { handleApiV1, jsonApiError } from '@/lib/api-v1';
import { obtenerPeriodosVisibles } from '@/lib/periodo';
import { sanitizarNombreArchivo } from '@/lib/r2';
import {
  generarExcelActas,
  generarExcelLlamados,
} from '@/modules/disciplina/exportar';
import {
  obtenerActasAdmin,
  obtenerLlamadosAdmin,
} from '@/modules/disciplina/queries';

export const runtime = 'nodejs';

const TipoExportacionSchema = z.enum(['actas', 'llamados']);

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { rolesPermitidos: ['ADMIN'] });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });

    const params = new URL(request.url).searchParams;
    const tipoParsed = TipoExportacionSchema.safeParse(params.get('tipo'));
    if (!tipoParsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        'Tipo de exportación inválido. Usa "actas" o "llamados".',
        { requestId },
      );
    }

    const incluirParam = (params.get('incluirAnulados') ?? '').toLowerCase();
    const incluirAnulados = incluirParam === 'true' || incluirParam === '1';
    const periodoParam = params.get('periodo')?.trim() || undefined;

    const visibles = await obtenerPeriodosVisibles('ADMIN');
    const seleccionado = periodoParam
      ? visibles.find((p) => p.codigo === periodoParam) ?? null
      : visibles.find((p) => p.activo) ?? visibles[0] ?? null;

    if (!seleccionado) {
      return jsonApiError(
        'NOT_FOUND',
        periodoParam
          ? `El periodo "${periodoParam}" no existe o no está visible.`
          : 'No hay periodos académicos visibles.',
        { requestId },
      );
    }

    const tipo = tipoParsed.data;
    const contenido =
      tipo === 'actas'
        ? await generarExcelActas(
            await obtenerActasAdmin(seleccionado.id, {
              incluirAnuladas: incluirAnulados,
            }),
          )
        : await generarExcelLlamados(
            await obtenerLlamadosAdmin(seleccionado.id, {
              incluirAnulados,
            }),
          );

    const nombre =
      sanitizarNombreArchivo(`${tipo}-${seleccionado.codigo}.xlsx`) ||
      `${tipo}.xlsx`;

    return new Response(contenido, {
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'X-Request-Id': requestId,
        'Content-Type':
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'Content-Disposition': `attachment; filename="${nombre}"`,
      },
    });
  });
}

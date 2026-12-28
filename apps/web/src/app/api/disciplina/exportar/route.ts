import { NextResponse } from 'next/server';
import { z } from 'zod';
import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { obtenerPeriodosVisibles } from '@/lib/periodo';
import { sanitizarNombreArchivo } from '@/lib/r2';
import {
  obtenerActasAdmin,
  obtenerLlamadosAdmin,
} from '@/modules/disciplina/queries';
import {
  generarExcelActas,
  generarExcelLlamados,
} from '@/modules/disciplina/exportar';

export const runtime = 'nodejs';

const TipoExportacionSchema = z.enum(['actas', 'llamados']);

export async function GET(request: Request) {
  const authRes = await requireApiUser(['ADMIN']);
  if (!authRes.ok) return authRes.response;

  const params = new URL(request.url).searchParams;
  const tipoParsed = TipoExportacionSchema.safeParse(params.get('tipo'));
  if (!tipoParsed.success) {
    return NextResponse.json(
      { error: 'Tipo de exportación inválido. Usa "actas" o "llamados".' },
      { status: 400, headers: CABECERAS_DESCARGA_PRIVADA },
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
    return NextResponse.json(
      {
        error: periodoParam
          ? `El periodo "${periodoParam}" no existe o no está visible.`
          : 'No hay periodos académicos visibles.',
      },
      { status: 404, headers: CABECERAS_DESCARGA_PRIVADA },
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
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${nombre}"`,
    },
  });
}

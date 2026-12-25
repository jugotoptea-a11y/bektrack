import ExcelJS from 'exceljs';
import { auth } from '@/auth';
import { detalleEvento } from '@/modules/asistencia/queries';
import { ETIQUETA_ESTADO, formatoFecha } from '@/modules/asistencia/resumen';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import { CABECERAS_DESCARGA_PRIVADA, textoExcelSeguro } from '@/lib/excel-seguro';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  if (!session?.user) {
    return Response.json({ error: 'No autenticado' }, { status: 401, headers: CABECERAS_DESCARGA_PRIVADA });
  }
  const estado = await obtenerEstadoUsuario(session.user.id);
  if (session.user.rol !== 'ADMIN' || !estado.activo) {
    return Response.json({ error: 'No autorizado' }, { status: 403, headers: CABECERAS_DESCARGA_PRIVADA });
  }
  const { id } = await params;
  const detalle = await detalleEvento(id);
  if (!detalle) return Response.json({ error: 'Evento no encontrado' }, { status: 404, headers: CABECERAS_DESCARGA_PRIVADA });

  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Asistencia');
  hoja.columns = [
    { header: 'Documento', key: 'documento', width: 15 },
    { header: 'Nombre', key: 'nombre', width: 32 },
    { header: 'Programa', key: 'programa', width: 26 },
    { header: 'Inicio', key: 'inicio', width: 18 },
    { header: 'Fin', key: 'fin', width: 18 },
    { header: 'Horas', key: 'horas', width: 8 },
    { header: 'Estado', key: 'estado', width: 12 },
  ];
  hoja.getRow(1).font = { bold: true };
  for (const f of detalle.filas) {
    hoja.addRow({
      documento: textoExcelSeguro(f.documento),
      nombre: textoExcelSeguro(f.nombre),
      programa: textoExcelSeguro(f.programa),
      inicio: f.inicio ? formatoFecha(f.inicio) : '-',
      fin: f.fin ? formatoFecha(f.fin) : '-',
      horas: f.horas ?? '-',
      estado: ETIQUETA_ESTADO[f.estado],
    });
  }

  const contenido = await libro.xlsx.writeBuffer();
  const nombre = detalle.evento.nombre
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .slice(0, 60);
  return new Response(contenido as ArrayBuffer, {
    headers: {
      ...CABECERAS_DESCARGA_PRIVADA,
      'Content-Type':
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="asistencia_${nombre || 'evento'}.xlsx"`,
    },
  });
}

import ExcelJS from 'exceljs';
import { textoExcelSeguro } from '@/lib/excel-seguro';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { detalleEvento } from './queries';
import { ETIQUETA_ESTADO, formatoFecha } from './resumen';

export async function generarExcelEventoAsistenciaService(
  actor: ActorContext,
  eventoId: string,
): Promise<ServiceResult<{ buffer: ArrayBuffer; filename: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede exportar reportes de asistencia.');
  }
  const detalle = await detalleEvento(eventoId);
  if (!detalle) {
    return fail('NOT_FOUND', 'Evento no encontrado.');
  }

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

  return ok({
    buffer: contenido as ArrayBuffer,
    filename: `asistencia_${nombre || 'evento'}.xlsx`,
  });
}

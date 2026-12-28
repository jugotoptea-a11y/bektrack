import ExcelJS from 'exceljs';
import { textoExcelSeguro } from '@/lib/excel-seguro';
import type { ActaAdminFila, LlamadoAdminFila } from './queries';

/** Genera el libro Excel `.xlsx` con la hoja `Actas` y las 8 columnas canónicas. */
export async function generarExcelActas(
  filas: readonly ActaAdminFila[],
): Promise<ArrayBuffer> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Actas');
  hoja.columns = [
    { header: 'N° Aparición', key: 'numeroAparicion', width: 14 },
    { header: 'Promoción', key: 'promocion', width: 14 },
    { header: 'Documento', key: 'documento', width: 18 },
    { header: 'Becario', key: 'becario', width: 32 },
    { header: 'Correo', key: 'correo', width: 32 },
    { header: 'Semestre', key: 'semestre', width: 12 },
    { header: 'Fecha', key: 'fecha', width: 14 },
    { header: 'Estado', key: 'estado', width: 16 },
  ];
  hoja.getRow(1).font = { bold: true };
  hoja.getColumn('documento').numFmt = '@';

  for (const f of filas) {
    hoja.addRow({
      numeroAparicion: f.numeroAparicion ?? '',
      promocion: textoExcelSeguro(f.promocion),
      documento: textoExcelSeguro(f.documento),
      becario: textoExcelSeguro(f.becarioNombre),
      correo: textoExcelSeguro(f.correo),
      semestre: f.semestre ?? '',
      fecha: f.fechaIso,
      estado: textoExcelSeguro(f.estadoEtiqueta),
    });
  }

  return (await libro.xlsx.writeBuffer()) as ArrayBuffer;
}

/** Genera el libro Excel `.xlsx` con la hoja `Llamados` y las 8 columnas canónicas. */
export async function generarExcelLlamados(
  filas: readonly LlamadoAdminFila[],
): Promise<ArrayBuffer> {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Llamados');
  hoja.columns = [
    { header: 'Promoción', key: 'promocion', width: 14 },
    { header: 'Documento', key: 'documento', width: 18 },
    { header: 'Becario', key: 'becario', width: 32 },
    { header: 'Correo', key: 'correo', width: 32 },
    { header: 'Semestre', key: 'semestre', width: 12 },
    { header: 'Fecha', key: 'fecha', width: 14 },
    { header: 'Tipo de evento', key: 'tipoEvento', width: 24 },
    { header: 'Motivo', key: 'motivo', width: 42 },
  ];
  hoja.getRow(1).font = { bold: true };
  hoja.getColumn('documento').numFmt = '@';

  for (const f of filas) {
    hoja.addRow({
      promocion: textoExcelSeguro(f.promocion),
      documento: textoExcelSeguro(f.documento),
      becario: textoExcelSeguro(f.becarioNombre),
      correo: textoExcelSeguro(f.correo),
      semestre: f.semestre ?? '',
      fecha: f.fechaIso,
      tipoEvento: textoExcelSeguro(f.tipoEvento),
      motivo: textoExcelSeguro(f.motivo),
    });
  }

  return (await libro.xlsx.writeBuffer()) as ArrayBuffer;
}

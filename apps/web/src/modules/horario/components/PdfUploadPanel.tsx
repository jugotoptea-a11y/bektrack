'use client';

import React, { useState } from 'react';
import type { Workbook } from 'exceljs';
import {
  previewSchedulesPdf,
  applySchedulesPdf,
  getSchedulesVerificationData,
  type PdfPreviewStudent,
  type PdfScheduleRow,
} from '../actions';

type Fila = Record<string, string | number>;

function agregarHoja(libro: Workbook, nombre: string, filas: Fila[], anchos: number[]) {
  const hoja = libro.addWorksheet(nombre);
  const columnas = Object.keys(filas[0] ?? {});
  hoja.columns = columnas.map((c, i) => ({ header: c, key: c, width: anchos[i] ?? 15 }));
  hoja.getRow(1).font = { bold: true };
  for (const f of filas) hoja.addRow(f);
}

const MAX_PDF_FILES_TOTAL = 150;
const MAX_PDF_BYTES_SINGLE = 4 * 1024 * 1024; // 4 MB por archivo
const MAX_PDF_BYTES_TOTAL = 50 * 1024 * 1024; // 50 MB acumulados en lotes
const MAX_PDF_BATCH_BYTES = Math.floor(3.5 * 1024 * 1024); // 3.5 MB por lote (< 4.5 MB Vercel)
const MAX_PDF_BATCH_COUNT = 20;

function dividirPdfEnLotes(files: File[]): File[][] {
  const lotes: File[][] = [];
  let loteActual: File[] = [];
  let bytesActual = 0;

  for (const file of files) {
    const superaBytes =
      loteActual.length > 0 && bytesActual + file.size > MAX_PDF_BATCH_BYTES;
    const superaCantidad = loteActual.length >= MAX_PDF_BATCH_COUNT;
    if (superaBytes || superaCantidad) {
      lotes.push(loteActual);
      loteActual = [];
      bytesActual = 0;
    }
    loteActual.push(file);
    bytesActual += file.size;
  }
  if (loteActual.length > 0) {
    lotes.push(loteActual);
  }
  return lotes;
}

export default function PdfUploadPanel() {
  const [pdfPreview, setPdfPreview] = useState<{
    estudiantes: PdfPreviewStudent[];
    ignored: string[];
    schedulesToInsert: PdfScheduleRow[];
  } | null>(null);
  const [pdfPromo, setPdfPromo] = useState('2024');
  const [isPdfLoading, setIsPdfLoading] = useState(false);
  const [batchProgress, setBatchProgress] = useState('');
  const [isExporting, setIsExporting] = useState(false);
  const [pdfSuccess, setPdfSuccess] = useState('');

  const handleDownloadExcel = async () => {
    setIsExporting(true);
    try {
      const data = await getSchedulesVerificationData();
      if (data.totalEstudiantes === 0 && data.totalHorarios === 0) {
        alert(
          'No hay datos de estudiantes ni horarios registrados actualmente en la base de datos.',
        );
        setIsExporting(false);
        return;
      }

      // exceljs reemplaza a xlsx (SheetJS de npm tiene vulnerabilidades sin parche)
      const { default: ExcelJS } = await import('exceljs');
      const libro = new ExcelJS.Workbook();
      agregarHoja(
        libro,
        'Horarios Detallados',
        data.detalleHorarios.length > 0
          ? data.detalleHorarios
          : [{ Mensaje: 'No hay horarios cargados actualmente en la base de datos' }],
        [15, 35, 12, 25, 28, 15, 16, 12, 12, 12, 12, 16, 38, 30],
      );
      agregarHoja(
        libro,
        'Resumen por Estudiante',
        data.resumenEstudiantes,
        [15, 35, 12, 25, 28, 15, 16, 16, 18, 14, 65],
      );

      const fecha = new Date().toISOString().slice(0, 10);
      const contenido = await libro.xlsx.writeBuffer();
      const url = URL.createObjectURL(
        new Blob([contenido], {
          type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        }),
      );
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = `verificacion_horarios_${fecha}.xlsx`;
      enlace.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      alert('Error generando el archivo Excel: ' + msg);
    }
    setIsExporting(false);
  };

  const handlePdfFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const selected = Array.from(e.target.files);

    if (selected.length > MAX_PDF_FILES_TOTAL) {
      alert(`Máximo ${MAX_PDF_FILES_TOTAL} archivos PDF por carga.`);
      return;
    }
    let totalBytes = 0;
    for (const f of selected) {
      if (f.size === 0 || f.size > MAX_PDF_BYTES_SINGLE) {
        alert(`El archivo "${f.name}" supera el límite de 4 MB o está vacío.`);
        return;
      }
      totalBytes += f.size;
    }
    if (totalBytes > MAX_PDF_BYTES_TOTAL) {
      alert('El tamaño total de los PDFs supera el límite de 50 MB.');
      return;
    }

    setIsPdfLoading(true);
    setPdfSuccess('');
    setBatchProgress('');
    try {
      const lotes = dividirPdfEnLotes(selected);
      const estudiantesMap = new Map<string, PdfPreviewStudent>();
      const ignored: string[] = [];
      const schedulesToInsert: PdfScheduleRow[] = [];

      for (let i = 0; i < lotes.length; i++) {
        if (lotes.length > 1) {
          setBatchProgress(`Analizando lote ${i + 1} de ${lotes.length}...`);
        }
        const formData = new FormData();
        lotes[i].forEach((f) => formData.append('files', f));
        const preview = await previewSchedulesPdf(formData, pdfPromo);

        for (const est of preview.estudiantes) {
          const prev = estudiantesMap.get(est.id);
          if (prev) {
            prev.materiasCount += est.materiasCount;
          } else {
            estudiantesMap.set(est.id, { ...est });
          }
        }
        ignored.push(...preview.ignored);
        schedulesToInsert.push(...preview.schedulesToInsert);
      }

      setPdfPreview({
        estudiantes: Array.from(estudiantesMap.values()),
        ignored,
        schedulesToInsert,
      });
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      alert('Error procesando PDFs: ' + msg);
    }
    setBatchProgress('');
    setIsPdfLoading(false);
  };

  const confirmPdf = async () => {
    if (
      !pdfPreview ||
      !window.confirm(
        '¿Está seguro de aplicar estos horarios? Se reemplazarán los horarios anteriores de los estudiantes identificados.',
      )
    ) {
      return;
    }

    setIsPdfLoading(true);
    try {
      const total = await applySchedulesPdf(pdfPreview.schedulesToInsert);
      setPdfSuccess(
        `¡Se cargaron ${total} materias/franjas en total exitosamente!`,
      );
      setPdfPreview(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      alert('Error guardando horarios: ' + msg);
    }
    setIsPdfLoading(false);
  };

  return (
    <div className="rounded-xl border border-[#CCCCCC] bg-[#F7F7F7] p-5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-3">
        <h3 className="m-0 text-base font-bold text-[#262626]">
          Actualizar Horarios desde PDFs
        </h3>
        <button
          type="button"
          onClick={handleDownloadExcel}
          disabled={isExporting}
          className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#078930] px-4 py-2 text-[13px] font-bold text-white shadow-[0_2px_6px_rgba(7,137,48,0.2)] hover:bg-[#078930]/90 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isExporting
            ? 'Generando Excel...'
            : '↓ Descargar Excel de Horarios Actuales (Verificación)'}
        </button>
      </div>
      <p className="mb-4 text-sm text-[#595959]">
        Selecciona la promoción y sube uno o múltiples archivos PDF. El sistema
        cruzará la información con los estudiantes actuales. Si el estudiante ya
        tenía un horario, será reemplazado.
      </p>

      <div className="mb-5">
        <label className="mb-2 block text-[13px] font-bold text-[#262626]">
          Promoción de los archivos a subir:
        </label>
        <input
          type="text"
          value={pdfPromo}
          onChange={(e) => setPdfPromo(e.target.value)}
          className="w-[150px] rounded-lg border border-[#CCCCCC] p-2 text-sm focus:border-[#A3161A] focus:outline-none"
        />
      </div>

      <div className="rounded-lg border-2 border-dashed border-[#CCCCCC] bg-white p-8 text-center">
        <input
          type="file"
          accept=".pdf"
          multiple
          id="pdfUpload"
          className="sr-only"
          onChange={handlePdfFiles}
        />
        <label
          htmlFor="pdfUpload"
          className="cursor-pointer font-bold text-[#A3161A]"
        >
          {isPdfLoading
            ? batchProgress || 'Analizando PDFs, por favor espera...'
            : 'Haz clic aquí para seleccionar múltiples PDFs'}
        </label>
      </div>

      {pdfSuccess && (
        <div className="mt-4 rounded-md bg-[#078930]/10 p-2.5 text-[#078930]">
          {pdfSuccess}
        </div>
      )}

      {pdfPreview && (
        <div className="mt-7">
          <h4 className="mb-2 text-sm font-bold text-[#262626]">
            Resumen de Extracción
          </h4>

          {pdfPreview.ignored.length > 0 && (
            <div className="mb-5 rounded-lg border border-[#A3161A]/30 bg-[#A3161A]/10 p-4">
              <h5 className="mt-0 text-sm font-bold text-[#A3161A]">
                Archivos Ignorados o sin coincidencias (
                {pdfPreview.ignored.length})
              </h5>
              <ul className="m-0 max-h-[100px] list-disc overflow-y-auto pl-5 text-xs text-[#7A1013]">
                {pdfPreview.ignored.map((ig, i) => (
                  <li key={i}>{ig}</li>
                ))}
              </ul>
            </div>
          )}

          <h5 className="text-sm font-bold text-[#262626]">
            Estudiantes Identificados ({pdfPreview.estudiantes.length})
          </h5>
          <div className="mt-2.5 max-h-[300px] overflow-y-auto rounded-lg border border-[#CCCCCC]">
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-[#F7F7F7]">
                <tr>
                  <th className="border-b border-[#CCCCCC] p-2 text-left">
                    Nombre
                  </th>
                  <th className="border-b border-[#CCCCCC] p-2 text-center">
                    Materias Extraídas
                  </th>
                  <th className="border-b border-[#CCCCCC] p-2 text-center">
                    Acción a ejecutar
                  </th>
                </tr>
              </thead>
              <tbody>
                {pdfPreview.estudiantes.map((s, i) => (
                  <tr key={i} className="border-b border-neutral-100">
                    <td className="p-2">{s.nombre}</td>
                    <td className="p-2 text-center">{s.materiasCount}</td>
                    <td className="p-2 text-center">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] ${
                          s.estado === 'Nuevo'
                            ? 'bg-[#078930]/10 text-[#078930]'
                            : 'bg-[#FCD116]/25 text-[#262626]'
                        }`}
                      >
                        {s.estado === 'Nuevo'
                          ? 'Asignación Nueva'
                          : 'Reemplazo de Horario'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={confirmPdf}
            disabled={isPdfLoading || pdfPreview.estudiantes.length === 0}
            className="mt-5 cursor-pointer rounded-lg bg-[#A3161A] px-6 py-3 font-bold text-white hover:bg-[#7A1013] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Confirmar y Guardar Horarios
          </button>
        </div>
      )}
    </div>
  );
}

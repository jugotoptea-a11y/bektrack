'use client';

import React, { useState } from 'react';
import {
  previewStudentsCsv,
  applyStudentsCsv,
  type StudentCsvPreviewRow,
} from '../actions';

export default function CsvUploadPanel() {
  const [csvPreview, setCsvPreview] = useState<StudentCsvPreviewRow[] | null>(
    null,
  );
  const [isCsvLoading, setIsCsvLoading] = useState(false);
  const [csvSuccess, setCsvSuccess] = useState('');
  const [allowUpdate, setAllowUpdate] = useState(false);

  const downloadCsvTemplate = () => {
    const headers =
      'Documento,Primer Nombre,Segundo Nombre,Primer Apellido,Segundo Apellido,Promocion,Correo,Contacto,Municipio,Programa\n';
    const blob = new Blob([headers], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', 'plantilla_estudiantes.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleCsvFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const file = e.target.files[0];

    if (file.size > 4 * 1024 * 1024) {
      alert('El archivo CSV supera el límite máximo de 4 MB permitido por el servidor.');
      return;
    }

    setIsCsvLoading(true);
    setCsvSuccess('');
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('allowUpdate', allowUpdate.toString());
      const preview = await previewStudentsCsv(formData);
      setCsvPreview(preview);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      alert('Error procesando CSV: ' + msg);
    }
    setIsCsvLoading(false);
  };

  const hasErrors =
    csvPreview?.some((r) => r.errores && r.errores.length > 0) ?? false;

  const confirmCsv = async () => {
    if (hasErrors) {
      return alert(
        'Por favor, corrige los errores en el archivo antes de continuar.',
      );
    }
    if (
      !csvPreview ||
      !window.confirm(
        '¿Está seguro de aplicar estos cambios en la base de datos?',
      )
    ) {
      return;
    }

    setIsCsvLoading(true);
    try {
      const validos = csvPreview.map((s) => ({
        id: s.id,
        nombre_completo: s.nombre_completo,
        promo: s.promo,
        correo: s.correo,
        contacto: s.contacto,
        municipio: s.municipio,
        programa: s.programa,
        estado: s.estado,
      }));
      const res = await applyStudentsCsv(validos);
      setCsvSuccess(
        `¡Se crearon ${res.creados} y se actualizaron ${res.actualizados} estudiantes correctamente!`,
      );
      setCsvPreview(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      alert('Error aplicando cambios: ' + msg);
    }
    setIsCsvLoading(false);
  };

  return (
    <div className="rounded-xl border border-[#CCCCCC] bg-[#F7F7F7] p-5">
      <h3 className="mb-2.5 text-base font-bold text-[#262626]">
        Actualizar tabla de Estudiantes
      </h3>
      <p className="mb-4 text-sm text-[#595959]">
        Sube un archivo CSV para añadir estudiantes. Asegúrate de respetar el
        formato exacto de las columnas.
      </p>

      <label className="mb-4 flex w-fit cursor-pointer items-center rounded-lg bg-[#CCCCCC]/60 p-2.5 text-[13px]">
        <input
          type="checkbox"
          checked={allowUpdate}
          onChange={(e) => setAllowUpdate(e.target.checked)}
          className="mr-2 cursor-pointer"
        />
        Permitir actualizar los datos de estudiantes que ya existen en la base
        de datos (si el documento coincide).
      </label>

      <button
        type="button"
        onClick={downloadCsvTemplate}
        className="mb-5 cursor-pointer rounded-md bg-[#262626] px-4 py-2 text-[13px] text-white hover:bg-[#262626]/90"
      >
        ↓ Descargar plantilla CSV
      </button>

      <div className="rounded-lg border-2 border-dashed border-[#CCCCCC] bg-white p-8 text-center">
        <input
          type="file"
          accept=".csv"
          id="csvUpload"
          className="sr-only"
          onChange={handleCsvFile}
        />
        <label
          htmlFor="csvUpload"
          className="cursor-pointer font-bold text-[#A3161A]"
        >
          {isCsvLoading
            ? 'Procesando archivo...'
            : 'Haz clic aquí para seleccionar el archivo CSV'}
        </label>
      </div>

      {csvSuccess && (
        <div className="mt-4 rounded-md bg-[#078930]/10 p-2.5 text-[#078930]">
          {csvSuccess}
        </div>
      )}

      {csvPreview && (
        <div className="mt-7">
          <h4 className="mb-2 text-sm font-bold text-[#262626]">
            Vista Previa ({csvPreview.length} registros analizados)
          </h4>

          {hasErrors && (
            <div className="mb-4 rounded-md bg-[#A3161A]/10 p-2.5 text-[13px] text-[#A3161A]">
              <strong>Se encontraron errores.</strong> Por favor corrige el
              archivo y súbelo nuevamente. No podrás guardar hasta que todas las
              filas sean válidas.
            </div>
          )}

          <div className="mt-2.5 max-h-[400px] overflow-y-auto rounded-lg border border-[#CCCCCC]">
            <table className="w-full border-collapse text-[13px]">
              <thead className="sticky top-0 bg-[#F7F7F7]">
                <tr>
                  <th className="border-b border-[#CCCCCC] p-2 text-left">
                    Documento
                  </th>
                  <th className="border-b border-[#CCCCCC] p-2 text-left">
                    Nombre Compuesto
                  </th>
                  <th className="border-b border-[#CCCCCC] p-2 text-center">
                    Acción
                  </th>
                  <th className="border-b border-[#CCCCCC] p-2 text-left">
                    Estado / Errores
                  </th>
                </tr>
              </thead>
              <tbody>
                {csvPreview.map((s, i) => {
                  const errs = s.errores || [];
                  const isError = errs.length > 0;
                  return (
                    <tr
                      key={i}
                      className={`border-b border-neutral-100 ${
                        isError ? 'bg-[#A3161A]/10' : 'bg-white'
                      }`}
                    >
                      <td className="p-2">{s.id || '-'}</td>
                      <td className="p-2">{s.nombre_completo || '-'}</td>
                      <td className="p-2 text-center">
                        {isError ? (
                          <span className="font-bold text-[#A3161A]">
                            ✗ Rechazado
                          </span>
                        ) : (
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] ${
                              s.estado === 'Nuevo'
                                ? 'bg-[#078930]/10 text-[#078930]'
                                : 'bg-[#FCD116]/25 text-[#262626]'
                            }`}
                          >
                            {s.estado}
                          </span>
                        )}
                      </td>
                      <td className={`p-2 ${isError ? 'text-[#A3161A]' : 'text-[#078930]'}`}>
                        {isError ? (
                          <ul className="m-0 list-disc pl-4">
                            {errs.map((err, idx) => (
                              <li key={idx}>{err}</li>
                            ))}
                          </ul>
                        ) : (
                          '✓ Válido'
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <button
            type="button"
            onClick={confirmCsv}
            disabled={isCsvLoading || hasErrors}
            className="mt-5 cursor-pointer rounded-lg bg-[#A3161A] px-6 py-3 font-bold text-white hover:bg-[#7A1013] disabled:cursor-not-allowed disabled:opacity-50"
          >
            Confirmar y Guardar Cambios
          </button>
        </div>
      )}
    </div>
  );
}

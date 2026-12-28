'use client';
import { useState, useTransition } from 'react';
import { FileSpreadsheet, Upload } from 'lucide-react';
import {
  analizarArchivoDependencias,
  confirmarImportacionDependencias,
  type ResultadoAnalisisDependencias,
} from '@/modules/dependencias/importar';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';

export function ImportadorDependencias() {
  const [analisis, setAnalisis] = useState<ResultadoAnalisisDependencias | null>(
    null,
  );
  const [decisiones, setDecisiones] = useState<Record<string, 'OMITIR' | 'ACTUALIZAR'>>(
    {},
  );
  const [mensaje, setMensaje] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [pendiente, iniciarTransicion] = useTransition();

  function onAnalizar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setMensaje(null);
    iniciarTransicion(async () => {
      const res = await analizarArchivoDependencias(formData);
      setAnalisis(res);
      if (!res.ok) {
        setMensaje({ ok: false, mensaje: res.error ?? 'Error analizando el archivo.' });
        return;
      }
      const init: Record<string, 'OMITIR' | 'ACTUALIZAR'> = {};
      for (const d of res.duplicadas) init[d.dependenciaId] = 'OMITIR';
      setDecisiones(init);
    });
  }

  function onConfirmar() {
    if (!analisis?.ok) return;
    const actualizar = analisis.duplicadas
      .filter((d) => decisiones[d.dependenciaId] === 'ACTUALIZAR')
      .map((d) => ({
        dependenciaId: d.dependenciaId,
        responsable: d.propuesto.responsable,
        email: d.propuesto.email,
        esInstitucional: d.propuesto.esInstitucional,
      }));

    iniciarTransicion(async () => {
      const res = await confirmarImportacionDependencias({
        nuevas: analisis.nuevas,
        actualizar,
      });
      setMensaje({ ok: res.ok, mensaje: res.mensaje });
      if (res.ok) setAnalisis(null);
    });
  }

  return (
    <details className="rounded-xl border border-[#CCCCCC]/80 bg-white p-4 shadow-sm">
      <summary className="cursor-pointer text-xs font-bold text-[#A3161A] inline-flex items-center gap-1.5 hover:underline">
        <FileSpreadsheet className="h-4 w-4" />
        <span>Importar dependencias masivamente (CSV / Excel)</span>
      </summary>

      <div className="mt-4 space-y-4">
        <form onSubmit={onAnalizar} className="flex flex-wrap items-center gap-3">
          <input
            type="file"
            name="archivo"
            accept=".csv,.xlsx"
            required
            className="text-xs text-[#262626] file:mr-3 file:rounded-lg file:border-0 file:bg-[#A3161A] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-[#7A1013]"
          />
          <button
            type="submit"
            disabled={pendiente}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#262626] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{pendiente ? 'Analizando...' : 'Analizar archivo'}</span>
          </button>
          <span className="text-[11px] text-[#595959]">
            Columnas: <code>nombre</code>, <code>responsable</code>, <code>email</code>{' '}
            (opcional: <code>esInstitucional</code>). Máx. 2 MB / 500 filas.
          </span>
        </form>

        <EstadoMensaje mensaje={mensaje} />

        {analisis?.ok && (
          <div className="space-y-4 rounded-xl bg-[#F7F7F7] p-4 border border-[#CCCCCC]/70 text-xs">
            <div className="flex flex-wrap gap-3 font-bold">
              <span className="text-[#078930]">
                Nuevas: {analisis.nuevas.length}
              </span>
              <span className="text-[#C9A227]">
                Duplicadas (decidir caso por caso): {analisis.duplicadas.length}
              </span>
              <span className="text-[#A3161A]">
                Inválidas (se omiten): {analisis.invalidas.length}
              </span>
            </div>

            {analisis.duplicadas.length > 0 && (
              <div className="space-y-2">
                <p className="font-extrabold text-[#262626]">
                  Resolución de duplicados caso por caso:
                </p>
                {analisis.duplicadas.map((d) => (
                  <div
                    key={d.dependenciaId}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3 border border-[#CCCCCC]/60"
                  >
                    <div>
                      <p className="font-bold text-[#262626]">
                        Fila {d.fila}: {d.nombre}
                      </p>
                      <p className="text-[11px] text-[#595959]">
                        Actual: {d.actual.responsable} ({d.actual.email ?? 'sin correo'})
                      </p>
                      <p className="text-[11px] text-[#078930]">
                        Archivo: {d.propuesto.responsable} ({d.propuesto.email})
                      </p>
                    </div>
                    <div className="flex gap-1.5">
                      {(['OMITIR', 'ACTUALIZAR'] as const).map((op) => (
                        <button
                          key={op}
                          type="button"
                          onClick={() =>
                            setDecisiones((prev) => ({
                              ...prev,
                              [d.dependenciaId]: op,
                            }))
                          }
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                            decisiones[d.dependenciaId] === op
                              ? 'border-[#A3161A] bg-[#A3161A] text-white'
                              : 'border-[#CCCCCC] bg-white text-[#595959]'
                          }`}
                        >
                          {op === 'OMITIR' ? 'Omitir' : 'Actualizar'}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {analisis.invalidas.length > 0 && (
              <div className="space-y-1">
                <p className="font-extrabold text-[#A3161A]">Filas inválidas:</p>
                {analisis.invalidas.map((inv) => (
                  <p key={`${inv.fila}-${inv.nombre}`} className="text-[11px] text-[#595959]">
                    Fila {inv.fila} ({inv.nombre}): {inv.motivo}
                  </p>
                ))}
              </div>
            )}

            <button
              type="button"
              disabled={pendiente}
              onClick={onConfirmar}
              className="rounded-lg bg-[#078930] px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
            >
              {pendiente ? 'Importando...' : 'Confirmar importación'}
            </button>
          </div>
        )}
      </div>
    </details>
  );
}

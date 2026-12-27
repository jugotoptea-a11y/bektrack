'use client';

import { useState } from 'react';
import { Download, ExternalLink, FileUp, X } from 'lucide-react';
import { FormExcusa } from './FormExcusa';

type ExcusaItem = {
  id: string;
  titulo: string;
  motivo: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
};

type LlamadoItem = {
  id: string;
  titulo: string;
  motivo: string;
  estado: 'VIGENTE' | 'ANULADO';
  motivoAnulacion: string | null;
};

type ActaItem = {
  id: string;
  numeroCiclo: number;
  estado: 'PENDIENTE' | 'FIRMADA' | 'ANULADA';
  observaciones: string | null;
  motivoAnulacion: string | null;
  emisionDisponible: boolean;
};

type Seccion = 'llamados' | 'excusas' | 'actas';

export function PanelDisciplinaBecario({
  periodoCodigo,
  vigentes,
  excusas,
  llamados,
  actas,
  eventos,
  jornadasStaff,
  r2Listo,
}: {
  periodoCodigo: string;
  vigentes: number;
  excusas: ExcusaItem[];
  llamados: LlamadoItem[];
  actas: ActaItem[];
  eventos: { id: string; nombre: string; fechaTexto: string }[];
  jornadasStaff: { id: string; titulo: string; fechaTexto: string }[];
  r2Listo: boolean;
}) {
  const [seccion, setSeccion] = useState<Seccion>('llamados');
  const [mostrarForm, setMostrarForm] = useState(false);
  const actasActivas = actas.filter((a) => a.estado !== 'ANULADA').length;

  function seleccionarSeccion(nueva: Seccion) {
    setSeccion(nueva);
    if (nueva !== 'excusas') {
      setMostrarForm(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-3">
        <button
          type="button"
          onClick={() => seleccionarSeccion('llamados')}
          aria-pressed={seccion === 'llamados'}
          className={`rounded-xl bg-white p-4 border text-left shadow-sm transition-all cursor-pointer ${
            seccion === 'llamados'
              ? 'border-[#A3161A] ring-2 ring-[#A3161A]/15'
              : 'border-[#CCCCCC]/70 hover:border-[#A3161A]/50'
          }`}
        >
          <p className="text-xs font-bold text-[#595959]">
            Llamados vigentes ({periodoCodigo})
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#A3161A]">
            {vigentes} / 3
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#595959]">
            {llamados.length > 0 || vigentes > 0
              ? 'Ver historial de llamados →'
              : 'Sin llamados registrados'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => seleccionarSeccion('excusas')}
          aria-pressed={seccion === 'excusas'}
          className={`rounded-xl bg-white p-4 border text-left shadow-sm transition-all cursor-pointer ${
            seccion === 'excusas'
              ? 'border-[#A3161A] ring-2 ring-[#A3161A]/15'
              : 'border-[#CCCCCC]/70 hover:border-[#A3161A]/50'
          }`}
        >
          <p className="text-xs font-bold text-[#595959]">Excusas radicadas</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#262626]">
            {excusas.length}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#A3161A]">
            {excusas.length > 0
              ? 'Consultar y radicar excusa →'
              : 'Sin excusas radicadas'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => seleccionarSeccion('actas')}
          aria-pressed={seccion === 'actas'}
          className={`rounded-xl bg-white p-4 border text-left shadow-sm transition-all cursor-pointer ${
            seccion === 'actas'
              ? 'border-[#A3161A] ring-2 ring-[#A3161A]/15'
              : 'border-[#CCCCCC]/70 hover:border-[#A3161A]/50'
          }`}
        >
          <p className="text-xs font-bold text-[#595959]">Actas de compromiso</p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#262626]">
            {actasActivas}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#595959]">
            {actas.length > 0 ? 'Ver actas del periodo →' : 'Sin actas registradas'}
          </p>
        </button>
      </div>

      {seccion === 'llamados' && (
        <div className="rounded-xl bg-white p-5 border border-[#CCCCCC]/70 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#262626]">
              Llamados de atención ({llamados.length})
            </h2>
            <button
              type="button"
              onClick={() => {
                setSeccion('excusas');
                setMostrarForm(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] cursor-pointer"
            >
              <FileUp className="h-3.5 w-3.5" />
              <span>Radicar excusa</span>
            </button>
          </div>
          {llamados.length === 0 ? (
            <p className="text-xs text-[#595959]">No tienes llamados en este periodo.</p>
          ) : (
            <div className="space-y-2.5">
              {llamados.map((l) => (
                <div
                  key={l.id}
                  className="rounded-lg border border-[#CCCCCC]/60 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#262626]">{l.titulo}</span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        l.estado === 'VIGENTE'
                          ? 'border-red-200 bg-red-50 text-[#A3161A]'
                          : 'border-neutral-200 bg-neutral-100 text-[#595959]'
                      }`}
                    >
                      {l.estado === 'VIGENTE' ? 'Vigente' : 'Anulado'}
                    </span>
                  </div>
                  <p className="text-[#595959]">{l.motivo}</p>
                  {l.motivoAnulacion && (
                    <p className="text-[#078930] italic">{l.motivoAnulacion}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {seccion === 'excusas' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-[#262626]">
              Mis excusas radicadas ({excusas.length})
            </h2>
            <button
              type="button"
              onClick={() => setMostrarForm((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer ${
                mostrarForm
                  ? 'border border-[#CCCCCC] bg-white text-[#595959] hover:text-[#262626]'
                  : 'bg-[#A3161A] text-white hover:bg-[#7A1013]'
              }`}
            >
              {mostrarForm ? (
                <>
                  <X className="h-3.5 w-3.5" />
                  <span>Cerrar formulario</span>
                </>
              ) : (
                <>
                  <FileUp className="h-3.5 w-3.5" />
                  <span>Radicar nueva excusa</span>
                </>
              )}
            </button>
          </div>

          {/* Desmontaje condicional para limpiar estado previo al cerrar/cambiar de pestaña */}
          {mostrarForm && (
            <FormExcusa
              r2Listo={r2Listo}
              eventos={eventos}
              jornadasStaff={jornadasStaff}
            />
          )}

          <div className="rounded-xl bg-white p-5 border border-[#CCCCCC]/70 shadow-sm space-y-3">
            {excusas.length === 0 ? (
              <p className="text-xs text-[#595959]">Aún no has radicado excusas en este periodo.</p>
            ) : (
              excusas.map((ex) => (
                <div
                  key={ex.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#CCCCCC]/60 p-3 text-xs"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-bold text-[#262626]">{ex.titulo}</p>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          ex.estado === 'APROBADA'
                            ? 'border-emerald-200 bg-emerald-50 text-[#078930]'
                            : ex.estado === 'RECHAZADA'
                              ? 'border-red-200 bg-red-50 text-[#A3161A]'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {ex.estado === 'APROBADA'
                          ? 'Aprobada'
                          : ex.estado === 'RECHAZADA'
                            ? 'Rechazada'
                            : 'Pendiente'}
                      </span>
                    </div>
                    <p className="text-[#595959]">{ex.motivo}</p>
                  </div>
                  <a
                    href={`/api/excusas/${ex.id}/soporte`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-2.5 py-1 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Ver soporte</span>
                  </a>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {seccion === 'actas' && (
        <div className="rounded-xl bg-white p-5 border border-[#CCCCCC]/70 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-[#262626]">
            Actas de compromiso ({actas.length})
          </h2>
          {actas.length === 0 ? (
            <p className="text-xs text-[#595959]">No tienes actas en este periodo.</p>
          ) : (
            <div className="space-y-2.5">
              {actas.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-[#CCCCCC]/60 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#262626]">
                      Acta · Ciclo #{a.numeroCiclo}
                    </span>
                    <div className="flex items-center gap-2">
                      {a.emisionDisponible && (
                        <a
                          href={`/api/disciplina/actas/${a.id}/pdf`}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-2 py-1 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Descargar PDF</span>
                        </a>
                      )}
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                          a.estado === 'FIRMADA'
                            ? 'border-emerald-200 bg-emerald-50 text-[#078930]'
                            : a.estado === 'PENDIENTE'
                              ? 'border-amber-200 bg-amber-50 text-amber-800'
                              : 'border-neutral-200 bg-neutral-100 text-[#595959]'
                        }`}
                      >
                        {a.estado === 'FIRMADA'
                          ? 'Firmada'
                          : a.estado === 'PENDIENTE'
                            ? a.emisionDisponible
                              ? 'Pendiente'
                              : 'En elaboración (aún sin emitir)'
                            : 'Anulada'}
                      </span>
                    </div>
                  </div>
                  {a.motivoAnulacion && (
                    <p className="text-[#078930] italic">{a.motivoAnulacion}</p>
                  )}
                  {a.observaciones && (
                    <p className="text-[#595959]">{a.observaciones}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

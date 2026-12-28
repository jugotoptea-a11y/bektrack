'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileSignature,
  FileUp,
  X,
} from 'lucide-react';
import { firmarActaBecario } from '@/modules/disciplina/actions';
import type { ActaBecarioItem } from '@/modules/disciplina/queries';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';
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
  actas: ActaBecarioItem[];
  eventos: { id: string; nombre: string; fechaTexto: string }[];
  jornadasStaff: { id: string; titulo: string; fechaTexto: string }[];
  r2Listo: boolean;
}) {
  const router = useRouter();
  const [seccion, setSeccion] = useState<Seccion>('llamados');
  const [mostrarForm, setMostrarForm] = useState(false);
  const [pendiente, iniciarTransicion] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(
    null,
  );

  // Modal de firma digital del becario
  const [actaPorFirmar, setActaPorFirmar] = useState<ActaBecarioItem | null>(
    null,
  );
  const [aceptoFirma, setAceptoFirma] = useState(false);
  const [errorFirma, setErrorFirma] = useState<string | null>(null);
  const firmaDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = firmaDialogRef.current;
    if (!dlg) return;
    if (actaPorFirmar) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [actaPorFirmar]);

  function seleccionarSeccion(nueva: Seccion) {
    setSeccion(nueva);
    if (nueva !== 'excusas') {
      setMostrarForm(false);
    }
  }

  function abrirModalFirma(acta: ActaBecarioItem) {
    setAceptoFirma(false);
    setErrorFirma(null);
    setActaPorFirmar(acta);
  }

  function confirmarFirma(e: React.FormEvent) {
    e.preventDefault();
    if (!actaPorFirmar) return;
    if (!aceptoFirma) {
      setErrorFirma(
        'Debes confirmar que leíste y aceptas el acta de compromiso.',
      );
      return;
    }

    const actual = actaPorFirmar;
    setErrorFirma(null);
    setAviso(null);
    iniciarTransicion(async () => {
      try {
        const res = await firmarActaBecario(
          actual.id,
          true,
          actual.versionDocumento,
        );
        if (!res.ok) {
          setErrorFirma(res.mensaje);
          return;
        }
        setAviso({ ok: true, mensaje: res.mensaje });
        setActaPorFirmar(null);
        router.refresh();
      } catch {
        setErrorFirma('No se pudo registrar la firma del acta.');
      }
    });
  }

  return (
    <div className="space-y-6">
      <dialog
        ref={firmaDialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setActaPorFirmar(null);
        }}
        onClick={(e) => {
          if (e.target === firmaDialogRef.current) setActaPorFirmar(null);
        }}
        aria-labelledby="firma-acta-titulo"
        className="m-auto w-[min(92vw,30rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
      >
        {actaPorFirmar && (
          <form onSubmit={confirmarFirma} className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
              <h3
                id="firma-acta-titulo"
                className="text-base font-bold text-[#262626] flex items-center gap-2"
              >
                <FileSignature className="h-4 w-4 text-[#A3161A]" />
                <span>Firmar acta de compromiso</span>
              </h3>
              <button
                type="button"
                onClick={() => setActaPorFirmar(null)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-lg border border-[#CCCCCC]/70 bg-[#F7F7F7] p-3 text-xs space-y-1">
              <p className="font-bold text-[#262626]">
                Acta de compromiso · Aparición #
                {actaPorFirmar.numeroAparicion ?? actaPorFirmar.numeroCiclo}
              </p>
              <p className="text-[#595959]">Fecha: {actaPorFirmar.fechaIso}</p>
              {actaPorFirmar.tienePdf && (
                <a
                  href={`/api/disciplina/actas/${actaPorFirmar.id}/pdf?modo=ver`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 pt-1 font-bold text-[#A3161A] hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Abrir PDF del acta antes de firmar</span>
                </a>
              )}
            </div>

            <label className="flex items-start gap-2 text-xs text-[#262626] cursor-pointer">
              <input
                type="checkbox"
                checked={aceptoFirma}
                onChange={(e) => {
                  setAceptoFirma(e.target.checked);
                  setErrorFirma(null);
                }}
                className="mt-0.5 h-4 w-4 accent-[#A3161A] cursor-pointer"
              />
              <span>
                Declaro haber leído y revisado el PDF del acta de compromiso y
                confirmo mi firma digital en la plataforma (quedará registrada
                con mi usuario y fecha).
              </span>
            </label>

            {errorFirma && <EstadoMensaje mensaje={errorFirma} ok={false} />}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActaPorFirmar(null)}
                className="rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-semibold text-[#595959] hover:text-[#262626] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pendiente || !aceptoFirma}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-4 py-2 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{pendiente ? 'Firmando...' : 'Confirmar firma'}</span>
              </button>
            </div>
          </form>
        )}
      </dialog>

      <EstadoMensaje mensaje={aviso} variante="banner" />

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
          <p className="text-xs font-bold text-[#595959]">
            Actas de compromiso
          </p>
          <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#262626]">
            {actas.length}
          </p>
          <p className="mt-1 text-[11px] font-semibold text-[#595959]">
            {actas.length > 0
              ? 'Ver y firmar actas del periodo →'
              : 'Sin actas publicadas'}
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
            <p className="text-xs text-[#595959]">
              No tienes llamados en este periodo.
            </p>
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

          {mostrarForm && (
            <FormExcusa
              r2Listo={r2Listo}
              eventos={eventos}
              jornadasStaff={jornadasStaff}
            />
          )}

          <div className="rounded-xl bg-white p-5 border border-[#CCCCCC]/70 shadow-sm space-y-3">
            {excusas.length === 0 ? (
              <p className="text-xs text-[#595959]">
                Aún no has radicado excusas en este periodo.
              </p>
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
                    rel="noopener noreferrer"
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
            <p className="text-xs text-[#595959]">
              No tienes actas publicadas en este periodo.
            </p>
          ) : (
            <div className="space-y-3">
              {actas.map((a) => (
                <article
                  key={a.id}
                  className="rounded-xl border border-[#CCCCCC]/70 p-4 text-xs space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-0.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-extrabold text-[#262626]">
                          Acta de compromiso · Aparición #
                          {a.numeroAparicion ?? a.numeroCiclo}
                        </span>
                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${
                            a.estado === 'FIRMADA'
                              ? 'border-emerald-200 bg-emerald-50 text-[#078930]'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {a.estado === 'FIRMADA'
                            ? 'Firmada'
                            : 'Pendiente de firma'}
                        </span>
                      </div>
                      <p className="text-[#595959]">
                        Fecha: <strong>{a.fechaIso}</strong>
                        {a.firmadaEnIso
                          ? ` · Firmada el ${a.firmadaEnIso}`
                          : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {a.tienePdf ? (
                        <>
                          <a
                            href={`/api/disciplina/actas/${a.id}/pdf?modo=ver`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                            <span>Visualizar PDF</span>
                          </a>
                          <a
                            href={`/api/disciplina/actas/${a.id}/pdf`}
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                          >
                            <Download className="h-3.5 w-3.5" />
                            <span>Descargar PDF</span>
                          </a>
                        </>
                      ) : (
                        <span className="text-[11px] italic text-[#595959]">
                          Sin archivo PDF adjunto
                        </span>
                      )}
                      {a.puedeFirmar && (
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => abrirModalFirma(a)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-3 py-1.5 font-bold text-white hover:opacity-90 cursor-pointer"
                        >
                          <FileSignature className="h-3.5 w-3.5" />
                          <span>Firmar acta</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {a.llamados.length > 0 && (
                    <div className="rounded-lg bg-[#F7F7F7] border border-[#CCCCCC]/50 p-3 space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-[#595959]">
                        Llamados incluidos ({a.llamados.length})
                      </p>
                      <ul className="space-y-1">
                        {a.llamados.map((l) => (
                          <li
                            key={l.id}
                            className="flex flex-wrap items-baseline gap-1.5 text-[#262626]"
                          >
                            <span className="font-mono text-[11px] text-[#595959]">
                              {l.fechaIso}
                            </span>
                            <span className="rounded bg-white border border-[#CCCCCC]/60 px-1.5 py-0.5 text-[10px] font-semibold text-[#595959]">
                              {l.tipoEvento}
                            </span>
                            <span>{l.motivo}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {a.observaciones && (
                    <p className="text-[#595959]">
                      Observaciones: {a.observaciones}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

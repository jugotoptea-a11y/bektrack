'use client';
import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { Check, ExternalLink, ShieldAlert, Undo2, X } from 'lucide-react';
import {
  emitirLlamadoManual,
  levantarLlamado,
  marcarActaFirmada,
  revisarExcusa,
} from '@/modules/disciplina/actions';
import { SelectorBecario } from '@/components/ui/SelectorBecario';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';

export type ExcusaAdminItem = {
  id: string;
  becarioNombre: string;
  becarioDocumento: string;
  eventoNombre: string | null;
  motivo: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  observacionAdmin: string | null;
  soporteNombre: string;
  creadoEnTexto: string;
};

export type LlamadoAdminItem = {
  id: string;
  becarioNombre: string;
  becarioDocumento: string;
  eventoNombre: string | null;
  motivo: string;
  estado: 'VIGENTE' | 'ANULADO';
  motivoAnulacion: string | null;
  creadoEnTexto: string;
};

export type ActaAdminItem = {
  id: string;
  becarioNombre: string;
  becarioDocumento: string;
  numeroCiclo: number;
  estado: 'PENDIENTE' | 'FIRMADA' | 'ANULADA';
  observaciones: string | null;
  motivoAnulacion: string | null;
  creadoEnTexto: string;
};

export function PanelDisciplinaAdmin({
  excusas,
  llamados,
  actas,
  becarios,
}: {
  excusas: ExcusaAdminItem[];
  llamados: LlamadoAdminItem[];
  actas: ActaAdminItem[];
  becarios: { id: string; nombre: string; documento: string; programa: string }[];
}) {
  const [pendiente, iniciarTransicion] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [becarioSel, setBecarioSel] = useState('');
  const [msgLlamado, accionLlamado, cargandoLlamado] = useActionState(
    emitirLlamadoManual,
    undefined,
  );
  const [accionDialogo, setAccionDialogo] = useState<
    | { tipo: 'REVISAR'; id: string; decision: 'APROBADA' | 'RECHAZADA' }
    | { tipo: 'LEVANTAR'; id: string }
    | { tipo: 'FIRMAR'; id: string }
    | null
  >(null);
  const [textoDialogo, setTextoDialogo] = useState('');
  const [errorDialogo, setErrorDialogo] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (accionDialogo) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [accionDialogo]);

  const opcionesBecario = becarios.map((b) => ({
    id: b.id,
    valor: b.id,
    nombre: b.nombre,
    documento: b.documento,
    programa: b.programa,
  }));

  function abrirDialogo(
    accion:
      | { tipo: 'REVISAR'; id: string; decision: 'APROBADA' | 'RECHAZADA' }
      | { tipo: 'LEVANTAR'; id: string }
      | { tipo: 'FIRMAR'; id: string },
  ) {
    setTextoDialogo('');
    setErrorDialogo(null);
    setAccionDialogo(accion);
  }

  function onRevisar(id: string, decision: 'APROBADA' | 'RECHAZADA') {
    abrirDialogo({ tipo: 'REVISAR', id, decision });
  }

  function onLevantar(id: string) {
    abrirDialogo({ tipo: 'LEVANTAR', id });
  }

  function onFirmarActa(id: string) {
    abrirDialogo({ tipo: 'FIRMAR', id });
  }

  function confirmarDialogo(e: React.FormEvent) {
    e.preventDefault();
    if (!accionDialogo) return;
    const texto = textoDialogo.trim();
    if (accionDialogo.tipo === 'LEVANTAR' && texto.length < 3) {
      setErrorDialogo('Escribe el motivo para levantar el llamado (mínimo 3 caracteres).');
      return;
    }

    const actual = accionDialogo;
    setAccionDialogo(null);
    setAviso(null);
    iniciarTransicion(async () => {
      try {
        if (actual.tipo === 'REVISAR') {
          const res = await revisarExcusa(actual.id, actual.decision, texto);
          setAviso({ ok: res.ok, mensaje: res.mensaje });
        } else if (actual.tipo === 'LEVANTAR') {
          const res = await levantarLlamado(actual.id, texto);
          setAviso({ ok: res.ok, mensaje: res.mensaje });
        } else {
          const res = await marcarActaFirmada(actual.id, texto);
          setAviso({ ok: res.ok, mensaje: res.mensaje });
        }
      } catch {
        setAviso({ ok: false, mensaje: 'No se pudo completar la operación.' });
      }
    });
  }

  const tituloDialogo =
    accionDialogo?.tipo === 'REVISAR'
      ? accionDialogo.decision === 'APROBADA'
        ? 'Aprobar excusa'
        : 'Rechazar excusa'
      : accionDialogo?.tipo === 'LEVANTAR'
        ? 'Levantar llamado de atención'
        : 'Marcar acta como firmada';

  const etiquetaDialogo =
    accionDialogo?.tipo === 'REVISAR'
      ? accionDialogo.decision === 'APROBADA'
        ? 'Observación (opcional)'
        : 'Motivo del rechazo (opcional)'
      : accionDialogo?.tipo === 'LEVANTAR'
        ? 'Motivo para anular el llamado (obligatorio)'
        : 'Observaciones del acta firmada (opcional)';

  return (
    <div className="space-y-6">
      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setAccionDialogo(null);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setAccionDialogo(null);
        }}
        aria-labelledby="disciplina-dialog-titulo"
        className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
      >
        {accionDialogo && (
          <form onSubmit={confirmarDialogo} className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
              <h3 id="disciplina-dialog-titulo" className="text-base font-bold text-[#262626]">
                {tituloDialogo}
              </h3>
              <button
                type="button"
                onClick={() => setAccionDialogo(null)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="disciplina-dialog-texto" className="block text-xs font-semibold text-[#595959]">
                {etiquetaDialogo}
              </label>
              <textarea
                id="disciplina-dialog-texto"
                rows={3}
                value={textoDialogo}
                onChange={(e) => {
                  setTextoDialogo(e.target.value);
                  setErrorDialogo(null);
                }}
                required={accionDialogo.tipo === 'LEVANTAR'}
                placeholder="Escribe aquí..."
                className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
              />
              {errorDialogo && (
                <EstadoMensaje mensaje={errorDialogo} ok={false} />
              )}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAccionDialogo(null)}
                className="rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-semibold text-[#595959] hover:text-[#262626] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pendiente}
                className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        )}
      </dialog>

      <EstadoMensaje mensaje={aviso} variante="banner" />

      {/* Emitir llamado manual */}
      <form
        action={accionLlamado}
        className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-3"
      >
        <div className="md:col-span-3 flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-[#A3161A]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#262626]">
            Emitir llamado de atención manual
          </h2>
        </div>
        <SelectorBecario
          name="becarioId"
          required
          value={becarioSel}
          onChange={setBecarioSel}
          opciones={opcionesBecario}
          ariaLabel="Seleccionar becario"
          placeholder="Buscar becario..."
        />
        <input
          name="motivo"
          aria-label="Motivo del llamado de atención"
          required
          minLength={5}
          placeholder="Motivo del llamado de atención..."
          className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
        />
        <button
          disabled={cargandoLlamado || !becarioSel}
          className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
        >
          {cargandoLlamado ? 'Emitiendo...' : 'Emitir llamado'}
        </button>
        <EstadoMensaje mensaje={msgLlamado} className="md:col-span-3" />
      </form>

      {/* Bandeja de Excusas */}
      <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <h2 className="text-base font-extrabold text-[#262626]">
          Excusas radicadas ({excusas.length})
        </h2>
        {excusas.length === 0 ? (
          <p className="text-xs text-[#595959]">No hay excusas en este periodo.</p>
        ) : (
          <div className="space-y-2.5">
            {excusas.map((ex) => (
              <article
                key={ex.id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#CCCCCC]/60 bg-[#F7F7F7]/60 p-4"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[#262626]">
                      {ex.becarioNombre}
                    </span>
                    <span className="text-xs text-[#595959]">
                      ({ex.becarioDocumento})
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        ex.estado === 'APROBADA'
                          ? 'bg-[#078930]/15 text-[#078930]'
                          : ex.estado === 'RECHAZADA'
                            ? 'bg-[#A3161A]/15 text-[#A3161A]'
                            : 'bg-[#FCD116]/30 text-[#262626]'
                      }`}
                    >
                      {ex.estado}
                    </span>
                  </div>
                  {ex.eventoNombre && (
                    <p className="text-xs font-semibold text-[#A3161A]">
                      Reunión: {ex.eventoNombre}
                    </p>
                  )}
                  <p className="text-xs text-[#262626]">{ex.motivo}</p>
                  <p className="text-[11px] text-[#595959]">
                    Radicada: {ex.creadoEnTexto}
                    {ex.observacionAdmin ? ` · Obs OP-A: ${ex.observacionAdmin}` : ''}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <a
                    href={`/api/excusas/${ex.id}/soporte`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-3 py-1.5 text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Ver soporte</span>
                  </a>
                  {ex.estado === 'PENDIENTE' && (
                    <>
                      <button
                        type="button"
                        disabled={pendiente}
                        onClick={() => onRevisar(ex.id, 'APROBADA')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#078930] px-3 py-1.5 text-white hover:opacity-90 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>Aprobar</span>
                      </button>
                      <button
                        type="button"
                        disabled={pendiente}
                        onClick={() => onRevisar(ex.id, 'RECHAZADA')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#A3161A] px-3 py-1.5 text-white hover:bg-[#7A1013] cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>Rechazar</span>
                      </button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Actas de Compromiso */}
      <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <h2 className="text-base font-extrabold text-[#262626]">
          Actas de Compromiso (3 llamados = 1 acta) ({actas.length})
        </h2>
        {actas.length === 0 ? (
          <p className="text-xs text-[#595959]">
            Ningún becario ha alcanzado 3 llamados vigentes en este periodo.
          </p>
        ) : (
          <div className="space-y-2">
            {actas.map((a) => (
              <div
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CCCCCC]/60 p-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-extrabold text-[#262626]">
                    {a.becarioNombre} ({a.becarioDocumento}) · Ciclo #{a.numeroCiclo}
                  </p>
                  <p className="text-[#595959]">
                    Estado: <strong>{a.estado}</strong> · Generada: {a.creadoEnTexto}
                  </p>
                  {a.motivoAnulacion && (
                    <p className="text-[#078930] italic">
                      Anulación: {a.motivoAnulacion}
                    </p>
                  )}
                  {a.observaciones && (
                    <p className="text-[#595959]">{a.observaciones}</p>
                  )}
                </div>
                {a.estado === 'PENDIENTE' && (
                  <button
                    type="button"
                    disabled={pendiente}
                    onClick={() => onFirmarActa(a.id)}
                    className="rounded-lg bg-[#078930] px-3 py-1.5 font-bold text-white hover:opacity-90 cursor-pointer"
                  >
                    Marcar firmada
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Llamados de Atención */}
      <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <h2 className="text-base font-extrabold text-[#262626]">
          Llamados de atención del periodo ({llamados.length})
        </h2>
        {llamados.length === 0 ? (
          <p className="text-xs text-[#595959]">No hay llamados en este periodo.</p>
        ) : (
          <div className="space-y-2">
            {llamados.map((l) => (
              <div
                key={l.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#CCCCCC]/60 p-3.5 text-xs"
              >
                <div className="space-y-0.5">
                  <p className="font-bold text-[#262626]">
                    {l.becarioNombre} ({l.becarioDocumento}){' '}
                    <span
                      className={`ml-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        l.estado === 'VIGENTE'
                          ? 'bg-[#A3161A]/15 text-[#A3161A]'
                          : 'bg-[#EAEAEA] text-[#595959]'
                      }`}
                    >
                      {l.estado}
                    </span>
                  </p>
                  <p className="text-[#595959]">{l.motivo}</p>
                  {l.motivoAnulacion && (
                    <p className="text-[#078930] italic">
                      Levantado: {l.motivoAnulacion}
                    </p>
                  )}
                </div>
                {l.estado === 'VIGENTE' && (
                  <button
                    type="button"
                    disabled={pendiente}
                    onClick={() => onLevantar(l.id)}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-3 py-1.5 font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                    <span>Levantar llamado</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

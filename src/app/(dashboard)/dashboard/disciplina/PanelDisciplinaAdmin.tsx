'use client';
import { useActionState, useState, useTransition } from 'react';
import { Check, ExternalLink, ShieldAlert, Undo2, X } from 'lucide-react';
import {
  emitirLlamadoManual,
  levantarLlamado,
  marcarActaFirmada,
  revisarExcusa,
} from '@/modules/disciplina/actions';
import { SelectorBecario } from '@/components/ui/SelectorBecario';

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
  const [aviso, setAviso] = useState<string | null>(null);
  const [becarioSel, setBecarioSel] = useState('');
  const [msgLlamado, accionLlamado, cargandoLlamado] = useActionState(
    emitirLlamadoManual,
    undefined,
  );

  const opcionesBecario = becarios.map((b) => ({
    id: b.id,
    valor: b.id,
    nombre: b.nombre,
    documento: b.documento,
    programa: b.programa,
  }));

  function onRevisar(id: string, decision: 'APROBADA' | 'RECHAZADA') {
    const obs =
      window.prompt(
        decision === 'APROBADA'
          ? 'Observación opcional al aprobar la excusa:'
          : 'Motivo del rechazo (opcional):',
      ) ?? '';
    setAviso(null);
    iniciarTransicion(async () => {
      const res = await revisarExcusa(id, decision, obs);
      setAviso(res.mensaje);
    });
  }

  function onLevantar(id: string) {
    const motivo = window.prompt('Motivo para levantar/anular este llamado:');
    if (!motivo || motivo.trim().length < 3) return;
    setAviso(null);
    iniciarTransicion(async () => {
      const res = await levantarLlamado(id, motivo);
      setAviso(res.mensaje);
    });
  }

  function onFirmarActa(id: string) {
    const obs = window.prompt('Observaciones del acta firmada (opcional):') ?? '';
    iniciarTransicion(async () => {
      await marcarActaFirmada(id, obs);
      setAviso('Acta marcada como FIRMADA.');
    });
  }

  return (
    <div className="space-y-6">
      {aviso && (
        <div className="rounded-xl border border-[#078930]/40 bg-[#078930]/10 px-4 py-3 text-xs font-bold text-[#078930]">
          {aviso}
        </div>
      )}

      {/* Emitir llamado manual */}
      <form
        action={accionLlamado}
        className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-3"
      >
        <div className="md:col-span-3 flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-[#A3161A]" />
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
          required
          minLength={5}
          placeholder="Motivo del llamado de atención..."
          className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
        />
        <button
          disabled={cargandoLlamado || !becarioSel}
          className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
        >
          {cargandoLlamado ? 'Emitiendo...' : 'Emitir llamado'}
        </button>
        {msgLlamado && (
          <p className="md:col-span-3 text-xs font-bold text-[#078930]">{msgLlamado}</p>
        )}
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

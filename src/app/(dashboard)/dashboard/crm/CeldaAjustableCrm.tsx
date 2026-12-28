'use client';

import { useEffect, useRef, useState, useTransition } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  actualizarHorasRequeridas,
  actualizarServicioPeriodo,
} from '@/modules/crm/actions';

export function SelectorHorasMeta({
  becarioId,
  horasLlevadas,
  horasRequeridas,
  onActualizado,
}: {
  becarioId: string;
  horasLlevadas: number;
  horasRequeridas: number;
  onActualizado?: () => void;
}) {
  const [meta, setMeta] = useState(String(horasRequeridas));
  const [guardado, setGuardado] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendiente, startTransition] = useTransition();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setMeta(String(horasRequeridas));
    setErrorMsg(null);
  }, [horasRequeridas]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const metaNum = Number(meta);
  const cambioPendiente =
    !Number.isNaN(metaNum) &&
    metaNum >= 1 &&
    metaNum <= 1000 &&
    metaNum !== horasRequeridas;

  function guardar() {
    if (!cambioPendiente) return;
    setErrorMsg(null);
    startTransition(async () => {
      const res = await actualizarHorasRequeridas(becarioId, metaNum);
      if (res.ok) {
        setGuardado(true);
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setGuardado(false), 1800);
        onActualizado?.();
      } else {
        setMeta(String(horasRequeridas));
        setErrorMsg('No se pudo guardar');
      }
    });
  }

  return (
    <div className="space-y-0.5">
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        <span className="font-bold tabular-nums text-[#262626]">{horasLlevadas}</span>
        <span className="text-[#595959]">/</span>
        <input
          type="number"
          min={1}
          max={1000}
          aria-label="Meta de horas de servicio social"
          value={meta}
          onChange={(e) => {
            setMeta(e.target.value);
            setGuardado(false);
            setErrorMsg(null);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              guardar();
            }
          }}
          className="w-16 rounded border border-[#CCCCCC] bg-white px-2 py-1 text-center text-xs font-bold tabular-nums text-[#262626] focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
        />
        <span className="text-xs text-[#595959]">h</span>
        {cambioPendiente && (
          <button
            type="button"
            onClick={guardar}
            disabled={pendiente}
            title="Guardar meta de horas"
            className="rounded bg-[#A3161A] px-2 py-1 text-[11px] font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
          >
            {pendiente ? '...' : 'OK'}
          </button>
        )}
        {guardado && (
          <Check className="h-3.5 w-3.5 text-[#078930]" aria-label="Guardado" />
        )}
      </div>
      {errorMsg && (
        <p role="alert" className="text-[11px] font-semibold text-[#A3161A]">
          {errorMsg}
        </p>
      )}
    </div>
  );
}

const OPCIONES_PERIODO = ['En curso', 'Cumplido', 'Pendiente', 'Exonerado'] as const;

const CLASE_PERIODO: Record<string, string> = {
  Cumplido: 'border-[#078930]/40 bg-[#078930]/10 text-[#078930]',
  'En curso': 'border-[#C9A227]/50 bg-[#FCD116]/20 text-[#262626]',
  Pendiente: 'border-[#A3161A]/40 bg-[#A3161A]/10 text-[#A3161A]',
  Exonerado: 'border-[#CCCCCC] bg-[#F7F7F7] text-[#595959]',
};

export function SelectorPeriodoLectivo({
  becarioId,
  estadoInicial,
  desvinculado = false,
  onActualizado,
}: {
  becarioId: string;
  estadoInicial: string;
  desvinculado?: boolean;
  onActualizado?: () => void;
}) {
  const [estado, setEstado] = useState(estadoInicial);
  const [abierto, setAbierto] = useState(false);
  const [coords, setCoords] = useState({ top: 0, left: 0 });
  const [pendiente, startTransition] = useTransition();
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setEstado(estadoInicial);
  }, [estadoInicial]);

  function posicionarMenu() {
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) return;
    const ancho = 152;
    let left = rect.left;
    if (left + ancho > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - ancho - 12);
    }
    setCoords({
      top: Math.min(rect.bottom + 6, window.innerHeight - 210),
      left,
    });
  }

  useEffect(() => {
    if (desvinculado || !abierto) return;
    function alClickFuera(e: MouseEvent) {
      const t = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(t) &&
        btnRef.current &&
        !btnRef.current.contains(t)
      ) {
        setAbierto(false);
      }
    }
    function alTecla(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        setAbierto(false);
      }
    }
    function alScroll(e: Event) {
      if (
        e.target instanceof Element &&
        e.target.closest('dialog[open]')
      ) {
        posicionarMenu();
        return;
      }
      setAbierto(false);
    }
    document.addEventListener('mousedown', alClickFuera);
    document.addEventListener('keydown', alTecla, true);
    window.addEventListener('scroll', alScroll, true);
    return () => {
      document.removeEventListener('mousedown', alClickFuera);
      document.removeEventListener('keydown', alTecla, true);
      window.removeEventListener('scroll', alScroll, true);
    };
  }, [abierto, desvinculado]);

  if (desvinculado) {
    return (
      <span
        title="Reactiva la cuenta en Gestionar para cambiar el estado"
        className="inline-flex items-center rounded-md border border-neutral-300 bg-neutral-200 px-2.5 py-1 text-xs font-semibold text-neutral-700 whitespace-nowrap"
      >
        Desvinculado
      </span>
    );
  }

  function abrir() {
    if (abierto) {
      setAbierto(false);
      return;
    }
    posicionarMenu();
    setAbierto(true);
  }

  function alCambiar(nuevo: string) {
    const anterior = estado;
    setEstado(nuevo);
    setAbierto(false);
    startTransition(async () => {
      const res = await actualizarServicioPeriodo(becarioId, nuevo);
      if (res && !res.ok) {
        setEstado(anterior);
      } else {
        onActualizado?.();
      }
    });
  }

  return (
    <div className="inline-block">
      <button
        ref={btnRef}
        type="button"
        disabled={pendiente}
        aria-label="Servicio Social del Periodo Lectivo"
        aria-expanded={abierto}
        onClick={abrir}
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60 ${
          CLASE_PERIODO[estado] ?? CLASE_PERIODO['En curso']
        }`}
      >
        <span>{estado}</span>
        <ChevronDown className="h-3.5 w-3.5 opacity-80" />
      </button>

      {abierto && (
        <div
          ref={menuRef}
          style={{ top: coords.top, left: coords.left }}
          className="fixed z-[70] w-[152px] overflow-hidden rounded-xl border border-[#CCCCCC] bg-white p-1 shadow-xl space-y-0.5"
        >
          {OPCIONES_PERIODO.map((op) => {
            const activo = op === estado;
            return (
              <button
                key={op}
                type="button"
                onClick={() => alCambiar(op)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-left text-xs font-semibold transition-colors cursor-pointer ${
                  activo
                    ? 'bg-[#A3161A]/10 text-[#A3161A]'
                    : 'text-[#262626] hover:bg-[#F7F7F7]'
                }`}
              >
                <span>{op}</span>
                {activo && <Check className="h-3.5 w-3.5 text-[#A3161A]" />}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

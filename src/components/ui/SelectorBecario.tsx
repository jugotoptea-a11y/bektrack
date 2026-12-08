'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search, X } from 'lucide-react';

export type OpcionBecario = {
  id: string;
  valor?: string; // valor a emitir (por defecto id; p.ej. documento en RegistroHoras)
  nombre: string;
  documento: string;
  programa?: string;
};

type Props = {
  opciones: OpcionBecario[];
  value?: string;
  onChange?: (valor: string) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  placeholder?: string;
  emptyText?: string;
  ariaLabel?: string;
};

export function SelectorBecario({
  opciones,
  value,
  onChange,
  name,
  required = false,
  disabled = false,
  placeholder = 'Seleccionar becario...',
  emptyText = 'No se encontraron becarios.',
  ariaLabel,
}: Props) {
  const [interno, setInterno] = useState(value ?? '');
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const contenedorRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const valorActual = value !== undefined ? value : interno;

  const seleccionada = useMemo(
    () => opciones.find((o) => (o.valor ?? o.id) === valorActual) ?? null,
    [opciones, valorActual],
  );

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return opciones;
    return opciones.filter(
      (o) =>
        o.nombre.toLowerCase().includes(q) ||
        o.documento.toLowerCase().includes(q) ||
        (o.programa ?? '').toLowerCase().includes(q),
    );
  }, [opciones, busqueda]);

  useEffect(() => {
    function alClickFuera(e: MouseEvent) {
      if (
        contenedorRef.current &&
        !contenedorRef.current.contains(e.target as Node)
      ) {
        setAbierto(false);
      }
    }
    function alTecla(e: KeyboardEvent) {
      if (e.key === 'Escape') setAbierto(false);
    }
    if (abierto) {
      document.addEventListener('mousedown', alClickFuera);
      document.addEventListener('keydown', alTecla);
      setTimeout(() => inputRef.current?.focus(), 0);
    }
    return () => {
      document.removeEventListener('mousedown', alClickFuera);
      document.removeEventListener('keydown', alTecla);
    };
  }, [abierto]);

  function seleccionar(nuevoValor: string) {
    if (value === undefined) setInterno(nuevoValor);
    onChange?.(nuevoValor);
    setAbierto(false);
    setBusqueda('');
  }

  return (
    <div ref={contenedorRef} className="relative flex-1 min-w-[220px]">
      {name && (
        <input
          type="text"
          name={name}
          value={valorActual}
          required={required}
          readOnly
          tabIndex={-1}
          aria-hidden="true"
          className="sr-only"
        />
      )}

      <button
        type="button"
        disabled={disabled}
        aria-label={ariaLabel}
        aria-expanded={abierto}
        onClick={() => !disabled && setAbierto((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
          disabled
            ? 'border-[#CCCCCC] bg-[#F7F7F7] text-[#595959] cursor-not-allowed'
            : abierto
              ? 'border-[#A3161A] bg-white ring-1 ring-[#A3161A]/30 cursor-pointer'
              : 'border-[#CCCCCC] bg-white hover:border-[#A3161A]/60 cursor-pointer'
        }`}
      >
        <span className="truncate">
          {seleccionada ? (
            <span className="font-semibold text-[#262626]">
              {seleccionada.nombre}{' '}
              <span className="font-mono font-normal text-[#595959]">
                · {seleccionada.documento}
              </span>
            </span>
          ) : (
            <span className="text-[#595959]">{placeholder}</span>
          )}
        </span>

        <span className="flex shrink-0 items-center gap-1">
          {seleccionada && !disabled && (
            <span
              role="button"
              tabIndex={0}
              title="Limpiar selección"
              onClick={(e) => {
                e.stopPropagation();
                seleccionar('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation();
                  seleccionar('');
                }
              }}
              className="rounded p-0.5 text-[#595959] hover:bg-[#F7F7F7] hover:text-[#A3161A]"
            >
              <X className="h-3.5 w-3.5" />
            </span>
          )}
          <ChevronDown
            className={`h-4 w-4 text-[#595959] transition-transform ${
              abierto ? 'rotate-180 text-[#A3161A]' : ''
            }`}
          />
        </span>
      </button>

      {abierto && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-[#CCCCCC] bg-white shadow-xl">
          <div className="border-b border-[#CCCCCC]/70 bg-[#F7F7F7] p-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#595959]" />
              <input
                ref={inputRef}
                type="text"
                value={busqueda}
                onChange={(e) => setBusqueda(e.target.value)}
                placeholder="Buscar por nombre, documento o programa..."
                className="w-full rounded-lg border border-[#CCCCCC] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#A3161A] focus:outline-none"
              />
            </div>
          </div>

          <ul className="max-h-60 overflow-y-auto divide-y divide-[#CCCCCC]/40">
            {filtradas.length === 0 ? (
              <li className="p-3 text-center text-xs text-[#595959]">
                {emptyText}
              </li>
            ) : (
              filtradas.map((o) => {
                const v = o.valor ?? o.id;
                const activo = v === valorActual;
                return (
                  <li key={o.id}>
                    <button
                      type="button"
                      onClick={() => seleccionar(v)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        activo
                          ? 'bg-[#A3161A]/10 text-[#A3161A]'
                          : 'hover:bg-[#F7F7F7] text-[#262626]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate font-bold">{o.nombre}</p>
                        <p className="truncate text-[11px] text-[#595959]">
                          Doc: <span className="font-mono">{o.documento}</span>
                          {o.programa ? ` · ${o.programa}` : ''}
                        </p>
                      </div>
                      {activo && <Check className="h-4 w-4 shrink-0 text-[#A3161A]" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>

          <div className="border-t border-[#CCCCCC]/60 bg-[#F7F7F7] px-3 py-1.5 text-[11px] text-[#595959]">
            {filtradas.length} de {opciones.length} becario(s)
          </div>
        </div>
      )}
    </div>
  );
}

'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';

export type OpcionSimple = {
  value: string;
  label: string;
  sublabel?: string;
};

type Props = {
  opciones: OpcionSimple[];
  value?: string;
  defaultValue?: string;
  onChange?: (valor: string) => void;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  searchable?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
};

export function SelectorSimple({
  opciones,
  value,
  defaultValue,
  onChange,
  name,
  required = false,
  disabled = false,
  searchable = false,
  placeholder = 'Seleccionar...',
  ariaLabel,
  className = '',
}: Props) {
  const [interno, setInterno] = useState(value ?? defaultValue ?? '');
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const valorActual = value !== undefined ? value : interno;

  const seleccionada = useMemo(
    () => opciones.find((o) => o.value === valorActual) ?? null,
    [opciones, valorActual],
  );

  const filtradas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return opciones;
    return opciones.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sublabel ?? '').toLowerCase().includes(q),
    );
  }, [opciones, busqueda]);

  useEffect(() => {
    function alClickFuera(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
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
    if (abierto) {
      document.addEventListener('mousedown', alClickFuera);
      document.addEventListener('keydown', alTecla, true);
      if (searchable) setTimeout(() => inputRef.current?.focus(), 0);
    }
    return () => {
      document.removeEventListener('mousedown', alClickFuera);
      document.removeEventListener('keydown', alTecla, true);
    };
  }, [abierto, searchable]);

  function elegir(v: string) {
    if (value === undefined) setInterno(v);
    onChange?.(v);
    setAbierto(false);
    setBusqueda('');
  }

  return (
    <div ref={ref} className={`relative ${className}`}>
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
        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
          disabled
            ? 'border-[#CCCCCC] bg-[#F7F7F7] text-[#595959] cursor-not-allowed'
            : abierto
              ? 'border-[#A3161A] bg-white ring-1 ring-[#A3161A]/30 cursor-pointer'
              : 'border-[#CCCCCC] bg-white hover:border-[#A3161A]/60 cursor-pointer'
        }`}
      >
        <span className="truncate">
          {seleccionada ? (
            <span className="font-medium text-[#262626]">{seleccionada.label}</span>
          ) : (
            <span className="text-[#595959]">{placeholder}</span>
          )}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#595959] transition-transform ${
            abierto ? 'rotate-180 text-[#A3161A]' : ''
          }`}
        />
      </button>

      {abierto && (
        <div className="absolute left-0 right-0 z-50 mt-1.5 overflow-hidden rounded-xl border border-[#CCCCCC] bg-white shadow-xl">
          {searchable && (
            <div className="border-b border-[#CCCCCC]/70 bg-[#F7F7F7] p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#595959]" />
                <input
                  ref={inputRef}
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar..."
                  className="w-full rounded-lg border border-[#CCCCCC] bg-white py-1.5 pl-8 pr-3 text-xs focus:border-[#A3161A] focus:outline-none"
                />
              </div>
            </div>
          )}

          <ul className="max-h-56 overflow-y-auto divide-y divide-[#CCCCCC]/35">
            {filtradas.length === 0 ? (
              <li className="p-3 text-center text-xs text-[#595959]">
                Sin resultados
              </li>
            ) : (
              filtradas.map((o) => {
                const activo = o.value === valorActual;
                return (
                  <li key={o.value}>
                    <button
                      type="button"
                      onClick={() => elegir(o.value)}
                      className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs transition-colors cursor-pointer ${
                        activo
                          ? 'bg-[#A3161A]/10 font-bold text-[#A3161A]'
                          : 'hover:bg-[#F7F7F7] text-[#262626]'
                      }`}
                    >
                      <span className="truncate">{o.label}</span>
                      {activo && <Check className="h-3.5 w-3.5 shrink-0 text-[#A3161A]" />}
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

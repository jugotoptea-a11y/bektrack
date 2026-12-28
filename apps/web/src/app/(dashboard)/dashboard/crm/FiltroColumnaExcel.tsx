'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  Check,
  Filter,
  Search,
  X,
} from 'lucide-react';

export type OpcionFiltroColumna = {
  value: string;
  label: string;
  count: number;
};

type Props = {
  titulo: string;
  numerico?: boolean;
  ordenActivo: 'asc' | 'desc' | null;
  onOrdenar: (dir: 'asc' | 'desc') => void;
  prioridadOrden?: number | null;
  onQuitarOrden?: () => void;
  opciones?: OpcionFiltroColumna[];
  seleccionados?: string[]; // vacío = todos seleccionados (sin filtro)
  onAplicarFiltro?: (valores: string[]) => void;
  alinearDerecha?: boolean;
};

export function FiltroColumnaExcel({
  titulo,
  numerico = false,
  ordenActivo,
  onOrdenar,
  prioridadOrden = null,
  onQuitarOrden,
  opciones,
  seleccionados = [],
  onAplicarFiltro,
  alinearDerecha = false,
}: Props) {
  const [abierto, setAbierto] = useState(false);
  const [busqueda, setBusqueda] = useState('');
  const [borrador, setBorrador] = useState<string[]>([]);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: 0,
    left: 0,
  });

  const btnRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const tieneFiltro = seleccionados.length > 0;
  const esActivo = tieneFiltro || ordenActivo !== null;

  function abrirMenu() {
    if (abierto) {
      setAbierto(false);
      return;
    }
    const rect = btnRef.current?.getBoundingClientRect();
    if (rect) {
      const anchoMenu = 264;
      let left = alinearDerecha ? rect.right - anchoMenu : rect.left;
      if (left + anchoMenu > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - anchoMenu - 12);
      }
      if (left < 12) left = 12;
      const top = Math.min(rect.bottom + 6, window.innerHeight - 360);
      setCoords({ top: Math.max(12, top), left });
    }
    setBusqueda('');
    if (opciones) {
      setBorrador(
        seleccionados.length > 0 ? seleccionados : opciones.map((o) => o.value),
      );
    }
    setAbierto(true);
  }

  useEffect(() => {
    if (!abierto) return;
    setTimeout(() => inputRef.current?.focus(), 0);

    function alClickFuera(e: MouseEvent) {
      const target = e.target as Node;
      if (
        popoverRef.current &&
        !popoverRef.current.contains(target) &&
        btnRef.current &&
        !btnRef.current.contains(target)
      ) {
        setAbierto(false);
      }
    }
    function alTecla(e: KeyboardEvent) {
      if (e.key === 'Escape') setAbierto(false);
    }
    function alScroll(e: Event) {
      if (
        popoverRef.current &&
        e.target instanceof Node &&
        popoverRef.current.contains(e.target)
      ) {
        return;
      }
      setAbierto(false);
    }

    document.addEventListener('mousedown', alClickFuera);
    document.addEventListener('keydown', alTecla);
    window.addEventListener('scroll', alScroll, true);
    window.addEventListener('resize', alScroll);
    return () => {
      document.removeEventListener('mousedown', alClickFuera);
      document.removeEventListener('keydown', alTecla);
      window.removeEventListener('scroll', alScroll, true);
      window.removeEventListener('resize', alScroll);
    };
  }, [abierto]);

  const opcionesFiltradas = useMemo(() => {
    if (!opciones) return [];
    const q = busqueda.trim().toLowerCase();
    if (!q) return opciones;
    return opciones.filter((o) => o.label.toLowerCase().includes(q));
  }, [opciones, busqueda]);

  const todosMarcados = Boolean(
    opciones && opciones.length > 0 && borrador.length === opciones.length,
  );

  function alternarValor(v: string) {
    setBorrador((prev) =>
      prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v],
    );
  }

  function alternarTodos() {
    if (!opciones) return;
    if (todosMarcados) {
      setBorrador([]);
    } else {
      setBorrador(opciones.map((o) => o.value));
    }
  }

  function aplicar() {
    if (!opciones || !onAplicarFiltro) return;
    if (borrador.length === 0 || borrador.length === opciones.length) {
      onAplicarFiltro([]);
    } else {
      onAplicarFiltro(borrador);
    }
    setAbierto(false);
  }

  function limpiarColumna() {
    onAplicarFiltro?.([]);
    setAbierto(false);
  }

  return (
    <div className="inline-flex items-center">
      <button
        ref={btnRef}
        type="button"
        onClick={abrirMenu}
        aria-expanded={abierto}
        aria-haspopup="menu"
        className={`inline-flex items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs font-bold uppercase tracking-wide transition-colors cursor-pointer ${
          esActivo
            ? 'bg-[#A3161A]/10 text-[#A3161A]'
            : 'text-[#595959] hover:bg-black/5 hover:text-[#262626]'
        }`}
      >
        <span>{titulo}</span>
        {ordenActivo === 'asc' && <ArrowDownAZ className="h-3.5 w-3.5 shrink-0" />}
        {ordenActivo === 'desc' && <ArrowUpZA className="h-3.5 w-3.5 shrink-0" />}
        {ordenActivo !== null && prioridadOrden != null && (
          <span
            aria-label={`Orden ${prioridadOrden}, ${ordenActivo === 'asc' ? 'ascendente' : 'descendente'}`}
            className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#A3161A] px-1 text-[10px] font-extrabold leading-none text-white tabular-nums"
          >
            {prioridadOrden}
          </span>
        )}
        <span
          className={`inline-flex h-4 w-4 items-center justify-center rounded ${
            tieneFiltro
              ? 'bg-[#A3161A] text-white'
              : 'text-[#8C8C8C]'
          }`}
        >
          <Filter className="h-2.5 w-2.5" />
        </span>
      </button>

      {abierto && (
        <div
          ref={popoverRef}
          style={{ top: coords.top, left: coords.left }}
          className="fixed z-[70] w-[264px] overflow-hidden rounded-xl border border-[#CCCCCC] bg-white shadow-2xl normal-case font-normal text-[#262626]"
        >
          {/* Cabecera */}
          <div className="flex items-center justify-between border-b border-[#CCCCCC]/70 bg-[#F7F7F7] px-3 py-2">
            <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#595959] truncate">
              {titulo}
            </span>
            <button
              type="button"
              onClick={() => setAbierto(false)}
              aria-label={`Cerrar filtro de ${titulo}`}
              className="rounded p-0.5 text-[#595959] hover:text-[#262626] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Acciones de ordenamiento estilo Excel */}
          <div className="border-b border-[#CCCCCC]/60 p-1.5 space-y-1">
            <button
              type="button"
              onClick={() => {
                onOrdenar('asc');
                setAbierto(false);
              }}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                ordenActivo === 'asc'
                  ? 'bg-[#A3161A]/10 text-[#A3161A]'
                  : 'hover:bg-[#F7F7F7] text-[#262626]'
              }`}
            >
              <ArrowDownAZ className="h-4 w-4 shrink-0" />
              <span>{numerico ? 'Ordenar menor a mayor' : 'Ordenar A → Z'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onOrdenar('desc');
                setAbierto(false);
              }}
              className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                ordenActivo === 'desc'
                  ? 'bg-[#A3161A]/10 text-[#A3161A]'
                  : 'hover:bg-[#F7F7F7] text-[#262626]'
              }`}
            >
              <ArrowUpZA className="h-4 w-4 shrink-0" />
              <span>{numerico ? 'Ordenar mayor a menor' : 'Ordenar Z → A'}</span>
            </button>
            {ordenActivo !== null && onQuitarOrden && (
              <button
                type="button"
                onClick={() => {
                  onQuitarOrden();
                  setAbierto(false);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#595959] transition-colors hover:bg-[#F7F7F7] hover:text-[#A3161A] cursor-pointer"
              >
                <X className="h-3.5 w-3.5 shrink-0" />
                <span>Quitar orden de esta columna</span>
              </button>
            )}
          </div>

          {/* Multi-selección con checkboxes y buscador */}
          {opciones && onAplicarFiltro && (
            <>
              <div className="p-2 border-b border-[#CCCCCC]/60 space-y-2">
                {opciones.length > 5 && (
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-[#595959]" />
                    <input
                      ref={inputRef}
                      type="text"
                      value={busqueda}
                      onChange={(e) => setBusqueda(e.target.value)}
                      placeholder="Buscar en esta columna..."
                      className="w-full rounded-lg border border-[#CCCCCC] bg-[#F7F7F7] py-1.5 pl-8 pr-2.5 text-xs focus:border-[#A3161A] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                <label className="flex items-center gap-2 px-1 text-xs font-bold text-[#262626] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={todosMarcados}
                    onChange={alternarTodos}
                    className="h-3.5 w-3.5 accent-[#A3161A] rounded cursor-pointer"
                  />
                  <span>Seleccionar todo ({opciones.length})</span>
                </label>
              </div>

              <ul className="max-h-48 overflow-y-auto p-1.5 space-y-0.5">
                {opcionesFiltradas.length === 0 ? (
                  <li className="p-3 text-center text-xs text-[#595959]">
                    Sin coincidencias
                  </li>
                ) : (
                  opcionesFiltradas.map((o) => {
                    const marcado = borrador.includes(o.value);
                    return (
                      <li key={o.value}>
                        <label className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs hover:bg-[#F7F7F7] cursor-pointer select-none">
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={marcado}
                              onChange={() => alternarValor(o.value)}
                              className="h-3.5 w-3.5 shrink-0 accent-[#A3161A] rounded cursor-pointer"
                            />
                            <span className="truncate text-[#262626]">
                              {o.label}
                            </span>
                          </span>
                          <span className="shrink-0 rounded-full bg-[#F7F7F7] border border-[#CCCCCC]/60 px-1.5 py-0.5 text-[10px] font-bold text-[#595959]">
                            {o.count}
                          </span>
                        </label>
                      </li>
                    );
                  })
                )}
              </ul>

              <div className="flex items-center justify-between gap-2 border-t border-[#CCCCCC]/70 bg-[#F7F7F7] px-2.5 py-2">
                <button
                  type="button"
                  onClick={limpiarColumna}
                  className="text-[11px] font-bold text-[#595959] hover:text-[#A3161A] cursor-pointer"
                >
                  Limpiar
                </button>
                <button
                  type="button"
                  onClick={aplicar}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] cursor-pointer"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Aplicar</span>
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

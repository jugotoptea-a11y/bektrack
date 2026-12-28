'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Filter, RotateCcw, Search, X } from 'lucide-react';
import { BarraProgreso } from '@/components/ui/BarraProgreso';
import { FiltroColumnaExcel } from '@/app/(dashboard)/dashboard/crm/FiltroColumnaExcel';
import {
  actualizarOrdenMultiple,
  compararTextoONulo,
  contarOpciones,
  obtenerEstadoOrden,
  ordenarPorCriterios,
  quitarOrdenMultiple,
  type CriterioOrden,
  type DireccionOrden,
} from '@/lib/tabla-orden';

export type FilaConteoHoras = {
  id: string;
  documento: string;
  nombre: string;
  activo: boolean;
  promocion: string;
  programa: string;
  horasRegistro: number;
  requeridas: number;
  porcentaje: number;
  ratioReal: number;
};

type ColumnaOrden =
  | 'promocion'
  | 'documento'
  | 'nombre'
  | 'programa'
  | 'horasRegistro'
  | 'requeridas'
  | 'avance';

const ETIQUETA_COLUMNA: Record<ColumnaOrden, string> = {
  promocion: 'Promoción',
  documento: 'Documento',
  nombre: 'Becario',
  programa: 'Programa',
  horasRegistro: 'Horas registradas',
  requeridas: 'Meta',
  avance: 'Avance',
};

function categoriaAvance(f: FilaConteoHoras): string {
  if (f.horasRegistro <= 0) return 'Sin horas (0 h)';
  if (f.ratioReal >= 1) return 'Meta cumplida (≥100%)';
  return 'En progreso';
}

export function TablaConteoHoras({ filas }: { filas: FilaConteoHoras[] }) {
  const [busqueda, setBusqueda] = useState('');
  const [selPromociones, setSelPromociones] = useState<string[]>([]);
  const [selCuentas, setSelCuentas] = useState<string[]>([]);
  const [selProgramas, setSelProgramas] = useState<string[]>([]);
  const [selAvances, setSelAvances] = useState<string[]>([]);
  const [criteriosOrden, setCriteriosOrden] = useState<CriterioOrden<ColumnaOrden>[]>([]);

  const opcionesPromocion = useMemo(
    () => contarOpciones(filas.map((f) => f.promocion), true),
    [filas],
  );
  const opcionesCuenta = useMemo(
    () => contarOpciones(filas.map((f) => (f.activo ? 'Activo' : 'Inactivo'))),
    [filas],
  );
  const opcionesPrograma = useMemo(
    () => contarOpciones(filas.map((f) => f.programa || 'Sin programa registrado')),
    [filas],
  );
  const opcionesAvance = useMemo(
    () => contarOpciones(filas.map(categoriaAvance)),
    [filas],
  );

  const chipsFiltros = useMemo(() => {
    const chips: { clave: string; texto: string; limpiar: () => void }[] = [];
    if (selPromociones.length > 0) {
      chips.push({
        clave: 'promocion',
        texto: `Promoción: ${selPromociones.join(', ')}`,
        limpiar: () => setSelPromociones([]),
      });
    }
    if (selCuentas.length > 0) {
      chips.push({
        clave: 'cuenta',
        texto: `Cuenta: ${selCuentas.join(', ')}`,
        limpiar: () => setSelCuentas([]),
      });
    }
    if (selProgramas.length > 0) {
      chips.push({
        clave: 'programa',
        texto:
          selProgramas.length <= 2
            ? `Programa: ${selProgramas.join(', ')}`
            : `Programas: ${selProgramas.length} seleccionados`,
        limpiar: () => setSelProgramas([]),
      });
    }
    if (selAvances.length > 0) {
      chips.push({
        clave: 'avance',
        texto: `Avance: ${selAvances.join(', ')}`,
        limpiar: () => setSelAvances([]),
      });
    }
    return chips;
  }, [selPromociones, selCuentas, selProgramas, selAvances]);

  const hayFiltrosActivos =
    busqueda.trim() !== '' || chipsFiltros.length > 0 || criteriosOrden.length > 0;

  function limpiarTodo() {
    setBusqueda('');
    setSelPromociones([]);
    setSelCuentas([]);
    setSelProgramas([]);
    setSelAvances([]);
    setCriteriosOrden([]);
  }

  function ordenar(col: ColumnaOrden, dir: DireccionOrden) {
    setCriteriosOrden((prev) => actualizarOrdenMultiple(prev, col, dir));
  }

  function quitarOrden(col: ColumnaOrden) {
    setCriteriosOrden((prev) => quitarOrdenMultiple(prev, col));
  }

  const filasVisibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtradas = filas.filter((f) => {
      if (q) {
        const coincide =
          f.nombre.toLowerCase().includes(q) ||
          f.documento.toLowerCase().includes(q) ||
          f.promocion.toLowerCase().includes(q) ||
          f.programa.toLowerCase().includes(q);
        if (!coincide) return false;
      }
      if (selPromociones.length > 0 && !selPromociones.includes(f.promocion)) {
        return false;
      }
      const estado = f.activo ? 'Activo' : 'Inactivo';
      if (selCuentas.length > 0 && !selCuentas.includes(estado)) return false;
      const prog = f.programa || 'Sin programa registrado';
      if (selProgramas.length > 0 && !selProgramas.includes(prog)) return false;
      if (selAvances.length > 0 && !selAvances.includes(categoriaAvance(f))) {
        return false;
      }
      return true;
    });

    return ordenarPorCriterios(
      filtradas,
      criteriosOrden,
      (a, b, col, dir) => {
        const mul = dir === 'asc' ? 1 : -1;
        switch (col) {
          case 'promocion':
            return compararTextoONulo(a.promocion, b.promocion, true, dir);
          case 'documento':
            return compararTextoONulo(a.documento, b.documento, true, dir);
          case 'nombre':
            return compararTextoONulo(a.nombre, b.nombre, false, dir);
          case 'programa':
            return compararTextoONulo(
              a.programa || null,
              b.programa || null,
              false,
              dir,
            );
          case 'horasRegistro':
            return (a.horasRegistro - b.horasRegistro) * mul;
          case 'requeridas':
            return (a.requeridas - b.requeridas) * mul;
          case 'avance':
            return (a.ratioReal - b.ratioReal) * mul;
        }
      },
      (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    );
  }, [
    filas,
    busqueda,
    selPromociones,
    selCuentas,
    selProgramas,
    selAvances,
    criteriosOrden,
  ]);

  const propsOrden = (col: ColumnaOrden) => {
    const estado = obtenerEstadoOrden(criteriosOrden, col);
    return {
      ordenActivo: estado.dir,
      prioridadOrden: estado.prioridad,
      onOrdenar: (dir: DireccionOrden) => ordenar(col, dir),
      onQuitarOrden: () => quitarOrden(col),
    };
  };

  return (
    <div className="space-y-3">
      <div className="rounded-xl bg-white p-3.5 shadow-sm border border-[#CCCCCC]/70 space-y-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="h-4 w-4 text-[#595959] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar becario por nombre, documento, promoción o programa..."
              className="w-full rounded-lg border border-[#CCCCCC] pl-10 pr-4 py-2 text-sm focus:border-[#A3161A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-[#595959]">
            <Filter className="h-3.5 w-3.5 text-[#A3161A]" />
            <span>
              Mostrando{' '}
              <strong className="text-[#262626]">{filasVisibles.length}</strong> de{' '}
              <strong className="text-[#262626]">{filas.length}</strong> becarios
            </span>
          </div>

          {hayFiltrosActivos && (
            <button
              type="button"
              onClick={limpiarTodo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Limpiar todo</span>
            </button>
          )}
        </div>

        {(chipsFiltros.length > 0 || criteriosOrden.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#CCCCCC]/50">
            {criteriosOrden.length > 0 && (
              <>
                <span className="text-[11px] font-bold text-[#595959] mr-1">
                  Orden activo:
                </span>
                {criteriosOrden.map((c, idx) => (
                  <span
                    key={`orden-${c.col}`}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#A3161A]/30 bg-white px-2.5 py-0.5 text-xs font-bold text-[#A3161A]"
                  >
                    <span>
                      {idx + 1}. {ETIQUETA_COLUMNA[c.col]} {c.dir === 'asc' ? '↑' : '↓'}
                    </span>
                    <button
                      type="button"
                      onClick={() => quitarOrden(c.col)}
                      aria-label={`Quitar orden ${ETIQUETA_COLUMNA[c.col]}`}
                      className="rounded-full p-0.5 hover:bg-[#A3161A] hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </>
            )}
            {chipsFiltros.length > 0 && (
              <>
                <span className="text-[11px] font-bold text-[#595959] mr-1 ml-1">
                  Filtros activos:
                </span>
                {chipsFiltros.map((c) => (
                  <span
                    key={c.clave}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-bold text-[#A3161A]"
                  >
                    <span>{c.texto}</span>
                    <button
                      type="button"
                      onClick={c.limpiar}
                      aria-label={`Quitar filtro ${c.clave}`}
                      className="rounded-full p-0.5 hover:bg-[#A3161A] hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </>
            )}
          </div>
        )}
      </div>

      <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70 text-xs font-bold uppercase text-[#595959]">
            <tr>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Promoción"
                  numerico
                  {...propsOrden('promocion')}
                  opciones={opcionesPromocion}
                  seleccionados={selPromociones}
                  onAplicarFiltro={setSelPromociones}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Documento"
                  numerico
                  {...propsOrden('documento')}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Becario"
                  {...propsOrden('nombre')}
                  opciones={opcionesCuenta}
                  seleccionados={selCuentas}
                  onAplicarFiltro={setSelCuentas}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Programa"
                  {...propsOrden('programa')}
                  opciones={opcionesPrograma}
                  seleccionados={selProgramas}
                  onAplicarFiltro={setSelProgramas}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Horas registradas"
                  numerico
                  {...propsOrden('horasRegistro')}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Meta"
                  numerico
                  {...propsOrden('requeridas')}
                />
              </th>
              <th className="p-2.5 min-w-[200px]">
                <FiltroColumnaExcel
                  titulo="Avance"
                  numerico
                  {...propsOrden('avance')}
                  opciones={opcionesAvance}
                  seleccionados={selAvances}
                  onAplicarFiltro={setSelAvances}
                  alinearDerecha
                />
              </th>
            </tr>
          </thead>
          <tbody>
            {filasVisibles.map((r) => (
              <tr
                key={r.id}
                className={`border-t border-[#CCCCCC]/50 transition-colors ${
                  !r.activo
                    ? 'bg-neutral-100/90 border-l-4 border-l-neutral-400 hover:bg-neutral-100'
                    : 'hover:bg-[#F7F7F7]/50'
                }`}
              >
                <td className="p-3.5 font-semibold text-[#595959] whitespace-nowrap">
                  {r.promocion}
                </td>
                <td className="p-3.5 font-mono text-xs font-bold whitespace-nowrap">
                  {r.documento}
                </td>
                <td className="p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Link
                      href={`/dashboard/crm/${r.id}`}
                      className={`font-bold hover:text-[#A3161A] ${
                        !r.activo ? 'text-[#595959] line-through' : 'text-[#262626]'
                      }`}
                    >
                      {r.nombre}
                    </Link>
                    {!r.activo && (
                      <span className="rounded-md border border-neutral-300 bg-neutral-200 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                        Desvinculado
                      </span>
                    )}
                  </div>
                </td>
                <td className="p-3.5 text-xs text-[#595959]">
                  {r.programa || 'Sin programa registrado'}
                </td>
                <td className="p-3.5 font-bold tabular-nums text-[#078930] whitespace-nowrap">
                  {r.horasRegistro} h
                </td>
                <td className="p-3.5 font-semibold tabular-nums text-[#595959] whitespace-nowrap">
                  {r.requeridas} h
                </td>
                <td className="p-3.5 min-w-[200px] space-y-1">
                  <div className="flex items-center justify-between text-xs font-bold tabular-nums">
                    <span className="text-[#078930]">{r.horasRegistro} h</span>
                    <span className="text-[#595959]">
                      Meta: {r.requeridas} h ({r.porcentaje}%)
                    </span>
                  </div>
                  <BarraProgreso porcentaje={r.porcentaje} />
                </td>
              </tr>
            ))}

            {filasVisibles.length === 0 && (
              <tr>
                <td colSpan={7} className="p-8 text-center text-sm text-[#595959]">
                  No hay becarios que coincidan con los filtros seleccionados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

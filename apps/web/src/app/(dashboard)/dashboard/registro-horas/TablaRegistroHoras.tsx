'use client';

import { useMemo, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Filter, RotateCcw, Search, Star, Trash2, X } from 'lucide-react';
import { eliminarRegistroHoras } from '@/modules/horas/actions';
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

export type FilaRegistroHorasAdmin = {
  id: string;
  ordenOriginal: number;
  becarioNombre: string;
  becarioDocumento: string;
  dependenciaNombre: string;
  responsable: string;
  fechaIso: string;
  fechaTexto: string;
  actividad: string;
  diasSemana: string | null;
  calificacion: number | null;
  comentario: string | null;
  horas: number;
};

type ColumnaOrden =
  | 'becario'
  | 'dependencia'
  | 'fecha'
  | 'actividad'
  | 'valoracion'
  | 'horas';

const ETIQUETA_COLUMNA: Record<ColumnaOrden, string> = {
  becario: 'Becario',
  dependencia: 'Dependencia',
  fecha: 'Fecha',
  actividad: 'Actividad y Días',
  valoracion: 'Valoración',
  horas: 'Horas',
};

function etiquetaValoracion(calificacion: number | null): string {
  return calificacion !== null ? `${calificacion} / 5` : 'Sin calificar';
}

function compararNumeroONulo(
  a: number | null,
  b: number | null,
  dir: DireccionOrden,
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return dir === 'asc' ? a - b : b - a;
}

export function TablaRegistroHoras({
  filas,
}: {
  filas: FilaRegistroHorasAdmin[];
}) {
  const router = useRouter();
  const [pendiente, iniciarTransicion] = useTransition();
  const [eliminandoId, setEliminandoId] = useState<string | null>(null);

  const [busqueda, setBusqueda] = useState('');
  const [selBecarios, setSelBecarios] = useState<string[]>([]);
  const [selDependencias, setSelDependencias] = useState<string[]>([]);
  const [selValoraciones, setSelValoraciones] = useState<string[]>([]);
  const [criteriosOrden, setCriteriosOrden] = useState<
    CriterioOrden<ColumnaOrden>[]
  >([]);

  const opcionesBecario = useMemo(
    () => contarOpciones(filas.map((f) => f.becarioNombre)),
    [filas],
  );
  const opcionesDependencia = useMemo(
    () => contarOpciones(filas.map((f) => f.dependenciaNombre)),
    [filas],
  );
  const opcionesValoracion = useMemo(
    () => contarOpciones(filas.map((f) => etiquetaValoracion(f.calificacion))),
    [filas],
  );

  const chipsFiltros = useMemo(() => {
    const chips: { clave: string; texto: string; limpiar: () => void }[] = [];
    if (selBecarios.length > 0) {
      chips.push({
        clave: 'becario',
        texto:
          selBecarios.length <= 2
            ? `Becario: ${selBecarios.join(', ')}`
            : `Becarios: ${selBecarios.length} seleccionados`,
        limpiar: () => setSelBecarios([]),
      });
    }
    if (selDependencias.length > 0) {
      chips.push({
        clave: 'dependencia',
        texto:
          selDependencias.length <= 2
            ? `Dependencia: ${selDependencias.join(', ')}`
            : `Dependencias: ${selDependencias.length} seleccionadas`,
        limpiar: () => setSelDependencias([]),
      });
    }
    if (selValoraciones.length > 0) {
      chips.push({
        clave: 'valoracion',
        texto: `Valoración: ${selValoraciones.join(', ')}`,
        limpiar: () => setSelValoraciones([]),
      });
    }
    return chips;
  }, [selBecarios, selDependencias, selValoraciones]);

  const hayFiltrosActivos =
    busqueda.trim() !== '' ||
    chipsFiltros.length > 0 ||
    criteriosOrden.length > 0;

  function limpiarTodo() {
    setBusqueda('');
    setSelBecarios([]);
    setSelDependencias([]);
    setSelValoraciones([]);
    setCriteriosOrden([]);
  }

  function ordenar(col: ColumnaOrden, dir: DireccionOrden) {
    setCriteriosOrden((prev) => actualizarOrdenMultiple(prev, col, dir));
  }

  function quitarOrden(col: ColumnaOrden) {
    setCriteriosOrden((prev) => quitarOrdenMultiple(prev, col));
  }

  const propsOrden = (col: ColumnaOrden) => {
    const estado = obtenerEstadoOrden(criteriosOrden, col);
    return {
      ordenActivo: estado.dir,
      prioridadOrden: estado.prioridad,
      onOrdenar: (dir: DireccionOrden) => ordenar(col, dir),
      onQuitarOrden: () => quitarOrden(col),
    };
  };

  const filasVisibles = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    const filtradas = filas.filter((f) => {
      if (q) {
        const valoracion = etiquetaValoracion(f.calificacion).toLowerCase();
        const coincide =
          f.becarioNombre.toLowerCase().includes(q) ||
          f.becarioDocumento.toLowerCase().includes(q) ||
          f.dependenciaNombre.toLowerCase().includes(q) ||
          f.responsable.toLowerCase().includes(q) ||
          f.fechaIso.toLowerCase().includes(q) ||
          f.fechaTexto.toLowerCase().includes(q) ||
          f.actividad.toLowerCase().includes(q) ||
          (f.diasSemana ?? '').toLowerCase().includes(q) ||
          (f.comentario ?? '').toLowerCase().includes(q) ||
          valoracion.includes(q) ||
          String(f.horas).includes(q);
        if (!coincide) return false;
      }

      if (selBecarios.length > 0 && !selBecarios.includes(f.becarioNombre)) {
        return false;
      }
      if (
        selDependencias.length > 0 &&
        !selDependencias.includes(f.dependenciaNombre)
      ) {
        return false;
      }
      if (
        selValoraciones.length > 0 &&
        !selValoraciones.includes(etiquetaValoracion(f.calificacion))
      ) {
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
          case 'becario':
            return compararTextoONulo(
              a.becarioNombre,
              b.becarioNombre,
              false,
              dir,
            );
          case 'dependencia':
            return compararTextoONulo(
              a.dependenciaNombre,
              b.dependenciaNombre,
              false,
              dir,
            );
          case 'fecha':
            return compararTextoONulo(a.fechaIso, b.fechaIso, false, dir);
          case 'actividad':
            return compararTextoONulo(a.actividad, b.actividad, false, dir);
          case 'valoracion':
            return compararNumeroONulo(a.calificacion, b.calificacion, dir);
          case 'horas':
            return (a.horas - b.horas) * mul;
        }
      },
      (a, b) => a.ordenOriginal - b.ordenOriginal,
    );
  }, [
    filas,
    busqueda,
    selBecarios,
    selDependencias,
    selValoraciones,
    criteriosOrden,
  ]);

  const totalHorasVisibles = useMemo(
    () =>
      Math.round(
        filasVisibles.reduce((acc, r) => acc + r.horas, 0) * 10,
      ) / 10,
    [filasVisibles],
  );

  function manejarEliminar(id: string) {
    setEliminandoId(id);
    iniciarTransicion(async () => {
      try {
        await eliminarRegistroHoras(id);
        router.refresh();
      } finally {
        setEliminandoId(null);
      }
    });
  }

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
              placeholder="Buscar por becario, documento, dependencia, responsable, actividad o fecha..."
              className="w-full rounded-lg border border-[#CCCCCC] pl-10 pr-4 py-2 text-sm focus:border-[#A3161A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-[#595959]">
            <Filter className="h-3.5 w-3.5 text-[#A3161A]" />
            <span>
              Mostrando{' '}
              <strong className="text-[#262626]">{filasVisibles.length}</strong>{' '}
              de <strong className="text-[#262626]">{filas.length}</strong>{' '}
              registros ·{' '}
              <strong className="text-[#078930] tabular-nums">
                {totalHorasVisibles} h
              </strong>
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
                      {idx + 1}. {ETIQUETA_COLUMNA[c.col]}{' '}
                      {c.dir === 'asc' ? '↑' : '↓'}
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
                  titulo="Becario"
                  {...propsOrden('becario')}
                  opciones={opcionesBecario}
                  seleccionados={selBecarios}
                  onAplicarFiltro={setSelBecarios}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Dependencia"
                  {...propsOrden('dependencia')}
                  opciones={opcionesDependencia}
                  seleccionados={selDependencias}
                  onAplicarFiltro={setSelDependencias}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Fecha"
                  {...propsOrden('fecha')}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Actividad y Días"
                  {...propsOrden('actividad')}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Valoración"
                  numerico
                  {...propsOrden('valoracion')}
                  opciones={opcionesValoracion}
                  seleccionados={selValoraciones}
                  onAplicarFiltro={setSelValoraciones}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Horas"
                  numerico
                  {...propsOrden('horas')}
                  alinearDerecha
                />
              </th>
              <th className="p-2.5 text-right text-xs font-bold uppercase text-[#595959]">
                Acción
              </th>
            </tr>
          </thead>
          <tbody>
            {filasVisibles.map((r) => (
              <tr
                key={r.id}
                className="border-t border-[#CCCCCC]/50 hover:bg-[#F7F7F7]/50 transition-colors"
              >
                <td className="p-3.5">
                  <p className="font-bold text-[#262626]">{r.becarioNombre}</p>
                  <p className="text-xs text-[#595959]">
                    Doc: {r.becarioDocumento}
                  </p>
                </td>
                <td className="p-3.5">
                  <p className="font-medium text-[#262626]">
                    {r.dependenciaNombre}
                  </p>
                  <p className="text-[11px] text-[#595959]">
                    Resp: {r.responsable}
                  </p>
                </td>
                <td className="p-3.5 text-xs text-[#595959] whitespace-nowrap">
                  {r.fechaTexto}
                </td>
                <td className="p-3.5 text-xs text-[#595959] max-w-xs space-y-1">
                  <p className="text-[#262626]">{r.actividad}</p>
                  {r.diasSemana && (
                    <p className="text-[11px] font-semibold text-[#A3161A]">
                      Días: {r.diasSemana}
                    </p>
                  )}
                </td>
                <td className="p-3.5 text-xs max-w-xs space-y-1">
                  {r.calificacion ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#FCD116]/30 px-2 py-0.5 text-[11px] font-extrabold text-[#262626]">
                      <Star className="h-3 w-3 text-[#C9A227] fill-[#C9A227]" />
                      {r.calificacion} / 5
                    </span>
                  ) : (
                    <span className="text-[#A5A5A5]">Sin calificar</span>
                  )}
                  {r.comentario && (
                    <p className="text-[11px] text-[#595959] italic">
                      {r.comentario}
                    </p>
                  )}
                </td>
                <td className="p-3.5 font-bold tabular-nums text-[#078930] whitespace-nowrap">
                  {r.horas} h
                </td>
                <td className="p-3.5 text-right whitespace-nowrap">
                  <button
                    type="button"
                    disabled={pendiente && eliminandoId === r.id}
                    onClick={() => manejarEliminar(r.id)}
                    title="Eliminar registro"
                    className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1 text-xs font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>
                      {pendiente && eliminandoId === r.id
                        ? 'Eliminando...'
                        : 'Eliminar'}
                    </span>
                  </button>
                </td>
              </tr>
            ))}
            {filasVisibles.length === 0 && (
              <tr>
                <td
                  colSpan={7}
                  className="p-8 text-center text-sm text-[#595959]"
                >
                  {filas.length === 0
                    ? 'Aún no hay horas registradas.'
                    : 'No hay registros que coincidan con los filtros seleccionados.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

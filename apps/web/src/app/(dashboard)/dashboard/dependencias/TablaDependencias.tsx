'use client';

import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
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
import {
  AdministrarDependencia,
  BotonEstadoDependencia,
} from './FormDependencia';

type BecarioResumen = {
  id: string;
  documento: string;
  nombre: string;
  programa: string;
};

export type DependenciaFila = {
  id: string;
  nombre: string;
  responsable: string;
  email: string | null;
  esInstitucional: boolean;
  activa: boolean;
  tieneUsuario: boolean;
  motivoDesactivacion: string | null;
  registrosCount: number;
  asignados: BecarioResumen[];
};

type ColumnaOrden = 'nombre' | 'responsable' | 'asignados' | 'registros' | 'estado';

const ETIQUETA_COLUMNA: Record<ColumnaOrden, string> = {
  nombre: 'Nombre',
  responsable: 'Responsable',
  asignados: 'Becarios asignados',
  registros: 'Registros',
  estado: 'Estado',
};

export function TablaDependencias({
  dependencias,
  todosBecarios,
}: {
  dependencias: DependenciaFila[];
  todosBecarios: BecarioResumen[];
}) {
  const [criteriosOrden, setCriteriosOrden] = useState<CriterioOrden<ColumnaOrden>[]>([]);
  const [filtroNombre, setFiltroNombre] = useState<string[]>([]);
  const [filtroResponsable, setFiltroResponsable] = useState<string[]>([]);
  const [filtroEstado, setFiltroEstado] = useState<string[]>([]);

  const opcionesNombre = useMemo(
    () => contarOpciones(dependencias.map((d) => d.nombre)),
    [dependencias],
  );
  const opcionesResponsable = useMemo(
    () => contarOpciones(dependencias.map((d) => d.responsable || 'Sin responsable')),
    [dependencias],
  );
  const opcionesEstado = useMemo(
    () => contarOpciones(dependencias.map((d) => (d.activa ? 'Activa' : 'Inactiva'))),
    [dependencias],
  );

  function ordenar(col: ColumnaOrden, dir: DireccionOrden) {
    setCriteriosOrden((prev) => actualizarOrdenMultiple(prev, col, dir));
  }

  function quitarOrden(col: ColumnaOrden) {
    setCriteriosOrden((prev) => quitarOrdenMultiple(prev, col));
  }

  const filasVisibles = useMemo(() => {
    const filtradas = dependencias.filter((d) => {
      if (filtroNombre.length > 0 && !filtroNombre.includes(d.nombre)) return false;
      const resp = d.responsable || 'Sin responsable';
      if (filtroResponsable.length > 0 && !filtroResponsable.includes(resp)) return false;
      const estado = d.activa ? 'Activa' : 'Inactiva';
      if (filtroEstado.length > 0 && !filtroEstado.includes(estado)) return false;
      return true;
    });

    return ordenarPorCriterios(
      filtradas,
      criteriosOrden,
      (a, b, col, dir) => {
        const mul = dir === 'asc' ? 1 : -1;
        switch (col) {
          case 'nombre':
            return compararTextoONulo(a.nombre, b.nombre, false, dir);
          case 'responsable':
            return compararTextoONulo(a.responsable, b.responsable, false, dir);
          case 'asignados':
            return (a.asignados.length - b.asignados.length) * mul;
          case 'registros':
            return (a.registrosCount - b.registrosCount) * mul;
          case 'estado':
            return (Number(a.activa) - Number(b.activa)) * mul;
        }
      },
      (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    );
  }, [dependencias, filtroNombre, filtroResponsable, filtroEstado, criteriosOrden]);

  const hayFiltros =
    filtroNombre.length > 0 ||
    filtroResponsable.length > 0 ||
    filtroEstado.length > 0 ||
    criteriosOrden.length > 0;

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
    <div className="space-y-2">
      {hayFiltros && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#CCCCCC]/70 bg-white px-3.5 py-2 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[#595959]">
              Mostrando <strong className="text-[#262626]">{filasVisibles.length}</strong> de{' '}
              {dependencias.length} dependencias
            </span>
            {criteriosOrden.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                {criteriosOrden.map((c, idx) => (
                  <span
                    key={`orden-${c.col}`}
                    className="inline-flex items-center gap-1 rounded-full border border-[#A3161A]/30 bg-white px-2 py-0.5 text-[11px] font-bold text-[#A3161A]"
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
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => {
              setFiltroNombre([]);
              setFiltroResponsable([]);
              setFiltroEstado([]);
              setCriteriosOrden([]);
            }}
            className="font-bold text-[#A3161A] hover:underline cursor-pointer"
          >
            Limpiar filtros y orden
          </button>
        </div>
      )}

      <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70 text-xs font-bold uppercase text-[#595959]">
            <tr>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Nombre"
                  {...propsOrden('nombre')}
                  opciones={opcionesNombre}
                  seleccionados={filtroNombre}
                  onAplicarFiltro={setFiltroNombre}
                />
              </th>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Responsable"
                  {...propsOrden('responsable')}
                  opciones={opcionesResponsable}
                  seleccionados={filtroResponsable}
                  onAplicarFiltro={setFiltroResponsable}
                />
              </th>
              <th className="p-3.5">Correo</th>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Becarios asignados"
                  numerico
                  {...propsOrden('asignados')}
                />
              </th>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Registros"
                  numerico
                  {...propsOrden('registros')}
                />
              </th>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Estado"
                  {...propsOrden('estado')}
                  opciones={opcionesEstado}
                  seleccionados={filtroEstado}
                  onAplicarFiltro={setFiltroEstado}
                  alinearDerecha
                />
              </th>
              <th className="p-3.5 text-right">Acción</th>
            </tr>
          </thead>
          <tbody>
            {filasVisibles.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-sm text-[#595959]">
                  {dependencias.length === 0
                    ? 'No hay dependencias registradas todavía. Crea una arriba o importa un archivo CSV/Excel.'
                    : 'No hay dependencias que coincidan con los filtros seleccionados.'}
                </td>
              </tr>
            ) : (
              filasVisibles.map((d) => (
                <tr key={d.id} className="border-t border-[#CCCCCC]/50 hover:bg-[#F7F7F7]/50">
                  <td className="p-3.5 font-bold text-[#262626]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span>{d.nombre}</span>
                      {d.esInstitucional && (
                        <span className="rounded-full bg-[#A3161A] px-2 py-0.5 text-[10px] font-extrabold text-white">
                          OP-A
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="p-3.5 text-[#595959]">{d.responsable}</td>
                  <td className="p-3.5 text-[#595959]">{d.email}</td>
                  <td className="p-3.5">
                    <span className="inline-block rounded-full bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-bold text-[#A3161A]">
                      {d.asignados.length} asignado(s)
                    </span>
                    {d.asignados.length > 0 && (
                      <p className="mt-1 text-xs text-[#595959] max-w-xs truncate">
                        {d.asignados.map((b) => b.nombre).join(', ')}
                      </p>
                    )}
                  </td>
                  <td className="p-3.5 font-semibold tabular-nums">{d.registrosCount}</td>
                  <td className="p-3.5">
                    <span
                      className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        d.activa
                          ? 'bg-[#078930]/15 text-[#078930]'
                          : 'bg-[#595959]/15 text-[#595959]'
                      }`}
                    >
                      {d.activa ? 'Activa' : 'Inactiva'}
                    </span>
                    {!d.activa && d.motivoDesactivacion && (
                      <p className="mt-1 text-[11px] font-medium text-[#A3161A] max-w-[200px]">
                        Motivo: {d.motivoDesactivacion}
                      </p>
                    )}
                  </td>
                  <td className="p-3.5 text-right">
                    <AdministrarDependencia
                      perfil={{
                        id: d.id,
                        nombre: d.nombre,
                        responsable: d.responsable,
                        email: d.email,
                        esInstitucional: d.esInstitucional,
                      }}
                      tieneUsuario={d.tieneUsuario}
                      becariosAsignados={d.asignados}
                      todosBecarios={todosBecarios}
                    />
                    {d.tieneUsuario && (
                      <BotonEstadoDependencia id={d.id} activa={d.activa} />
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

'use client';

import { useMemo, useState } from 'react';
import {
  FiltroColumnaExcel,
  type OpcionFiltroColumna,
} from '@/app/(dashboard)/dashboard/crm/FiltroColumnaExcel';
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

function contarOpciones(valores: string[]): OpcionFiltroColumna[] {
  const mapa = new Map<string, number>();
  for (const v of valores) {
    mapa.set(v, (mapa.get(v) ?? 0) + 1);
  }
  return Array.from(mapa.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([value, count]) => ({ value, label: value, count }));
}

export function TablaDependencias({
  dependencias,
  todosBecarios,
}: {
  dependencias: DependenciaFila[];
  todosBecarios: BecarioResumen[];
}) {
  const [orden, setOrden] = useState<{
    col: ColumnaOrden;
    dir: 'asc' | 'desc';
  } | null>(null);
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

  const filasVisibles = useMemo(() => {
    const filtradas = dependencias.filter((d) => {
      if (filtroNombre.length > 0 && !filtroNombre.includes(d.nombre)) return false;
      const resp = d.responsable || 'Sin responsable';
      if (filtroResponsable.length > 0 && !filtroResponsable.includes(resp)) return false;
      const estado = d.activa ? 'Activa' : 'Inactiva';
      if (filtroEstado.length > 0 && !filtroEstado.includes(estado)) return false;
      return true;
    });

    if (!orden) return filtradas;

    return [...filtradas].sort((a, b) => {
      const mul = orden.dir === 'asc' ? 1 : -1;
      switch (orden.col) {
        case 'nombre':
          return a.nombre.localeCompare(b.nombre, 'es') * mul;
        case 'responsable':
          return a.responsable.localeCompare(b.responsable, 'es') * mul;
        case 'asignados':
          return (a.asignados.length - b.asignados.length) * mul;
        case 'registros':
          return (a.registrosCount - b.registrosCount) * mul;
        case 'estado':
          return (Number(a.activa) - Number(b.activa)) * mul;
      }
    });
  }, [dependencias, filtroNombre, filtroResponsable, filtroEstado, orden]);

  const hayFiltros =
    filtroNombre.length > 0 ||
    filtroResponsable.length > 0 ||
    filtroEstado.length > 0 ||
    orden !== null;

  return (
    <div className="space-y-2">
      {hayFiltros && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#CCCCCC]/70 bg-white px-3.5 py-2 text-xs">
          <span className="text-[#595959]">
            Mostrando <strong className="text-[#262626]">{filasVisibles.length}</strong> de{' '}
            {dependencias.length} dependencias
          </span>
          <button
            type="button"
            onClick={() => {
              setFiltroNombre([]);
              setFiltroResponsable([]);
              setFiltroEstado([]);
              setOrden(null);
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
                  ordenActivo={orden?.col === 'nombre' ? orden.dir : null}
                  onOrdenar={(dir) => setOrden({ col: 'nombre', dir })}
                  opciones={opcionesNombre}
                  seleccionados={filtroNombre}
                  onAplicarFiltro={setFiltroNombre}
                />
              </th>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Responsable"
                  ordenActivo={orden?.col === 'responsable' ? orden.dir : null}
                  onOrdenar={(dir) => setOrden({ col: 'responsable', dir })}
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
                  ordenActivo={orden?.col === 'asignados' ? orden.dir : null}
                  onOrdenar={(dir) => setOrden({ col: 'asignados', dir })}
                />
              </th>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Registros"
                  numerico
                  ordenActivo={orden?.col === 'registros' ? orden.dir : null}
                  onOrdenar={(dir) => setOrden({ col: 'registros', dir })}
                />
              </th>
              <th className="p-3.5">
                <FiltroColumnaExcel
                  titulo="Estado"
                  ordenActivo={orden?.col === 'estado' ? orden.dir : null}
                  onOrdenar={(dir) => setOrden({ col: 'estado', dir })}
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

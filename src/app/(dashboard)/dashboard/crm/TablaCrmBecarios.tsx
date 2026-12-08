'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Eye,
  Filter,
  GraduationCap,
  RotateCcw,
  Search,
} from 'lucide-react';
import { SelectorHorasMeta, SelectorPeriodoLectivo } from './CeldaAjustableCrm';
import { GestionBecario } from './GestionBecario';

export type FilaBecarioCrm = {
  id: string;
  documento: string;
  promocion: string;
  promocionRaw: string | null;
  programa: string;
  semestre: number | null;
  telefono: string | null;
  horasLlevadas: number;
  horasRequeridas: number;
  servicioPeriodoLectivo: string;
  nombre: string;
  email: string;
  activo: boolean;
  motivoDesactivacion: string | null;
  desactivadoEn: string | null;
};

type ColumnaOrden =
  | 'promocion'
  | 'documento'
  | 'nombre'
  | 'programa'
  | 'horasLlevadas'
  | 'servicioPeriodoLectivo';

type DireccionOrden = 'asc' | 'desc';

type FiltroProgreso = 'TODOS' | 'CERO' | 'EN_PROGRESO' | 'CUMPLIDA';
type FiltroEstadoCuenta = 'TODOS' | 'ACTIVOS' | 'INACTIVOS';

const ESTADOS_PERIODO = ['En curso', 'Cumplido', 'Pendiente', 'Exonerado'] as const;

export function TablaCrmBecarios({
  filas,
  busquedaInicial = '',
}: {
  filas: FilaBecarioCrm[];
  busquedaInicial?: string;
}) {
  const [busqueda, setBusqueda] = useState(busquedaInicial);
  const [filtroPromocion, setFiltroPromocion] = useState('TODAS');
  const [filtroPrograma, setFiltroPrograma] = useState('TODOS');
  const [filtroPeriodo, setFiltroPeriodo] = useState('TODOS');
  const [filtroCuenta, setFiltroCuenta] = useState<FiltroEstadoCuenta>('TODOS');
  const [filtroProgreso, setFiltroProgreso] = useState<FiltroProgreso>('TODOS');

  const [columnaOrden, setColumnaOrden] = useState<ColumnaOrden>('nombre');
  const [direccionOrden, setDireccionOrden] = useState<DireccionOrden>('asc');

  const opcionesPromocion = useMemo(() => {
    const unicas = Array.from(new Set(filas.map((f) => f.promocion).filter(Boolean)));
    return unicas.sort((a, b) => a.localeCompare(b, 'es', { numeric: true }));
  }, [filas]);

  const opcionesPrograma = useMemo(() => {
    const unicos = Array.from(
      new Set(filas.map((f) => f.programa || 'Sin programa registrado')),
    );
    return unicos.sort((a, b) => a.localeCompare(b, 'es'));
  }, [filas]);

  const hayFiltrosActivos =
    busqueda.trim() !== '' ||
    filtroPromocion !== 'TODAS' ||
    filtroPrograma !== 'TODOS' ||
    filtroPeriodo !== 'TODOS' ||
    filtroCuenta !== 'TODOS' ||
    filtroProgreso !== 'TODOS';

  function limpiarFiltros() {
    setBusqueda('');
    setFiltroPromocion('TODAS');
    setFiltroPrograma('TODOS');
    setFiltroPeriodo('TODOS');
    setFiltroCuenta('TODOS');
    setFiltroProgreso('TODOS');
  }

  function alternarOrden(col: ColumnaOrden) {
    if (columnaOrden === col) {
      setDireccionOrden((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setColumnaOrden(col);
      setDireccionOrden('asc');
    }
  }

  const filasFiltradasYOrdenadas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    const filtradas = filas.filter((f) => {
      if (q) {
        const coincide =
          f.nombre.toLowerCase().includes(q) ||
          f.email.toLowerCase().includes(q) ||
          f.documento.toLowerCase().includes(q) ||
          f.programa.toLowerCase().includes(q) ||
          f.promocion.toLowerCase().includes(q);
        if (!coincide) return false;
      }

      if (filtroPromocion !== 'TODAS' && f.promocion !== filtroPromocion) {
        return false;
      }

      const programaMostrar = f.programa || 'Sin programa registrado';
      if (filtroPrograma !== 'TODOS' && programaMostrar !== filtroPrograma) {
        return false;
      }

      if (filtroPeriodo !== 'TODOS' && f.servicioPeriodoLectivo !== filtroPeriodo) {
        return false;
      }

      if (filtroCuenta === 'ACTIVOS' && !f.activo) return false;
      if (filtroCuenta === 'INACTIVOS' && f.activo) return false;

      if (filtroProgreso === 'CERO' && f.horasLlevadas > 0) return false;
      if (
        filtroProgreso === 'EN_PROGRESO' &&
        (f.horasLlevadas <= 0 || f.horasLlevadas >= f.horasRequeridas)
      ) {
        return false;
      }
      if (filtroProgreso === 'CUMPLIDA' && f.horasLlevadas < f.horasRequeridas) {
        return false;
      }

      return true;
    });

    const factor = direccionOrden === 'asc' ? 1 : -1;
    return [...filtradas].sort((a, b) => {
      let cmp = 0;
      switch (columnaOrden) {
        case 'horasLlevadas':
          cmp = a.horasLlevadas - b.horasLlevadas;
          break;
        case 'documento':
          cmp = a.documento.localeCompare(b.documento, 'es', { numeric: true });
          break;
        case 'promocion':
          cmp = a.promocion.localeCompare(b.promocion, 'es', { numeric: true });
          break;
        case 'programa':
          cmp = (a.programa || '').localeCompare(b.programa || '', 'es');
          break;
        case 'servicioPeriodoLectivo':
          cmp = a.servicioPeriodoLectivo.localeCompare(
            b.servicioPeriodoLectivo,
            'es',
          );
          break;
        case 'nombre':
        default:
          cmp = a.nombre.localeCompare(b.nombre, 'es');
          break;
      }
      return cmp * factor;
    });
  }, [
    filas,
    busqueda,
    filtroPromocion,
    filtroPrograma,
    filtroPeriodo,
    filtroCuenta,
    filtroProgreso,
    columnaOrden,
    direccionOrden,
  ]);

  function IconoOrden({ col }: { col: ColumnaOrden }) {
    if (columnaOrden !== col) {
      return <ArrowUpDown className="h-3.5 w-3.5 text-[#A5A5A5]" />;
    }
    return direccionOrden === 'asc' ? (
      <ArrowUp className="h-3.5 w-3.5 text-[#A3161A]" />
    ) : (
      <ArrowDown className="h-3.5 w-3.5 text-[#A3161A]" />
    );
  }

  return (
    <div className="space-y-4">
      {/* Barra de búsqueda instantánea y filtros estilo Excel */}
      <div className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="h-4 w-4 text-[#595959] absolute left-3.5 top-3" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Filtrar en tiempo real por nombre, correo, documento, programa o promoción..."
              className="w-full rounded-lg border border-[#CCCCCC] pl-10 pr-4 py-2 text-sm focus:border-[#A3161A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-[#595959]">
            <Filter className="h-4 w-4 text-[#A3161A]" />
            <span>
              Mostrando <strong className="text-[#262626]">{filasFiltradasYOrdenadas.length}</strong> de{' '}
              <strong className="text-[#262626]">{filas.length}</strong> becarios
            </span>
          </div>

          {hayFiltrosActivos && (
            <button
              type="button"
              onClick={limpiarFiltros}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Limpiar filtros</span>
            </button>
          )}
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-[11px] font-bold uppercase text-[#595959] mb-1">
              Promoción
            </label>
            <select
              value={filtroPromocion}
              onChange={(e) => setFiltroPromocion(e.target.value)}
              className="w-full rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs focus:border-[#A3161A] focus:outline-none"
            >
              <option value="TODAS">Todas las promociones</option>
              {opcionesPromocion.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#595959] mb-1">
              Programa
            </label>
            <select
              value={filtroPrograma}
              onChange={(e) => setFiltroPrograma(e.target.value)}
              className="w-full rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs focus:border-[#A3161A] focus:outline-none"
            >
              <option value="TODOS">Todos los programas</option>
              {opcionesPrograma.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#595959] mb-1">
              Servicio Social (Periodo)
            </label>
            <select
              value={filtroPeriodo}
              onChange={(e) => setFiltroPeriodo(e.target.value)}
              className="w-full rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs focus:border-[#A3161A] focus:outline-none"
            >
              <option value="TODOS">Todos los estados</option>
              {ESTADOS_PERIODO.map((e) => (
                <option key={e} value={e}>
                  {e}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#595959] mb-1">
              Avance de Horas
            </label>
            <select
              value={filtroProgreso}
              onChange={(e) => setFiltroProgreso(e.target.value as FiltroProgreso)}
              className="w-full rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs focus:border-[#A3161A] focus:outline-none"
            >
              <option value="TODOS">Cualquier avance</option>
              <option value="CERO">Sin horas (0 h)</option>
              <option value="EN_PROGRESO">En progreso (&gt; 0 h)</option>
              <option value="CUMPLIDA">Meta cumplida (100%)</option>
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase text-[#595959] mb-1">
              Estado de Cuenta
            </label>
            <select
              value={filtroCuenta}
              onChange={(e) => setFiltroCuenta(e.target.value as FiltroEstadoCuenta)}
              className="w-full rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs focus:border-[#A3161A] focus:outline-none"
            >
              <option value="TODOS">Activos e inactivos</option>
              <option value="ACTIVOS">Solo activos</option>
              <option value="INACTIVOS">Solo inactivos</option>
            </select>
          </div>
        </div>
      </div>

      {/* Tabla CRM con encabezados ordenables estilo Excel */}
      <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70 text-xs font-bold uppercase text-[#595959]">
            <tr>
              <th className="p-3.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('promocion')}
                  className="inline-flex items-center gap-1 hover:text-[#A3161A] cursor-pointer uppercase"
                >
                  <span>Promoción</span>
                  <IconoOrden col="promocion" />
                </button>
              </th>
              <th className="p-3.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('documento')}
                  className="inline-flex items-center gap-1 hover:text-[#A3161A] cursor-pointer uppercase"
                >
                  <span>Documento</span>
                  <IconoOrden col="documento" />
                </button>
              </th>
              <th className="p-3.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('nombre')}
                  className="inline-flex items-center gap-1 hover:text-[#A3161A] cursor-pointer uppercase"
                >
                  <span>Becario</span>
                  <IconoOrden col="nombre" />
                </button>
              </th>
              <th className="p-3.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('programa')}
                  className="inline-flex items-center gap-1 hover:text-[#A3161A] cursor-pointer uppercase"
                >
                  <span>Programa</span>
                  <IconoOrden col="programa" />
                </button>
              </th>
              <th className="p-3.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('horasLlevadas')}
                  className="inline-flex items-center gap-1 hover:text-[#A3161A] cursor-pointer uppercase"
                >
                  <span>Horas de Servicio Social</span>
                  <IconoOrden col="horasLlevadas" />
                </button>
              </th>
              <th className="p-3.5">
                <button
                  type="button"
                  onClick={() => alternarOrden('servicioPeriodoLectivo')}
                  className="inline-flex items-center gap-1 hover:text-[#A3161A] cursor-pointer uppercase"
                >
                  <span>Servicio Social del Periodo Lectivo</span>
                  <IconoOrden col="servicioPeriodoLectivo" />
                </button>
              </th>
              <th className="p-3.5 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {filasFiltradasYOrdenadas.map((b) => (
              <tr
                key={b.id}
                className={`border-t border-[#CCCCCC]/50 hover:bg-[#F7F7F7]/50 ${
                  !b.activo ? 'bg-[#A3161A]/[0.03]' : ''
                }`}
              >
                <td className="p-3.5 font-semibold text-[#595959] whitespace-nowrap">
                  {b.promocion}
                </td>
                <td className="p-3.5 font-mono font-bold">{b.documento}</td>
                <td className="p-3.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="font-bold text-[#262626]">{b.nombre}</p>
                    {!b.activo && (
                      <span className="rounded-full bg-[#A3161A]/15 px-2 py-0.5 text-[10px] font-bold text-[#A3161A]">
                        Inactivo
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#595959]">{b.email}</p>
                  {!b.activo && b.motivoDesactivacion && (
                    <p className="mt-0.5 text-[11px] font-medium text-[#A3161A]">
                      Motivo: {b.motivoDesactivacion}
                    </p>
                  )}
                </td>
                <td className="p-3.5">
                  <p className="font-medium flex items-center gap-1.5">
                    <GraduationCap className="h-4 w-4 shrink-0 text-[#A3161A]" />
                    <span>{b.programa || 'Sin programa registrado'}</span>
                  </p>
                </td>
                <td className="p-3.5">
                  <SelectorHorasMeta
                    becarioId={b.id}
                    horasLlevadas={b.horasLlevadas}
                    horasRequeridas={b.horasRequeridas}
                  />
                </td>
                <td className="p-3.5">
                  <SelectorPeriodoLectivo
                    becarioId={b.id}
                    estadoInicial={b.servicioPeriodoLectivo}
                  />
                </td>
                <td className="p-3.5 text-right whitespace-nowrap space-x-2">
                  <GestionBecario
                    compacto
                    becario={{
                      id: b.id,
                      nombre: b.nombre,
                      email: b.email,
                      documento: b.documento,
                      promocion: b.promocionRaw,
                      programa: b.programa,
                      semestre: b.semestre,
                      telefono: b.telefono,
                      horasRequeridas: b.horasRequeridas,
                      activo: b.activo,
                      motivoDesactivacion: b.motivoDesactivacion,
                      desactivadoEn: b.desactivadoEn,
                    }}
                  />
                  <Link
                    href={`/dashboard/crm/${b.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013]"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Ver ficha
                  </Link>
                </td>
              </tr>
            ))}

            {filasFiltradasYOrdenadas.length === 0 && (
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

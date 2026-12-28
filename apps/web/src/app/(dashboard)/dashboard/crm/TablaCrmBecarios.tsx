'use client';

import { useCallback, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Eye,
  Filter,
  GraduationCap,
  RotateCcw,
  Search,
  X,
} from 'lucide-react';
import { SelectorHorasMeta } from './CeldaAjustableCrm';
import { GestionBecario } from './GestionBecario';
import { ModalFichaBecario } from './ModalFichaBecario';
import { FiltroColumnaExcel } from './FiltroColumnaExcel';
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

export type FilaBecarioCrm = {
  id: string;
  documento: string;
  promocion: string;
  promocionRaw: string | null;
  programa: string;
  semestre: number | null;
  municipio: string;
  municipioRaw: string | null;
  nivelIngles: string;
  nivelInglesRaw: string | null;
  telefono: string | null;
  horasLlevadas: number;
  horasRequeridas: number;
  dependenciaActiva: string;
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
  | 'municipio'
  | 'nivelIngles'
  | 'horasLlevadas'
  | 'dependenciaActiva';

const ETIQUETA_COLUMNA_ORDEN: Record<ColumnaOrden, string> = {
  promocion: 'Promoción',
  documento: 'Documento',
  nombre: 'Becario',
  programa: 'Programa',
  municipio: 'Municipio',
  nivelIngles: 'Inglés',
  horasLlevadas: 'Horas',
  dependenciaActiva: 'Dependencia',
};

function categoriaProgreso(f: FilaBecarioCrm): string {
  if (f.horasLlevadas <= 0) return 'Sin horas (0 h)';
  if (f.horasLlevadas >= f.horasRequeridas) return 'Meta cumplida (100%)';
  return 'En progreso';
}

export function TablaCrmBecarios({
  filas,
  busquedaInicial = '',
}: {
  filas: FilaBecarioCrm[];
  busquedaInicial?: string;
}) {
  const router = useRouter();
  const [busqueda, setBusqueda] = useState(busquedaInicial);
  const [selPromociones, setSelPromociones] = useState<string[]>([]);
  const [selProgramas, setSelProgramas] = useState<string[]>([]);
  const [selMunicipios, setSelMunicipios] = useState<string[]>([]);
  const [selIngles, setSelIngles] = useState<string[]>([]);
  const [selDependencias, setSelDependencias] = useState<string[]>([]);
  const [selCuentas, setSelCuentas] = useState<string[]>([]);
  const [selProgresos, setSelProgresos] = useState<string[]>([]);

  const [criteriosOrden, setCriteriosOrden] = useState<CriterioOrden<ColumnaOrden>[]>([]);
  const [fichaSeleccionada, setFichaSeleccionada] = useState<{
    id: string;
    nombre: string;
  } | null>(null);

  const cerrarFicha = useCallback(() => setFichaSeleccionada(null), []);
  const refrescarTabla = useCallback(() => router.refresh(), [router]);

  const opcionesPromocion = useMemo(
    () => contarOpciones(filas.map((f) => f.promocion), true),
    [filas],
  );
  const opcionesPrograma = useMemo(
    () =>
      contarOpciones(
        filas.map((f) => f.programa || 'Sin programa registrado'),
      ),
    [filas],
  );
  const opcionesMunicipio = useMemo(
    () => contarOpciones(filas.map((f) => f.municipio)),
    [filas],
  );
  const opcionesIngles = useMemo(
    () => contarOpciones(filas.map((f) => f.nivelIngles)),
    [filas],
  );
  const opcionesDependencia = useMemo(
    () => contarOpciones(filas.map((f) => f.dependenciaActiva)),
    [filas],
  );
  const opcionesCuenta = useMemo(
    () => contarOpciones(filas.map((f) => (f.activo ? 'Activo' : 'Inactivo'))),
    [filas],
  );
  const opcionesProgreso = useMemo(
    () => contarOpciones(filas.map(categoriaProgreso)),
    [filas],
  );

  const chipsActivos = useMemo(() => {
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
    if (selProgresos.length > 0) {
      chips.push({
        clave: 'progreso',
        texto: `Avance: ${selProgresos.join(', ')}`,
        limpiar: () => setSelProgresos([]),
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
    if (selMunicipios.length > 0) {
      chips.push({
        clave: 'municipio',
        texto: `Municipio: ${selMunicipios.join(', ')}`,
        limpiar: () => setSelMunicipios([]),
      });
    }
    if (selIngles.length > 0) {
      chips.push({
        clave: 'ingles',
        texto: `Inglés: ${selIngles.join(', ')}`,
        limpiar: () => setSelIngles([]),
      });
    }
    return chips;
  }, [
    selPromociones,
    selCuentas,
    selProgramas,
    selMunicipios,
    selIngles,
    selProgresos,
    selDependencias,
  ]);

  const hayFiltrosActivos =
    busqueda.trim() !== '' || chipsActivos.length > 0 || criteriosOrden.length > 0;

  function limpiarTodo() {
    setBusqueda('');
    setSelPromociones([]);
    setSelProgramas([]);
    setSelMunicipios([]);
    setSelIngles([]);
    setSelDependencias([]);
    setSelCuentas([]);
    setSelProgresos([]);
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
      onOrdenar: (d: DireccionOrden) => ordenar(col, d),
      onQuitarOrden: () => quitarOrden(col),
    };
  };

  const filasFiltradasYOrdenadas = useMemo(() => {
    const q = busqueda.trim().toLowerCase();

    const filtradas = filas.filter((f) => {
      if (q) {
        const coincide =
          f.nombre.toLowerCase().includes(q) ||
          f.email.toLowerCase().includes(q) ||
          f.documento.toLowerCase().includes(q) ||
          f.programa.toLowerCase().includes(q) ||
          f.promocion.toLowerCase().includes(q) ||
          f.municipio.toLowerCase().includes(q) ||
          f.nivelIngles.toLowerCase().includes(q) ||
          f.dependenciaActiva.toLowerCase().includes(q);
        if (!coincide) return false;
      }

      if (selPromociones.length > 0 && !selPromociones.includes(f.promocion)) {
        return false;
      }
      const prog = f.programa || 'Sin programa registrado';
      if (selProgramas.length > 0 && !selProgramas.includes(prog)) {
        return false;
      }
      if (selMunicipios.length > 0 && !selMunicipios.includes(f.municipio)) {
        return false;
      }
      if (selIngles.length > 0 && !selIngles.includes(f.nivelIngles)) {
        return false;
      }
      if (
        selDependencias.length > 0 &&
        !selDependencias.includes(f.dependenciaActiva)
      ) {
        return false;
      }
      const estadoCuenta = f.activo ? 'Activo' : 'Inactivo';
      if (selCuentas.length > 0 && !selCuentas.includes(estadoCuenta)) {
        return false;
      }
      if (
        selProgresos.length > 0 &&
        !selProgresos.includes(categoriaProgreso(f))
      ) {
        return false;
      }

      return true;
    });

    return ordenarPorCriterios(
      filtradas,
      criteriosOrden,
      (a, b, col, dir) => {
        const factor = dir === 'asc' ? 1 : -1;
        switch (col) {
          case 'horasLlevadas':
            return (a.horasLlevadas - b.horasLlevadas) * factor;
          case 'documento':
            return compararTextoONulo(a.documento, b.documento, true, dir);
          case 'promocion':
            return compararTextoONulo(a.promocion, b.promocion, true, dir);
          case 'programa':
            return compararTextoONulo(a.programa || null, b.programa || null, false, dir);
          case 'municipio':
            return compararTextoONulo(a.municipio, b.municipio, false, dir);
          case 'nivelIngles':
            return compararTextoONulo(a.nivelIngles, b.nivelIngles, false, dir);
          case 'dependenciaActiva':
            return compararTextoONulo(a.dependenciaActiva, b.dependenciaActiva, false, dir);
          case 'nombre':
            return compararTextoONulo(a.nombre, b.nombre, false, dir);
        }
      },
      (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    );
  }, [
    filas,
    busqueda,
    selPromociones,
    selProgramas,
    selMunicipios,
    selIngles,
    selDependencias,
    selCuentas,
    selProgresos,
    criteriosOrden,
  ]);

  return (
    <div className="space-y-3">
      {/* Barra superior compacta: buscador global + contador + chips de filtros activos */}
      <div className="rounded-xl bg-white p-3.5 shadow-sm border border-[#CCCCCC]/70 space-y-2.5">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[240px]">
            <Search className="h-4 w-4 text-[#595959] absolute left-3.5 top-2.5" />
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar becario por nombre, correo, documento, programa o promoción..."
              className="w-full rounded-lg border border-[#CCCCCC] pl-10 pr-4 py-2 text-sm focus:border-[#A3161A] focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 text-xs font-bold text-[#595959]">
            <Filter className="h-3.5 w-3.5 text-[#A3161A]" />
            <span>
              Mostrando{' '}
              <strong className="text-[#262626]">
                {filasFiltradasYOrdenadas.length}
              </strong>{' '}
              de <strong className="text-[#262626]">{filas.length}</strong> becarios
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

        {(chipsActivos.length > 0 || criteriosOrden.length > 0) && (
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
                      {idx + 1}. {ETIQUETA_COLUMNA_ORDEN[c.col]} {c.dir === 'asc' ? '↑' : '↓'}
                    </span>
                    <button
                      type="button"
                      onClick={() => quitarOrden(c.col)}
                      aria-label={`Quitar orden ${ETIQUETA_COLUMNA_ORDEN[c.col]}`}
                      className="rounded-full p-0.5 hover:bg-[#A3161A] hover:text-white cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              </>
            )}
            {chipsActivos.length > 0 && (
              <>
                <span className="text-[11px] font-bold text-[#595959] mr-1 ml-1">
                  Filtros activos:
                </span>
                {chipsActivos.map((c) => (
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

      {/* Tabla CRM con autofiltros estilo Excel en cada encabezado */}
      <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70">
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
                  titulo="Municipio"
                  {...propsOrden('municipio')}
                  opciones={opcionesMunicipio}
                  seleccionados={selMunicipios}
                  onAplicarFiltro={setSelMunicipios}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Inglés"
                  {...propsOrden('nivelIngles')}
                  opciones={opcionesIngles}
                  seleccionados={selIngles}
                  onAplicarFiltro={setSelIngles}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Horas de Servicio Social"
                  numerico
                  {...propsOrden('horasLlevadas')}
                  opciones={opcionesProgreso}
                  seleccionados={selProgresos}
                  onAplicarFiltro={setSelProgresos}
                />
              </th>
              <th className="p-2.5">
                <FiltroColumnaExcel
                  titulo="Dependencia"
                  {...propsOrden('dependenciaActiva')}
                  opciones={opcionesDependencia}
                  seleccionados={selDependencias}
                  onAplicarFiltro={setSelDependencias}
                  alinearDerecha
                />
              </th>
              <th className="p-2.5 text-right text-xs font-bold uppercase text-[#595959]">
                Acciones
              </th>
            </tr>
          </thead>
          <tbody>
            {filasFiltradasYOrdenadas.map((b) => (
              <tr
                key={b.id}
                className={`border-t border-[#CCCCCC]/50 transition-colors ${
                  !b.activo
                    ? 'bg-neutral-100/90 border-l-4 border-l-neutral-400 hover:bg-neutral-100'
                    : 'hover:bg-[#F7F7F7]/50'
                }`}
              >
                <td className={`p-3.5 font-semibold text-[#595959] whitespace-nowrap ${!b.activo ? 'opacity-65' : ''}`}>
                  {b.promocion}
                </td>
                <td className={`p-3.5 font-mono font-bold ${!b.activo ? 'opacity-65' : ''}`}>{b.documento}</td>
                <td className={`p-3.5 ${!b.activo ? 'opacity-75' : ''}`}>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className={`font-bold ${!b.activo ? 'text-[#595959] line-through' : 'text-[#262626]'}`}>
                      {b.nombre}
                    </p>
                    {!b.activo && (
                      <span className="rounded-md border border-neutral-300 bg-neutral-200 px-2 py-0.5 text-[10px] font-semibold text-neutral-700">
                        Desvinculado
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
                <td className={`p-3.5 ${!b.activo ? 'opacity-65' : ''}`}>
                  <p className="font-medium flex items-center gap-1.5">
                    <GraduationCap className="h-4 w-4 shrink-0 text-[#A3161A]" />
                    <span>{b.programa || 'Sin programa registrado'}</span>
                  </p>
                </td>
                <td className={`p-3.5 text-xs text-[#595959] whitespace-nowrap ${!b.activo ? 'opacity-65' : ''}`}>
                  {b.municipio}
                </td>
                <td className={`p-3.5 text-xs font-bold text-[#262626] whitespace-nowrap ${!b.activo ? 'opacity-65' : ''}`}>
                  {b.nivelIngles}
                </td>
                <td className={`p-3.5 ${!b.activo ? 'opacity-65' : ''}`}>
                  <SelectorHorasMeta
                    becarioId={b.id}
                    horasLlevadas={b.horasLlevadas}
                    horasRequeridas={b.horasRequeridas}
                  />
                </td>
                <td className={`p-3.5 text-xs ${!b.activo ? 'opacity-65' : ''}`}>
                  <span
                    className={`inline-flex rounded-md px-2 py-1 font-medium ${
                      b.dependenciaActiva === 'Sin asignar'
                        ? 'bg-[#F0F0F0] text-[#595959]'
                        : 'bg-[#FFF5F5] text-[#A3161A] border border-[#A3161A]/20'
                    }`}
                  >
                    {b.dependenciaActiva}
                  </span>
                </td>
                <td className="p-3.5 text-right whitespace-nowrap">
                  <div className="flex items-center justify-end gap-2">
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
                        municipio: b.municipioRaw,
                        nivelIngles: b.nivelInglesRaw,
                        telefono: b.telefono,
                        horasRequeridas: b.horasRequeridas,
                        activo: b.activo,
                        motivoDesactivacion: b.motivoDesactivacion,
                        desactivadoEn: b.desactivadoEn,
                      }}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setFichaSeleccionada({ id: b.id, nombre: b.nombre })
                      }
                      className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] whitespace-nowrap cursor-pointer"
                    >
                      <Eye className="h-3.5 w-3.5" />
                      Ver ficha
                    </button>
                  </div>
                </td>
              </tr>
            ))}

            {filasFiltradasYOrdenadas.length === 0 && (
              <tr>
                <td colSpan={9} className="p-8 text-center text-sm text-[#595959]">
                  No hay becarios que coincidan con los filtros seleccionados.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <ModalFichaBecario
        becarioId={fichaSeleccionada?.id ?? null}
        becarioNombre={fichaSeleccionada?.nombre}
        onCerrar={cerrarFicha}
        onActualizado={refrescarTabla}
      />
    </div>
  );
}

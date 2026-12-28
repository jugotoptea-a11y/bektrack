'use client';
import { useMemo, useState } from 'react';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import type { ItemCalendario } from '@/components/calendario/types';
import { DIAS_SEMANA, MESES, hoyBogotaYmd, parseYmd, formatYmd, addDaysYmd, grillaCalendario } from '@/components/calendario/fechas';
import {
  ModalEditarEvento,
  type OpcionesConvocatoria,
} from './ModalEditarEvento';
import { ModalDetalleEvento } from './ModalDetalleEvento';

function badgeClase(item: ItemCalendario): string {
  if (item.tipo === 'PROYECTO') return 'bg-blue-100 text-blue-800 border-blue-300 hover:bg-blue-200';
  if (item.tipo === 'STAFF') {
    return 'bg-[#078930]/15 text-[#078930] border-[#078930]/30 hover:bg-[#078930]/25';
  }
  if (item.estado === 'CANCELADA') {
    return 'bg-[#EAEAEA] text-[#595959] border-[#CCCCCC] line-through';
  }
  return 'bg-[#A3161A]/10 text-[#A3161A] border-[#A3161A]/30 hover:bg-[#A3161A]/20';
}

export function CalendarioEventos({
  items,
  esAdmin,
  opcionesConvocatoria,
  esDependencia = false,
}: {
  items: ItemCalendario[];
  esAdmin: boolean;
  opcionesConvocatoria?: OpcionesConvocatoria;
  esDependencia?: boolean;
}) {
  const hoy = useMemo(() => hoyBogotaYmd(), []);
  const [vista, setVista] = useState<'MES' | 'SEMANA'>('MES');
  const [ancla, setAncla] = useState<string>(hoy);
  const [filtroTipo, setFiltroTipo] = useState<'TODOS' | 'EVENTO' | 'STAFF' | 'PROYECTO'>('TODOS');
  const [seleccionado, setSeleccionado] = useState<ItemCalendario | null>(null);
  const [editando, setEditando] = useState<ItemCalendario | null>(null);

  const itemsFiltrados = useMemo(
    () =>
      items.filter((i) => (filtroTipo === 'TODOS' ? true : i.tipo === filtroTipo)),
    [items, filtroTipo],
  );

  const porDia = useMemo(() => {
    const mapa = new Map<string, ItemCalendario[]>();
    for (const item of itemsFiltrados) {
      const lista = mapa.get(item.fechaIso) ?? [];
      lista.push(item);
      mapa.set(item.fechaIso, lista);
    }
    return mapa;
  }, [itemsFiltrados]);

  const { y: anclaY, m: anclaM } = parseYmd(ancla);

  const diasGrilla = useMemo(() => grillaCalendario(ancla, vista), [ancla, vista]);

  const mover = (dir: -1 | 1) => {
    if (vista === 'SEMANA') {
      setAncla((prev) => addDaysYmd(prev, dir * 7));
    } else {
      const dt = new Date(Date.UTC(anclaY, anclaM - 1 + dir, 1));
      setAncla(formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, 1));
    }
  };

  const tituloPeriodo =
    vista === 'MES'
      ? `${MESES[anclaM - 1]} ${anclaY}`
      : `Semana del ${diasGrilla[0]?.ymd} al ${diasGrilla[6]?.ymd}`;

  const itemsVisiblesEnPeriodo = useMemo(() => {
    const setDias = new Set(diasGrilla.filter((d) => d.enMesActual).map((d) => d.ymd));
    return itemsFiltrados.filter((i) => setDias.has(i.fechaIso));
  }, [diasGrilla, itemsFiltrados]);

  return (
    <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-4">
      {/* Cabecera y controles */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <CalendarIcon className="h-5 w-5 text-[#A3161A]" />
          <h2 className="text-base font-extrabold text-[#262626]">
            {esDependencia ? 'Calendario de Staff' : 'Calendario de Reuniones, Staff y Proyectos'}
          </h2>
          <span className="rounded-full bg-[#F7F7F7] border border-[#CCCCCC]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#595959]">
            {itemsVisiblesEnPeriodo.length} en este periodo
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filtro tipo */}
          <div className="inline-flex rounded-lg border border-[#CCCCCC] bg-[#F7F7F7] p-0.5 text-xs font-bold">
            {((esDependencia ? ['TODOS', 'STAFF'] : ['TODOS', 'EVENTO', 'STAFF', 'PROYECTO']) as ('TODOS' | 'EVENTO' | 'STAFF' | 'PROYECTO')[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setFiltroTipo(t)}
                className={`rounded-md px-2.5 py-1 transition-colors cursor-pointer ${
                  filtroTipo === t
                    ? 'bg-white text-[#A3161A] shadow-xs'
                    : 'text-[#595959] hover:text-[#262626]'
                }`}
              >
                {t === 'TODOS' ? 'Todo' : t === 'EVENTO' ? 'Reuniones' : t === 'PROYECTO' ? 'Proyectos' : 'Staff'}
              </button>
            ))}
          </div>

          {/* Toggle vista */}
          <div className="inline-flex rounded-lg border border-[#CCCCCC] bg-[#F7F7F7] p-0.5 text-xs font-bold">
            <button
              type="button"
              onClick={() => setVista('MES')}
              className={`rounded-md px-2.5 py-1 cursor-pointer ${
                vista === 'MES'
                  ? 'bg-[#A3161A] text-white'
                  : 'text-[#595959] hover:text-[#262626]'
              }`}
            >
              Mes
            </button>
            <button
              type="button"
              onClick={() => setVista('SEMANA')}
              className={`rounded-md px-2.5 py-1 cursor-pointer ${
                vista === 'SEMANA'
                  ? 'bg-[#A3161A] text-white'
                  : 'text-[#595959] hover:text-[#262626]'
              }`}
            >
              Semana
            </button>
          </div>
        </div>
      </div>

      {/* Navegación + leyenda */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#CCCCCC]/50 pb-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => mover(-1)}
            aria-label="Periodo anterior"
            className="rounded-lg border border-[#CCCCCC] p-1.5 text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setAncla(hoy)}
            className="rounded-lg border border-[#CCCCCC] px-3 py-1 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
          >
            Hoy
          </button>
          <button
            type="button"
            onClick={() => mover(1)}
            aria-label="Periodo siguiente"
            className="rounded-lg border border-[#CCCCCC] p-1.5 text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <span className="ml-2 text-sm font-extrabold text-[#262626]">
            {tituloPeriodo}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold text-[#595959]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#A3161A]" />
            Reunión / Evento
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#078930]" />
            Apoyo Staff
          </span>
          {!esDependencia && <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-blue-600" />Proyecto</span>}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-[#A5A5A5]" />
            Cancelada
          </span>
        </div>
      </div>

      {/* Grilla escritorio */}
      <div className="hidden md:block">
        <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-bold uppercase text-[#595959] mb-1">
          {DIAS_SEMANA.map((d) => (
            <div key={d} className="py-1">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1">
          {diasGrilla.map(({ ymd, enMesActual }) => {
            const lista = porDia.get(ymd) ?? [];
            const { d } = parseYmd(ymd);
            const esHoy = ymd === hoy;
            const visibles = vista === 'SEMANA' ? lista : lista.slice(0, 3);
            const ocultos = lista.length - visibles.length;

            return (
              <div
                key={ymd}
                className={`rounded-lg border p-1.5 transition-colors ${
                  vista === 'SEMANA' ? 'min-h-40' : 'min-h-24'
                } ${
                  esHoy
                    ? 'border-[#A3161A] bg-[#A3161A]/[0.03]'
                    : enMesActual
                      ? 'border-[#CCCCCC]/60 bg-white'
                      : 'border-[#CCCCCC]/30 bg-[#F7F7F7]/60 text-[#A5A5A5]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span
                    className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
                      esHoy ? 'bg-[#A3161A] text-white' : 'text-[#262626]'
                    }`}
                  >
                    {d}
                  </span>
                </div>
                <div className="space-y-1">
                  {visibles.map((item) => (
                    <button
                      key={`${item.tipo}-${item.id}`}
                      type="button"
                      onClick={() => setSeleccionado(item)}
                      className={`w-full truncate rounded border px-1.5 py-0.5 text-left text-[11px] font-semibold cursor-pointer ${badgeClase(item)}`}
                      title={`${item.titulo}${item.dependencia ? ` — ${item.dependencia.nombre}` : ''}`}
                    >
                      {item.horaInicio ? `${item.horaInicio} ` : ''}
                      {item.titulo}
                      {item.tipo === 'STAFF' && item.dependencia
                        ? ` · ${item.dependencia.nombre}`
                        : ''}
                    </button>
                  ))}
                  {ocultos > 0 && (
                    <button
                      type="button"
                      onClick={() => setSeleccionado(lista[3] ?? lista[0])}
                      className="w-full text-left px-1 text-[10px] font-bold text-[#595959] hover:text-[#A3161A] cursor-pointer"
                    >
                      +{ocultos} más
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Lista móvil */}
      <div className="md:hidden space-y-2">
        {itemsVisiblesEnPeriodo.length === 0 ? (
          <p className="text-sm text-[#595959] text-center py-4">
            No hay reuniones ni apoyos Staff en este periodo.
          </p>
        ) : (
          itemsVisiblesEnPeriodo.map((item) => (
            <button
              key={`${item.tipo}-${item.id}`}
              type="button"
              onClick={() => setSeleccionado(item)}
              className={`w-full rounded-lg border p-3 text-left space-y-1 cursor-pointer ${badgeClase(item)}`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold">{item.titulo}</span>
                <span className="text-[10px] font-bold uppercase">
                  {item.tipo === 'STAFF' ? 'Staff' : item.tipo === 'PROYECTO' ? 'Proyecto' : 'Reunión'}
                </span>
              </div>
              <p className="text-[11px]">
                {item.fechaIso}
                {item.horaInicio ? ` · ${item.horaInicio}` : ''}
                {item.horaFin ? ` - ${item.horaFin}` : ''}
              </p>
              {item.tipo === 'STAFF' && item.dependencia && (
                <p className="text-[11px] font-bold">
                  Dependencia: {item.dependencia.nombre}
                </p>
              )}
            </button>
          ))
        )}
      </div>

      {/* Modal de detalle */}
      {seleccionado && (
        <ModalDetalleEvento
          seleccionado={seleccionado}
          esAdmin={esAdmin}
          esDependencia={esDependencia}
          puedeEditar={Boolean(opcionesConvocatoria)}
          onCerrar={() => setSeleccionado(null)}
          onEditar={(item) => {
            setEditando(item);
            setSeleccionado(null);
          }}
        />
      )}

      {/* Modal de edición desde el calendario */}
      {editando && opcionesConvocatoria && (
        <ModalEditarEvento
          evento={editando}
          opciones={opcionesConvocatoria}
          onClose={() => setEditando(null)}
        />
      )}
    </div>
  );
}

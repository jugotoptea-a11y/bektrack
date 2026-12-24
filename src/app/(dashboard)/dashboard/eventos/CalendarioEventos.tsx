'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Pencil,
  QrCode,
  Users,
  X,
} from 'lucide-react';
import type { ItemCalendario } from '@/modules/asistencia/queries';
import {
  ModalEditarEvento,
  type OpcionesConvocatoria,
} from './ModalEditarEvento';

const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const MESES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

function hoyBogotaYmd(): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const y = partes.find((p) => p.type === 'year')?.value ?? '2026';
  const m = partes.find((p) => p.type === 'month')?.value ?? '01';
  const d = partes.find((p) => p.type === 'day')?.value ?? '01';
  return `${y}-${m}-${d}`;
}

function parseYmd(ymd: string): { y: number; m: number; d: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y: y || 2026, m: m || 1, d: d || 1 };
}

function formatYmd(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function addDaysYmd(ymd: string, delta: number): string {
  const { y, m, d } = parseYmd(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function dayOfWeekYmd(ymd: string): number {
  const { y, m, d } = parseYmd(ymd);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

function labelFechaLarga(ymd: string): string {
  const { y, m, d } = parseYmd(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt.toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

function badgeClase(item: ItemCalendario): string {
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
}: {
  items: ItemCalendario[];
  esAdmin: boolean;
  opcionesConvocatoria?: OpcionesConvocatoria;
}) {
  const hoy = useMemo(() => hoyBogotaYmd(), []);
  const [vista, setVista] = useState<'MES' | 'SEMANA'>('MES');
  const [ancla, setAncla] = useState<string>(hoy);
  const [filtroTipo, setFiltroTipo] = useState<'TODOS' | 'EVENTO' | 'STAFF'>('TODOS');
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

  const diasGrilla = useMemo(() => {
    if (vista === 'SEMANA') {
      const dow = dayOfWeekYmd(ancla);
      const inicioSemana = addDaysYmd(ancla, -dow);
      return Array.from({ length: 7 }, (_, i) => ({
        ymd: addDaysYmd(inicioSemana, i),
        enMesActual: true,
      }));
    }
    const primeroMes = formatYmd(anclaY, anclaM, 1);
    const offset = dayOfWeekYmd(primeroMes);
    const diasEnMes = new Date(Date.UTC(anclaY, anclaM, 0)).getUTCDate();
    const totalCeldas = Math.ceil((offset + diasEnMes) / 7) * 7;
    const inicioGrilla = addDaysYmd(primeroMes, -offset);
    return Array.from({ length: totalCeldas }, (_, i) => {
      const ymd = addDaysYmd(inicioGrilla, i);
      const { m } = parseYmd(ymd);
      return { ymd, enMesActual: m === anclaM };
    });
  }, [vista, ancla, anclaY, anclaM]);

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
            Calendario de Reuniones y Apoyos Staff
          </h2>
          <span className="rounded-full bg-[#F7F7F7] border border-[#CCCCCC]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#595959]">
            {itemsVisiblesEnPeriodo.length} en este periodo
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Filtro tipo */}
          <div className="inline-flex rounded-lg border border-[#CCCCCC] bg-[#F7F7F7] p-0.5 text-xs font-bold">
            {(['TODOS', 'EVENTO', 'STAFF'] as const).map((t) => (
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
                {t === 'TODOS' ? 'Todo' : t === 'EVENTO' ? 'Reuniones' : 'Staff'}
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
                  {item.tipo === 'STAFF' ? 'Staff' : 'Reunión'}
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
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setSeleccionado(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-[#CCCCCC]/70 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                      seleccionado.tipo === 'STAFF'
                        ? 'bg-[#078930]/15 text-[#078930]'
                        : seleccionado.estado === 'CANCELADA'
                          ? 'bg-[#EAEAEA] text-[#595959]'
                          : 'bg-[#A3161A]/15 text-[#A3161A]'
                    }`}
                  >
                    {seleccionado.tipo === 'STAFF'
                      ? `Apoyo Staff${seleccionado.jornadaOrden ? ` · Jornada ${seleccionado.jornadaOrden}` : ''}`
                      : seleccionado.estado === 'CANCELADA'
                        ? 'Reunión CANCELADA'
                        : 'Reunión / Evento'}
                  </span>
                </div>
                <h3 className="text-lg font-extrabold text-[#262626]">
                  {seleccionado.titulo}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSeleccionado(null)}
                aria-label="Cerrar detalle"
                className="rounded-lg p-1.5 text-[#595959] hover:bg-[#F7F7F7] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2 text-sm text-[#262626]">
              <p className="flex items-center gap-2">
                <CalendarIcon className="h-4 w-4 text-[#A3161A]" />
                <span className="capitalize">
                  {labelFechaLarga(seleccionado.fechaIso)}
                </span>
              </p>
              {(seleccionado.horaInicio || seleccionado.horaFin) && (
                <p className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-[#A3161A]" />
                  <span>
                    {seleccionado.horaInicio || 'Sin hora inicio'}
                    {seleccionado.horaFin ? ` — ${seleccionado.horaFin}` : ''}
                  </span>
                </p>
              )}
              {seleccionado.lugar && (
                <p className="flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-[#A3161A]" />
                  <span>{seleccionado.lugar}</span>
                </p>
              )}
              {seleccionado.tipo === 'STAFF' && seleccionado.dependencia && (
                <div className="rounded-xl bg-[#078930]/[0.06] border border-[#078930]/25 p-3 space-y-1">
                  <p className="flex items-center gap-2 text-xs font-extrabold text-[#078930]">
                    <Building2 className="h-4 w-4" />
                    <span>Dependencia: {seleccionado.dependencia.nombre}</span>
                  </p>
                  <p className="text-xs text-[#595959]">
                    Responsable: {seleccionado.dependencia.responsable}
                    {seleccionado.dependencia.email
                      ? ` · ${seleccionado.dependencia.email}`
                      : ''}
                  </p>
                </div>
              )}
              {seleccionado.criterioConvocatoria && (
                <p className="flex items-center gap-2 text-xs text-[#595959]">
                  <Users className="h-4 w-4 text-[#A3161A]" />
                  <span>Convocatoria: {seleccionado.criterioConvocatoria}</span>
                </p>
              )}
              {seleccionado.notas && (
                <p className="rounded-lg bg-[#F7F7F7] p-3 text-xs text-[#595959]">
                  {seleccionado.notas}
                </p>
              )}
            </div>

            <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#CCCCCC]/50">
              {seleccionado.tipo === 'STAFF' && !esAdmin && (
                <Link
                  href="/dashboard/apoyos-staff"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90"
                >
                  Ver mis Apoyos Staff
                </Link>
              )}
              {seleccionado.tipo === 'STAFF' && esAdmin && (
                <Link
                  href={`/dashboard/solicitudes-staff/jornadas/${seleccionado.id}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90"
                >
                  Gestionar asistencia de la jornada
                </Link>
              )}
              {seleccionado.tipo === 'EVENTO' && esAdmin && (
                <>
                  <Link
                    href={`/dashboard/eventos/${seleccionado.id}/escanear`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7A1013]"
                  >
                    <QrCode className="h-4 w-4" />
                    <span>Escanear QR</span>
                  </Link>
                  {opcionesConvocatoria && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditando(seleccionado);
                        setSeleccionado(null);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                      <span>Editar</span>
                    </button>
                  )}
                </>
              )}
              <button
                type="button"
                onClick={() => setSeleccionado(null)}
                className="rounded-lg border border-[#CCCCCC] px-3.5 py-2 text-xs font-bold text-[#595959] hover:text-[#262626] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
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

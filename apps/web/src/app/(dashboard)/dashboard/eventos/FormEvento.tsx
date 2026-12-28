'use client';
import { useActionState, useMemo, useState } from 'react';
import { CalendarPlus, Users } from 'lucide-react';
import { crearEventoUnificado } from '@/modules/asistencia/actions';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';
import type { OpcionesConvocatoria } from './ModalEditarEvento';

export function FormEvento({ opciones }: { opciones: OpcionesConvocatoria }) {
  const [mensaje, accion, cargando] = useActionState(crearEventoUnificado, undefined);
  const [tipo, setTipo] = useState<'GENERAL' | 'PROMOCION' | 'PROGRAMA' | 'MUNICIPIO' | 'MANUAL'>(
    'GENERAL',
  );
  const [filtroValor, setFiltroValor] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [manuales, setManuales] = useState<string[]>([]);

  const becariosFiltrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return opciones.becarios.slice(0, 40);
    return opciones.becarios
      .filter(
        (b) =>
          b.nombre.toLowerCase().includes(q) ||
          b.documento.includes(q) ||
          b.programa.toLowerCase().includes(q),
      )
      .slice(0, 40);
  }, [busqueda, opciones.becarios]);

  const toggleManual = (id: string) => {
    setManuales((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  return (
    <form
      action={accion}
      className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-6"
    >
      <input type="hidden" name="tipoConvocatoria" value={tipo} />
      <input type="hidden" name="filtroValor" value={filtroValor} />
      <input type="hidden" name="becariosManuales" value={manuales.join(',')} />

      <div className="md:col-span-6 flex items-center gap-2">
        <CalendarPlus className="h-5 w-5 text-[#A3161A]" />
        <h2 className="text-base font-bold text-[#262626]">
          Crear nueva reunión / evento institucional
        </h2>
      </div>

      <input
        name="nombre"
        placeholder="Nombre del evento o reunión"
        required
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-2 focus:border-[#A3161A] focus:outline-none"
      />
      <input
        name="fecha"
        type="date"
        required
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
      />
      <input
        name="horaInicio"
        type="time"
        aria-label="Hora de inicio"
        title="Hora de inicio"
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
      />
      <input
        name="horaFin"
        type="time"
        aria-label="Hora de fin"
        title="Hora de fin"
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
      />
      <input
        name="lugar"
        placeholder="Ubicación (ej. Auditorio...)"
        required
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
      />

      <input
        name="notas"
        placeholder="Notas / detalles (opcional)"
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-4 focus:border-[#A3161A] focus:outline-none"
      />
      <button
        disabled={cargando}
        className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] cursor-pointer disabled:opacity-50 md:col-span-2"
      >
        {cargando ? 'Creando...' : 'Crear reunión + QR'}
      </button>

      {/* Selector de audiencia congelada */}
      <div className="md:col-span-6 rounded-xl bg-[#F7F7F7] border border-[#CCCCCC]/70 p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#262626]">
            <Users className="h-4 w-4 text-[#A3161A]" />
            Convocatoria (lista congelada al guardar)
          </span>
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['GENERAL', 'General (todos)'],
                ['PROMOCION', 'Promoción'],
                ['PROGRAMA', 'Carrera'],
                ['MUNICIPIO', 'Municipio'],
                ['MANUAL', 'Manual'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setTipo(val);
                  setFiltroValor('');
                }}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold cursor-pointer ${
                  tipo === val
                    ? 'border-[#A3161A] bg-[#A3161A] text-white'
                    : 'border-[#CCCCCC] bg-white text-[#595959] hover:text-[#262626]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {tipo === 'PROMOCION' && (
          <div className="flex flex-wrap gap-1.5">
            {opciones.promociones.length === 0 ? (
              <p className="text-xs text-[#595959]">No hay promociones registradas.</p>
            ) : (
              opciones.promociones.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setFiltroValor(p)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    filtroValor === p
                      ? 'border-[#A3161A] bg-[#A3161A]/10 text-[#A3161A]'
                      : 'border-[#CCCCCC] bg-white text-[#595959]'
                  }`}
                >
                  {p}
                </button>
              ))
            )}
          </div>
        )}

        {tipo === 'PROGRAMA' && (
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            {opciones.programas.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setFiltroValor(p)}
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                  filtroValor === p
                    ? 'border-[#A3161A] bg-[#A3161A]/10 text-[#A3161A]'
                    : 'border-[#CCCCCC] bg-white text-[#595959]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        )}

        {tipo === 'MUNICIPIO' && (
          <div className="flex flex-wrap gap-1.5 max-h-28 overflow-y-auto">
            {opciones.municipios.length === 0 ? (
              <p className="text-xs text-[#595959]">
                Aún no hay municipios registrados en el CRM.
              </p>
            ) : (
              opciones.municipios.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setFiltroValor(m)}
                  className={`rounded-full border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    filtroValor === m
                      ? 'border-[#A3161A] bg-[#A3161A]/10 text-[#A3161A]'
                      : 'border-[#CCCCCC] bg-white text-[#595959]'
                  }`}
                >
                  {m}
                </button>
              ))
            )}
          </div>
        )}

        {tipo === 'MANUAL' && (
          <div className="space-y-2">
            <input
              type="text"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar becario por nombre, documento o carrera..."
              className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2 text-xs focus:border-[#A3161A] focus:outline-none"
            />
            <p className="text-[11px] font-bold text-[#A3161A]">
              Seleccionados: {manuales.length}
            </p>
            <div className="max-h-36 overflow-y-auto rounded-lg border border-[#CCCCCC]/70 bg-white divide-y divide-[#CCCCCC]/40">
              {becariosFiltrados.map((b) => (
                <label
                  key={b.id}
                  className="flex items-center gap-2 p-2 text-xs hover:bg-[#F7F7F7] cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={manuales.includes(b.id)}
                    onChange={() => toggleManual(b.id)}
                    className="accent-[#A3161A]"
                  />
                  <span className="font-semibold text-[#262626]">{b.nombre}</span>
                  <span className="text-[#595959]">
                    · {b.documento} ({b.programa})
                  </span>
                </label>
              ))}
            </div>
          </div>
        )}
      </div>

      <EstadoMensaje mensaje={mensaje} className="md:col-span-6" />
    </form>
  );
}

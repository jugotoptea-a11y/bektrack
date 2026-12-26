'use client';
import { useActionState, useEffect, useMemo, useState } from 'react';
import { Pencil, X } from 'lucide-react';
import { editarEvento } from '@/modules/asistencia/actions';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';
import type { ItemCalendario } from '@/modules/asistencia/queries';

export interface OpcionesConvocatoria {
  promociones: string[];
  programas: string[];
  municipios: string[];
  becarios: { id: string; nombre: string; documento: string; programa: string }[];
}

export function ModalEditarEvento({
  evento,
  opciones,
  onClose,
}: {
  evento: ItemCalendario;
  opciones: OpcionesConvocatoria;
  onClose: () => void;
}) {
  const [mensaje, accion, cargando] = useActionState(editarEvento, undefined);
  const [redefinirAudiencia, setRedefinirAudiencia] = useState(false);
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

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-editar-evento-titulo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <form
        action={accion}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white p-6 shadow-xl border border-[#CCCCCC]/70 space-y-4"
      >
        <input type="hidden" name="id" value={evento.id} />
        <input
          type="hidden"
          name="actualizarConvocados"
          value={redefinirAudiencia ? '1' : '0'}
        />
        <input type="hidden" name="becariosManuales" value={manuales.join(',')} />

        <div className="flex items-center justify-between border-b border-[#CCCCCC]/50 pb-3">
          <div className="flex items-center gap-2">
            <Pencil className="h-5 w-5 text-[#A3161A]" aria-hidden="true" />
            <h3 id="modal-editar-evento-titulo" className="text-base font-extrabold text-[#262626]">
              Editar reunión / evento
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1.5 text-[#595959] hover:bg-[#F7F7F7] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid gap-3 md:grid-cols-2">
          <label className="space-y-1 text-xs font-bold text-[#595959] md:col-span-2">
            <span>Nombre</span>
            <input
              name="nombre"
              defaultValue={evento.titulo}
              required
              className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs font-bold text-[#595959]">
            <span>Fecha</span>
            <input
              name="fecha"
              type="date"
              defaultValue={evento.fechaIso}
              required
              className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs font-bold text-[#595959]">
            <span>Ubicación</span>
            <input
              name="lugar"
              defaultValue={evento.lugar ?? ''}
              required
              className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs font-bold text-[#595959]">
            <span>Hora inicio</span>
            <input
              name="horaInicio"
              type="time"
              defaultValue={evento.horaInicio}
              className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs font-bold text-[#595959]">
            <span>Hora fin</span>
            <input
              name="horaFin"
              type="time"
              defaultValue={evento.horaFin}
              className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-xs font-bold text-[#595959] md:col-span-2">
            <span>Notas (opcional)</span>
            <input
              name="notas"
              defaultValue={evento.notas ?? ''}
              className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
        </div>

        {/* Opción para reemplazar la lista congelada de convocados */}
        <div className="rounded-xl bg-[#F7F7F7] border border-[#CCCCCC]/70 p-3.5 space-y-3">
          <label className="flex items-center gap-2 text-xs font-bold text-[#262626] cursor-pointer">
            <input
              type="checkbox"
              checked={redefinirAudiencia}
              onChange={(e) => setRedefinirAudiencia(e.target.checked)}
              className="accent-[#A3161A]"
            />
            <span>
              Reemplazar lista congelada de convocados
              {evento.criterioConvocatoria
                ? ` (actual: ${evento.criterioConvocatoria})`
                : ''}
            </span>
          </label>

          {redefinirAudiencia && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['GENERAL', 'General (todos)'],
                    ['PROMOCION', 'Por promoción'],
                    ['PROGRAMA', 'Por carrera'],
                    ['MUNICIPIO', 'Por municipio'],
                    ['MANUAL', 'Selección manual'],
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
                        : 'border-[#CCCCCC] bg-white text-[#595959]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <input type="hidden" name="tipoConvocatoria" value={tipo} />
              <input type="hidden" name="filtroValor" value={filtroValor} />

              {tipo === 'PROMOCION' && (
                <div className="flex flex-wrap gap-1.5">
                  {opciones.promociones.map((p) => (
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
          )}
        </div>

        <EstadoMensaje mensaje={mensaje} />

        <div className="flex justify-end gap-2 pt-2 border-t border-[#CCCCCC]/50">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#CCCCCC] px-4 py-2 text-xs font-bold text-[#595959] hover:text-[#262626] cursor-pointer"
          >
            Cerrar
          </button>
          <button
            disabled={cargando}
            className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
          >
            {cargando ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </div>
  );
}

'use client';
import { useActionState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { crearEventoUnificado } from '@/modules/asistencia/actions';

export function FormEvento() {
  const [mensaje, accion, cargando] = useActionState(crearEventoUnificado, undefined);

  return (
    <form
      action={accion}
      className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-4"
    >
      <div className="md:col-span-4 flex items-center gap-2">
        <CalendarPlus className="h-5 w-5 text-[#A3161A]" />
        <h2 className="text-base font-bold text-[#262626]">
          Crear nuevo evento institucional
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
        placeholder="Hora de inicio"
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
      />

      <input
        name="lugar"
        placeholder="Ubicación (ej. Auditorio Principal, Bloque 10...)"
        required
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-2 focus:border-[#A3161A] focus:outline-none"
      />
      <input
        name="notas"
        placeholder="Notas / detalles (opcional)"
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
      />
      <button
        disabled={cargando}
        className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] cursor-pointer disabled:opacity-50"
      >
        {cargando ? 'Creando...' : 'Crear evento + QR'}
      </button>

      {mensaje && (
        <p className="text-xs font-bold text-[#078930] md:col-span-4">{mensaje}</p>
      )}
    </form>
  );
}

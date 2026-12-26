'use client';
import { useActionState } from 'react';
import { crearTarea } from '@/modules/tareas/actions';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';

export function FormTarea() {
  const [mensaje, accion, cargando] = useActionState(crearTarea, undefined);

  return (
    <form
      action={accion}
      className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-3"
    >
      <div className="md:col-span-3">
        <h2 className="text-base font-bold text-[#262626]">
          Nueva tarea pendiente
        </h2>
      </div>
      <div className="md:col-span-2 space-y-1">
        <label htmlFor="tarea-titulo" className="block text-xs font-semibold text-[#595959]">
          Título
        </label>
        <input
          id="tarea-titulo"
          name="titulo"
          placeholder="Título de la tarea"
          required
          className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
        />
      </div>
      <div className="space-y-1">
        <label htmlFor="tarea-limite" className="block text-xs font-semibold text-[#595959]">
          Fecha y hora límite
        </label>
        <input
          id="tarea-limite"
          name="fechaLimite"
          type="datetime-local"
          required
          className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
        />
      </div>
      <div className="md:col-span-2 space-y-1">
        <label htmlFor="tarea-descripcion" className="block text-xs font-semibold text-[#595959]">
          Descripción (opcional)
        </label>
        <input
          id="tarea-descripcion"
          name="descripcion"
          placeholder="Detalles o pasos clave"
          className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
        />
      </div>
      <div className="flex items-end">
        <button
          disabled={cargando}
          className="w-full rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] transition-colors cursor-pointer disabled:opacity-50"
        >
          {cargando ? 'Guardando...' : 'Agregar tarea'}
        </button>
      </div>
      <EstadoMensaje mensaje={mensaje} className="md:col-span-3" />
    </form>
  );
}

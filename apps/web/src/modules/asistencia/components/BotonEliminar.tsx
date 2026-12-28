'use client';
import { Ban, Trash2 } from 'lucide-react';
import { eliminarEvento } from '../actions';

export function BotonEliminar({
  id,
  nombre,
  tieneEscaneos = false,
}: {
  id: string;
  nombre: string;
  tieneEscaneos?: boolean;
}) {
  return (
    <form
      action={eliminarEvento.bind(null, id)}
      onSubmit={(e) => {
        const msg = tieneEscaneos
          ? `¿Cancelar "${nombre}"? Ya tiene asistencias QR registradas, por lo que se marcará como CANCELADA preservando el historial.`
          : `¿Eliminar "${nombre}"? No tiene asistencias registradas y se eliminará definitivamente.`;
        if (!window.confirm(msg)) {
          e.preventDefault();
        }
      }}
    >
      <button
        className="rounded-lg p-2 text-[#A5A5A5] hover:bg-[#A3161A]/10 hover:text-[#A3161A] cursor-pointer"
        aria-label={tieneEscaneos ? `Cancelar ${nombre}` : `Eliminar ${nombre}`}
        title={tieneEscaneos ? `Cancelar ${nombre} (conserva historial)` : `Eliminar ${nombre}`}
      >
        {tieneEscaneos ? <Ban className="h-4 w-4" /> : <Trash2 className="h-4 w-4" />}
      </button>
    </form>
  );
}

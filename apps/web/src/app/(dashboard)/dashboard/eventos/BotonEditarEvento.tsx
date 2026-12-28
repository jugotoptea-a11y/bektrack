'use client';
import { useState } from 'react';
import { Pencil } from 'lucide-react';
import type { ItemCalendario } from '@/modules/asistencia/queries';
import {
  ModalEditarEvento,
  type OpcionesConvocatoria,
} from './ModalEditarEvento';

export function BotonEditarEvento({
  evento,
  opciones,
}: {
  evento: ItemCalendario;
  opciones: OpcionesConvocatoria;
}) {
  const [abierto, setAbierto] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="rounded-lg p-2 text-[#595959] hover:bg-[#F7F7F7] hover:text-[#A3161A] cursor-pointer"
        aria-label={`Editar ${evento.titulo}`}
        title={`Editar ${evento.titulo}`}
      >
        <Pencil className="h-4 w-4" />
      </button>
      {abierto && (
        <ModalEditarEvento
          evento={evento}
          opciones={opciones}
          onClose={() => setAbierto(false)}
        />
      )}
    </>
  );
}

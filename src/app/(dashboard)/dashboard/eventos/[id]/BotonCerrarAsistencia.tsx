'use client';
import { useState, useTransition } from 'react';
import { ShieldAlert } from 'lucide-react';
import { cerrarAsistenciaYEmitirLlamados } from '@/modules/disciplina/actions';

export function BotonCerrarAsistencia({ eventoId }: { eventoId: string }) {
  const [pendiente, iniciarTransicion] = useTransition();
  const [resultado, setResultado] = useState<string | null>(null);

  return (
    <div className="inline-flex items-center gap-2">
      <button
        type="button"
        disabled={pendiente}
        onClick={() => {
          if (
            !window.confirm(
              '¿Cerrar asistencia y emitir llamados de atención a todos los convocados AUSENTES sin excusa aprobada?',
            )
          ) {
            return;
          }
          iniciarTransicion(async () => {
            const res = await cerrarAsistenciaYEmitirLlamados(eventoId);
            setResultado(res.mensaje);
          });
        }}
        className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] bg-white px-3 py-2 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white disabled:opacity-50 cursor-pointer"
      >
        <ShieldAlert className="h-4 w-4" />
        <span>{pendiente ? 'Emitiendo...' : 'Cerrar asistencia y emitir llamados'}</span>
      </button>
      {resultado && (
        <span className="text-xs font-bold text-[#078930]">{resultado}</span>
      )}
    </div>
  );
}

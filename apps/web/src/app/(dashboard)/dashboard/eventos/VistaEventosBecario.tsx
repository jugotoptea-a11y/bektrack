'use client';

import { useState, type ReactNode } from 'react';
import { CalendarDays, History } from 'lucide-react';

export function VistaEventosBecario({
  calendario,
  historial,
  cantidadHistorial,
}: {
  calendario: ReactNode;
  historial: ReactNode;
  cantidadHistorial: number;
}) {
  const [vista, setVista] = useState<'calendario' | 'historial'>('calendario');

  return (
    <div className="space-y-4">
      <div
        role="tablist"
        aria-label="Vistas de reuniones y asistencia"
        className="inline-flex flex-wrap gap-1 rounded-xl border border-[#CCCCCC]/70 bg-white p-1 shadow-sm"
      >
        <button
          type="button"
          role="tab"
          aria-selected={vista === 'calendario'}
          onClick={() => setVista('calendario')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
            vista === 'calendario'
              ? 'bg-[#A3161A] text-white shadow-sm'
              : 'text-[#595959] hover:bg-[#F7F7F7] hover:text-[#262626]'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          <span>Calendario</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={vista === 'historial'}
          onClick={() => setVista('historial')}
          className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors cursor-pointer ${
            vista === 'historial'
              ? 'bg-[#A3161A] text-white shadow-sm'
              : 'text-[#595959] hover:bg-[#F7F7F7] hover:text-[#262626]'
          }`}
        >
          <History className="h-4 w-4" />
          <span>Mi QR e Historial ({cantidadHistorial})</span>
        </button>
      </div>

      {vista === 'calendario' ? calendario : historial}
    </div>
  );
}

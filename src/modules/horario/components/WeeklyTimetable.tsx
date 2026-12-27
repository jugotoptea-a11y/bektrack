import React from 'react';
import { DIAS, formatMin } from '../constants';

export interface TimetableItem {
  dia: string;
  hora_inicio_min: number;
  hora_fin_min: number;
  materia: string;
  docente?: string | null;
  codigo_clase?: string | null;
  codigo?: string | null;
}

interface WeeklyTimetableProps {
  horarios: TimetableItem[];
  title?: string;
  compact?: boolean;
}

export default function WeeklyTimetable({
  horarios,
  title,
  compact = false,
}: WeeklyTimetableProps) {
  if (horarios.length === 0) {
    return compact ? (
      <p className="text-[#595959]">No hay horario disponible.</p>
    ) : null;
  }

  const allMins = horarios.flatMap((h) => [h.hora_inicio_min, h.hora_fin_min]);
  const minMin = Math.min(...allMins);
  const maxMin = Math.max(...allMins);
  const startSlot = Math.floor(minMin / 30) * 30;
  let endSlot = Math.ceil(maxMin / 30) * 30;
  if (endSlot <= startSlot) endSlot = startSlot + 30;

  const slots = [];
  for (let m = startSlot; m < endSlot; m += 30) slots.push(m);

  const rowHeight = compact ? 26 : 28;
  const colWidth = compact ? '75px' : '80px';
  const headerHeight = compact ? '35px' : '40px';

  return (
    <div
      className={
        compact
          ? ''
          : 'mt-7 rounded-2xl border border-[#A3161A]/15 bg-white p-5 shadow-[0_8px_30px_rgba(0,0,0,0.05)]'
      }
    >
      {title && (
        <h3
          className={`text-base font-bold uppercase text-[#A3161A] ${
            compact ? 'mb-4' : ''
          }`}
        >
          {title}
        </h3>
      )}
      <div
        className={`overflow-x-auto ${
          compact ? '' : 'mt-4 rounded-xl border border-[#E2E8F0]'
        }`}
      >
        <div className="relative min-w-[760px]">
          <table
            className={`w-full border-collapse table-fixed ${
              compact ? 'text-xs' : 'text-[13px]'
            }`}
          >
            <thead>
              <tr className={compact ? 'h-[35px]' : 'h-[40px]'}>
                <th
                  className={`bg-[#A3161A] text-white ${
                    compact ? 'w-[75px] p-2' : 'w-[80px] px-1.5 py-2.5'
                  }`}
                >
                  HORAS
                </th>
                {DIAS.map((d) => (
                  <th
                    key={d}
                    className={`bg-[#A3161A] text-white ${
                      compact ? 'p-2' : 'px-1.5 py-2.5'
                    }`}
                    style={{ width: `calc((100% - ${colWidth}) / 6)` }}
                  >
                    {d}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {slots.map((m) => (
                <tr key={m}>
                  <td
                    className={`p-1 text-center font-bold ${
                      compact
                        ? 'bg-[#F3F3F3]'
                        : 'border-r border-[#E2E8F0] bg-[#F8FAFC] text-[#475569]'
                    }`}
                    style={{ width: colWidth, height: `${rowHeight}px` }}
                  >
                    {formatMin(m)}
                  </td>
                  {DIAS.map((d) => (
                    <td
                      key={d}
                      className={
                        compact
                          ? 'border border-[#E4D3D3]'
                          : 'border-b border-r border-[#F1F5F9]'
                      }
                      style={{ height: `${rowHeight}px` }}
                    />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <div
            className={`pointer-events-none absolute bottom-0 left-0 right-0 ${
              compact ? 'top-[35px]' : 'top-[40px]'
            }`}
          >
            {horarios.map((clase, i) => {
              const cIdx = DIAS.indexOf(clase.dia);
              if (cIdx === -1) return null;
              const sMin = clase.hora_inicio_min;
              const eMin = clase.hora_fin_min;
              const sIdx = Math.floor((sMin - startSlot) / 30);
              const span = Math.ceil((eMin - sMin) / 30);
              return (
                <div
                  key={i}
                  className={`pointer-events-auto absolute flex flex-col overflow-hidden bg-[#A3161A] text-white ${
                    compact
                      ? 'rounded-[5px] p-1 text-[10px]'
                      : 'rounded-md p-1.5 text-[11px] shadow-[0_4px_6px_rgba(0,0,0,0.1)]'
                  }`}
                  style={{
                    top: `${sIdx * rowHeight}px`,
                    left: `calc(${colWidth} + ${cIdx} * calc((100% - ${colWidth}) / 6) + 2px)`,
                    width: `calc((100% - ${colWidth}) / 6 - 4px)`,
                    height: `${Math.max(span * rowHeight, parseInt(headerHeight, 10))}px`,
                  }}
                >
                  <span
                    className={
                      compact ? 'font-bold leading-[1.1]' : 'font-bold leading-[1.2]'
                    }
                  >
                    {clase.materia}
                  </span>
                  {!compact && (
                    <span className="mt-0.5 text-[9.5px] opacity-90">
                      {clase.docente || ''}
                    </span>
                  )}
                  <span className={compact ? '' : 'mt-0.5 text-[10px] opacity-90'}>
                    {formatMin(sMin)} - {formatMin(eMin)}
                  </span>
                  {!compact && (
                    <span className="mt-1 rounded bg-black/20 px-1 py-0.5 text-center font-mono text-[10px]">
                      {clase.codigo_clase || clase.codigo || ''}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

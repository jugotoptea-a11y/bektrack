import React, { useEffect } from 'react';
import WeeklyTimetable, { TimetableItem } from './WeeklyTimetable';
import type { StudentWithSchedulesDTO } from '../actions';

interface StudentScheduleModalProps {
  student: StudentWithSchedulesDTO | null;
  horario: TimetableItem[];
  onClose: () => void;
}

export default function StudentScheduleModal({
  student,
  horario,
  onClose,
}: StudentScheduleModalProps) {
  useEffect(() => {
    if (!student) return;
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [student, onClose]);

  if (!student) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Horario de ${student.nombre_completo}`}
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/50 p-3.5"
      onClick={onClose}
    >
      <div
        className="relative max-h-[75vh] w-full max-w-[820px] overflow-auto rounded-lg bg-white p-4"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar horario"
          className="absolute right-2.5 top-2.5 cursor-pointer bg-transparent px-2.5 text-xl text-[#262626]"
        >
          ×
        </button>

        <WeeklyTimetable
          horarios={horario}
          title={`Horario de ${student.nombre_completo}`}
          compact={true}
        />
      </div>
    </div>
  );
}

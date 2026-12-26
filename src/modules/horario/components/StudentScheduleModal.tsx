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
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '14px',
      }}
      onClick={onClose}
    >
      <div
        style={{
          background: 'white',
          borderRadius: '10px',
          maxWidth: '820px',
          width: '100%',
          maxHeight: '75vh',
          overflow: 'auto',
          padding: '16px',
          position: 'relative',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar horario"
          style={{
            position: 'absolute',
            top: '10px',
            right: '10px',
            background: 'transparent',
            border: 'none',
            fontSize: '20px',
            color: 'black',
            cursor: 'pointer',
            width: 'auto',
            padding: '0 10px',
            boxShadow: 'none',
          }}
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

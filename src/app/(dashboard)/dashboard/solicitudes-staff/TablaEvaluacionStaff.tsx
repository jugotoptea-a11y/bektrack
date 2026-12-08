'use client';

import { useState, useTransition } from 'react';
import { Star, CheckCircle2 } from 'lucide-react';
import { guardarEvaluacionesJornada } from '@/modules/solicitudes-staff/actions';
import type { BecarioDisponibleDTO } from '@/modules/solicitudes-staff/queries';

type Props = {
  solicitudId: string;
  jornadaId: string;
  asignados: BecarioDisponibleDTO[];
};

const ESCALA = [1, 2, 3, 4, 5] as const;

export function TablaEvaluacionStaff({
  solicitudId,
  jornadaId,
  asignados,
}: Props) {
  const [valores, setValores] = useState<
    Record<string, { calificacion: number | null; observacion: string }>
  >(() =>
    Object.fromEntries(
      asignados.map((b) => [
        b.id,
        {
          calificacion: b.calificacion ?? null,
          observacion: b.observacion ?? '',
        },
      ]),
    ),
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; texto: string } | null>(
    null,
  );
  const [pendiente, iniciarTransicion] = useTransition();

  function setCalificacion(becarioId: string, nota: number) {
    setValores((prev) => ({
      ...prev,
      [becarioId]: {
        calificacion: nota,
        observacion: prev[becarioId]?.observacion ?? '',
      },
    }));
  }

  function setObservacion(becarioId: string, observacion: string) {
    setValores((prev) => ({
      ...prev,
      [becarioId]: {
        calificacion: prev[becarioId]?.calificacion ?? null,
        observacion,
      },
    }));
  }

  function onGuardar() {
    setFeedback(null);
    const evaluaciones = asignados
      .map((b) => ({
        becarioId: b.id,
        calificacion: valores[b.id]?.calificacion,
        observacion: valores[b.id]?.observacion ?? '',
      }))
      .filter(
        (e): e is { becarioId: string; calificacion: number; observacion: string } =>
          typeof e.calificacion === 'number',
      );

    if (evaluaciones.length === 0) {
      setFeedback({
        ok: false,
        texto: 'Selecciona una calificación (1 a 5) para al menos un becario.',
      });
      return;
    }

    iniciarTransicion(async () => {
      const res = await guardarEvaluacionesJornada({
        solicitudId,
        jornadaId,
        evaluaciones,
      });
      setFeedback({ ok: res.ok, texto: res.mensaje });
    });
  }

  return (
    <div className="mt-3 border-t border-[#078930]/20 pt-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-[#262626] flex items-center gap-1.5">
          <Star className="h-3.5 w-3.5 text-[#C9A227]" />
          <span>Valoración de desempeño (1 a 5)</span>
        </p>
        <button
          type="button"
          disabled={pendiente}
          onClick={onGuardar}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{pendiente ? 'Guardando...' : 'Guardar valoraciones'}</span>
        </button>
      </div>

      <div className="overflow-x-auto rounded-lg bg-white border border-[#CCCCCC]/70">
        <table className="w-full text-left text-xs">
          <thead className="bg-[#F7F7F7] text-[#595959] font-bold">
            <tr>
              <th className="p-2.5">Becario</th>
              <th className="p-2.5">Documento</th>
              <th className="p-2.5">Calificación (1–5)</th>
              <th className="p-2.5">Observación (opcional)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#CCCCCC]/50">
            {asignados.map((b) => {
              const actual = valores[b.id]?.calificacion ?? null;
              return (
                <tr key={b.id}>
                  <td className="p-2.5 font-bold text-[#262626]">{b.nombre}</td>
                  <td className="p-2.5 font-mono text-[#595959]">{b.documento}</td>
                  <td className="p-2.5">
                    <div className="inline-flex items-center gap-1">
                      {ESCALA.map((n) => {
                        const activo = actual === n;
                        return (
                          <button
                            key={n}
                            type="button"
                            onClick={() => setCalificacion(b.id, n)}
                            className={`h-7 w-7 rounded-md text-xs font-extrabold transition-colors cursor-pointer ${
                              activo
                                ? 'bg-[#A3161A] text-white shadow-sm'
                                : 'bg-[#F7F7F7] text-[#595959] border border-[#CCCCCC]/70 hover:border-[#A3161A] hover:text-[#A3161A]'
                            }`}
                            aria-label={`Calificar ${b.nombre} con ${n}`}
                          >
                            {n}
                          </button>
                        );
                      })}
                    </div>
                  </td>
                  <td className="p-2.5">
                    <input
                      type="text"
                      value={valores[b.id]?.observacion ?? ''}
                      onChange={(e) => setObservacion(b.id, e.target.value)}
                      placeholder="Ej. Excelente puntualidad y disposición"
                      maxLength={500}
                      className="w-full min-w-[200px] rounded-md border border-[#CCCCCC] px-2.5 py-1.5 text-xs focus:border-[#A3161A] focus:outline-none"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {feedback && (
        <p
          className={`text-xs font-bold ${
            feedback.ok ? 'text-[#078930]' : 'text-[#A3161A]'
          }`}
        >
          {feedback.texto}
        </p>
      )}
    </div>
  );
}

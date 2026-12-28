'use client';

import { useMemo, useState, useTransition } from 'react';
import { AlertCircle, CheckCircle2, Save, Star } from 'lucide-react';
import { guardarEvaluacionesJornada } from '@/modules/solicitudes-staff/actions';
import type { BecarioDisponibleDTO } from '@/modules/solicitudes-staff/queries';

type Props = {
  solicitudId: string;
  jornadaId: string;
  asignados: BecarioDisponibleDTO[];
};

const ESCALA = [1, 2, 3, 4, 5] as const;

type MapaValoraciones = Record<
  string,
  { calificacion: number | null; observacion: string }
>;

function mapaInicial(asignados: BecarioDisponibleDTO[]): MapaValoraciones {
  return Object.fromEntries(
    asignados.map((b) => [
      b.id,
      {
        calificacion: b.calificacion ?? null,
        observacion: b.observacion ?? '',
      },
    ]),
  );
}

export function TablaEvaluacionStaff({
  solicitudId,
  jornadaId,
  asignados,
}: Props) {
  const [guardados, setGuardados] = useState<MapaValoraciones>(() =>
    mapaInicial(asignados),
  );
  const [valores, setValores] = useState<MapaValoraciones>(() =>
    mapaInicial(asignados),
  );
  const [feedback, setFeedback] = useState<{ ok: boolean; texto: string } | null>(
    null,
  );
  const [pendiente, iniciarTransicion] = useTransition();

  const hayCambios = useMemo(() => {
    return asignados.some((b) => {
      const a = valores[b.id];
      const g = guardados[b.id];
      return (
        (a?.calificacion ?? null) !== (g?.calificacion ?? null) ||
        (a?.observacion ?? '').trim() !== (g?.observacion ?? '').trim()
      );
    });
  }, [asignados, valores, guardados]);

  const totalCalificados = useMemo(
    () =>
      asignados.filter((b) => typeof valores[b.id]?.calificacion === 'number')
        .length,
    [asignados, valores],
  );

  function setCalificacion(becarioId: string, nota: number) {
    setFeedback(null);
    setValores((prev) => ({
      ...prev,
      [becarioId]: {
        calificacion: nota,
        observacion: prev[becarioId]?.observacion ?? '',
      },
    }));
  }

  function setObservacion(becarioId: string, observacion: string) {
    setFeedback(null);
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
        (
          e,
        ): e is { becarioId: string; calificacion: number; observacion: string } =>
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
      if (res.ok) {
        setGuardados(
          Object.fromEntries(
            asignados.map((b) => [
              b.id,
              {
                calificacion: valores[b.id]?.calificacion ?? null,
                observacion: (valores[b.id]?.observacion ?? '').trim(),
              },
            ]),
          ),
        );
      }
    });
  }

  return (
    <div className="mt-3 border-t border-[#078930]/20 pt-3 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-bold text-[#262626] flex items-center gap-1.5">
          <Star className="h-4 w-4 text-[#C9A227]" />
          <span>
            Valoración de desempeño (1 a 5) · {totalCalificados}/{asignados.length}{' '}
            calificado(s)
          </span>
        </p>
        {hayCambios && (
          <span className="inline-flex items-center gap-1 rounded-full bg-[#FCD116]/35 border border-[#C9A227]/60 px-2.5 py-0.5 text-[11px] font-extrabold text-[#7A5E00]">
            <AlertCircle className="h-3.5 w-3.5" />
            Cambios sin guardar
          </span>
        )}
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

      {/* Pie destacado para confirmar el guardado de las valoraciones */}
      <div
        className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 transition-colors ${
          hayCambios
            ? 'border-[#078930] bg-[#078930]/10'
            : 'border-[#CCCCCC]/70 bg-white'
        }`}
      >
        <div className="text-xs">
          {hayCambios ? (
            <p className="font-bold text-[#078930]">
              Paso final: presiona el botón para guardar las valoraciones de esta jornada.
            </p>
          ) : feedback ? (
            <p
              className={`font-bold flex items-center gap-1.5 ${
                feedback.ok ? 'text-[#078930]' : 'text-[#A3161A]'
              }`}
            >
              {feedback.ok && <CheckCircle2 className="h-4 w-4" />}
              <span>{feedback.texto}</span>
            </p>
          ) : (
            <p className="text-[#595959]">
              Selecciona una nota del 1 al 5 para cada becario y luego guarda tus cambios.
            </p>
          )}
        </div>

        <button
          type="button"
          disabled={pendiente || (!hayCambios && totalCalificados === 0)}
          onClick={onGuardar}
          className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-extrabold transition-all cursor-pointer disabled:opacity-50 ${
            hayCambios
              ? 'bg-[#078930] text-white shadow-md ring-2 ring-[#078930]/35 hover:opacity-95'
              : 'bg-[#262626] text-white hover:bg-black'
          }`}
        >
          <Save className="h-4 w-4" />
          <span>
            {pendiente
              ? 'Guardando valoraciones...'
              : hayCambios
                ? 'Confirmar y Guardar valoraciones'
                : 'Guardar valoraciones'}
          </span>
        </button>
      </div>
    </div>
  );
}

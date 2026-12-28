import { describe, expect, it } from 'vitest';
import { EvaluacionesJornadaSchema } from '@/modules/solicitudes-staff/evaluacion';

describe('validación de evaluaciones 1–5 en Solicitudes Staff', () => {
  it('acepta calificaciones válidas entre 1 y 5 con observación opcional', () => {
    const res = EvaluacionesJornadaSchema.safeParse({
      solicitudId: 'sol_1',
      jornadaId: 'jor_1',
      evaluaciones: [
        { becarioId: 'bec_1', calificacion: 5, observacion: 'Excelente apoyo' },
        { becarioId: 'bec_2', calificacion: 3, observacion: '   ' },
      ],
    });
    expect(res.success).toBe(true);
    if (res.success) {
      expect(res.data.evaluaciones[0].observacion).toBe('Excelente apoyo');
      expect(res.data.evaluaciones[1].observacion).toBeNull();
    }
  });

  it('rechaza calificaciones fuera del rango 1–5 o decimales', () => {
    expect(
      EvaluacionesJornadaSchema.safeParse({
        solicitudId: 'sol_1',
        jornadaId: 'jor_1',
        evaluaciones: [{ becarioId: 'bec_1', calificacion: 0 }],
      }).success,
    ).toBe(false);

    expect(
      EvaluacionesJornadaSchema.safeParse({
        solicitudId: 'sol_1',
        jornadaId: 'jor_1',
        evaluaciones: [{ becarioId: 'bec_1', calificacion: 6 }],
      }).success,
    ).toBe(false);

    expect(
      EvaluacionesJornadaSchema.safeParse({
        solicitudId: 'sol_1',
        jornadaId: 'jor_1',
        evaluaciones: [{ becarioId: 'bec_1', calificacion: 4.5 }],
      }).success,
    ).toBe(false);
  });

  it('exige al menos una evaluación para guardar', () => {
    expect(
      EvaluacionesJornadaSchema.safeParse({
        solicitudId: 'sol_1',
        jornadaId: 'jor_1',
        evaluaciones: [],
      }).success,
    ).toBe(false);
  });
});

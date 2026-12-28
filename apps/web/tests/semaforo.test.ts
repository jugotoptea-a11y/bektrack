import { describe, expect, it } from 'vitest';
import {
  colorSemaforo,
  etiquetaTiempoRestante,
} from '@/modules/tareas/semaforo';

const hoy = new Date('2026-11-25T12:00:00Z');

describe('semáforo progresivo de tareas', () => {
  it('rojo si ya venció o faltan 24 horas o menos', () => {
    expect(colorSemaforo(new Date('2026-11-20T12:00:00Z'), 'PENDIENTE', hoy)).toBe(
      'rojo',
    );
    expect(colorSemaforo(new Date('2026-11-26T12:00:00Z'), 'PENDIENTE', hoy)).toBe(
      'rojo',
    );
    expect(colorSemaforo(new Date('2026-11-25T18:00:00Z'), 'EN_PROGRESO', hoy)).toBe(
      'rojo',
    );
  });

  it('amarillo si faltan entre 24 y 72 horas', () => {
    expect(colorSemaforo(new Date('2026-11-27T12:00:00Z'), 'EN_PROGRESO', hoy)).toBe(
      'amarillo',
    );
    expect(colorSemaforo(new Date('2026-11-28T12:00:00Z'), 'PENDIENTE', hoy)).toBe(
      'amarillo',
    );
  });

  it('verde si faltan más de 72 horas o está completada', () => {
    expect(colorSemaforo(new Date('2026-11-29T12:00:00Z'), 'PENDIENTE', hoy)).toBe(
      'verde',
    );
    expect(colorSemaforo(new Date('2026-11-01T12:00:00Z'), 'COMPLETADA', hoy)).toBe(
      'verde',
    );
  });

  it('formatea etiquetas de tiempo restante legibles', () => {
    expect(
      etiquetaTiempoRestante(new Date('2026-11-25T18:00:00Z'), 'PENDIENTE', hoy),
    ).toBe('Vence en 6 h');
    expect(
      etiquetaTiempoRestante(new Date('2026-11-27T12:00:00Z'), 'PENDIENTE', hoy),
    ).toBe('Vence en 2 días');
    expect(
      etiquetaTiempoRestante(new Date('2026-11-24T12:00:00Z'), 'PENDIENTE', hoy),
    ).toBe('Vencida hace 1 día');
    expect(
      etiquetaTiempoRestante(new Date('2026-11-01T12:00:00Z'), 'COMPLETADA', hoy),
    ).toBe('Completada');
  });
});

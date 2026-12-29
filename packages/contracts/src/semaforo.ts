import { z } from 'zod';

export const COLOR_SEMAFORO_VALUES = ['verde', 'amarillo', 'rojo'] as const;
export const ColorSemaforoSchema = z.enum(COLOR_SEMAFORO_VALUES);
export type ColorSemaforo = z.infer<typeof ColorSemaforoSchema>;

const MINUTO_MS = 60_000;
const HORA_MS = 3_600_000;
const DIA_MS = 86_400_000;

/**
 * Semáforo progresivo para tareas (compartido entre web y móvil):
 * - verde: completada o faltan más de 72 horas (> 3 días)
 * - amarillo: entre 24 y 72 horas restantes (<= 3 días y > 24 h)
 * - rojo: faltan 24 horas o menos (inminente) o ya venció
 */
export function colorSemaforo(
  fechaLimite: Date | string,
  estado: string,
  hoy: Date = new Date(),
): ColorSemaforo {
  if (estado === 'COMPLETADA') return 'verde';
  const limite = typeof fechaLimite === 'string' ? new Date(fechaLimite) : fechaLimite;
  const diffMs = limite.getTime() - hoy.getTime();
  if (diffMs <= 24 * HORA_MS) return 'rojo';
  if (diffMs <= 72 * HORA_MS) return 'amarillo';
  return 'verde';
}

export function etiquetaTiempoRestante(
  fechaLimite: Date | string,
  estado: string,
  hoy: Date = new Date(),
): string {
  if (estado === 'COMPLETADA') return 'Completada';
  const limite = typeof fechaLimite === 'string' ? new Date(fechaLimite) : fechaLimite;
  const diffMs = limite.getTime() - hoy.getTime();

  if (diffMs <= 0) {
    const absMs = Math.abs(diffMs);
    if (absMs < HORA_MS) {
      const mins = Math.max(1, Math.floor(absMs / MINUTO_MS));
      return absMs < MINUTO_MS ? 'Vencida ahora' : `Vencida hace ${mins} min`;
    }
    if (absMs < DIA_MS) {
      const horas = Math.floor(absMs / HORA_MS);
      return `Vencida hace ${horas} h`;
    }
    const dias = Math.floor(absMs / DIA_MS);
    return `Vencida hace ${dias} ${dias === 1 ? 'día' : 'días'}`;
  }

  if (diffMs < HORA_MS) {
    const mins = Math.max(1, Math.ceil(diffMs / MINUTO_MS));
    return `Vence en ${mins} min`;
  }
  if (diffMs <= 24 * HORA_MS) {
    const horas = Math.ceil(diffMs / HORA_MS);
    return `Vence en ${horas} h`;
  }
  const dias = Math.ceil(diffMs / DIA_MS);
  return `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}`;
}

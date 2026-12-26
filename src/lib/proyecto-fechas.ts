import { fechaYmdBogota } from './fechas';

/** Una tarea vence al terminar su fecha límite en Bogotá. */
export function esVencida(fechaLimite: Date, estado: string, hoy: Date = new Date()): boolean {
  return estado !== 'COMPLETADA' && fechaYmdBogota(fechaLimite) < fechaYmdBogota(hoy);
}

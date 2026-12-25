function diaBogota(fecha: Date): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(fecha);
  return ['year', 'month', 'day'].map((tipo) => partes.find((p) => p.type === tipo)?.value).join('-');
}

/** Una tarea vence al terminar su fecha límite en Bogotá. */
export function esVencida(fechaLimite: Date, estado: string, hoy: Date = new Date()): boolean {
  return estado !== 'COMPLETADA' && diaBogota(fechaLimite) < diaBogota(hoy);
}

export const DIAS_SEMANA = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

export function hoyBogotaYmd(): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map((tipo) => partes.find((p) => p.type === tipo)?.value).join('-');
}

export function parseYmd(ymd: string): { y: number; m: number; d: number } {
  const [y, m, d] = ymd.split('-').map(Number);
  return { y, m, d };
}

export function formatYmd(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function addDaysYmd(ymd: string, delta: number): string {
  const { y, m, d } = parseYmd(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return formatYmd(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

export function dayOfWeekYmd(ymd: string): number {
  const { y, m, d } = parseYmd(ymd);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function labelFechaLarga(ymd: string): string {
  const { y, m, d } = parseYmd(ymd);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString('es-CO', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}

export function grillaCalendario(ancla: string, vista: 'MES' | 'SEMANA') {
  const { y, m } = parseYmd(ancla);
  if (vista === 'SEMANA') {
    const inicio = addDaysYmd(ancla, -dayOfWeekYmd(ancla));
    return Array.from({ length: 7 }, (_, i) => ({ ymd: addDaysYmd(inicio, i), enMesActual: true }));
  }
  const primero = formatYmd(y, m, 1);
  const offset = dayOfWeekYmd(primero);
  const dias = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const inicio = addDaysYmd(primero, -offset);
  return Array.from({ length: Math.ceil((offset + dias) / 7) * 7 }, (_, i) => {
    const ymd = addDaysYmd(inicio, i);
    return { ymd, enMesActual: parseYmd(ymd).m === m };
  });
}

/**
 * Fecha actual YYYY-MM-DD en zona horaria Colombia (UTC-5, sin horario de verano).
 */
export function todayBogotaYmd(nowMs = Date.now()): string {
  const bogota = new Date(nowMs - 5 * 60 * 60 * 1000);
  const y = bogota.getUTCFullYear();
  const m = String(bogota.getUTCMonth() + 1).padStart(2, '0');
  const d = String(bogota.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatShortDate(ymd: string): string {
  const parts = ymd.split('-');
  if (parts.length !== 3) return ymd;
  const months = [
    'ene',
    'feb',
    'mar',
    'abr',
    'may',
    'jun',
    'jul',
    'ago',
    'sep',
    'oct',
    'nov',
    'dic',
  ];
  const mIdx = Number(parts[1]) - 1;
  const month = months[mIdx] ?? parts[1];
  return `${Number(parts[2])} ${month} ${parts[0]}`;
}

export function formatHours(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function formatTimeRange(start?: string | null, end?: string | null): string {
  const a = start?.trim() ?? '';
  const b = end?.trim() ?? '';
  if (a && b) return `${a} – ${b}`;
  if (a) return a;
  return 'Sin hora';
}

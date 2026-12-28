const TZ_BOGOTA = 'America/Bogota';

/** Formatea un `Date` como `YYYY-MM-DD` en zona horaria `America/Bogota`. */
export function fechaYmdBogota(fecha: Date): string {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: TZ_BOGOTA,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(fecha);
  return ['year', 'month', 'day']
    .map((tipo) => partes.find((p) => p.type === tipo)?.value ?? '')
    .join('-');
}

/** Devuelve la fecha actual (`YYYY-MM-DD`) en zona horaria `America/Bogota`. */
export function hoyBogotaYmd(referencia: Date = new Date()): string {
  return fechaYmdBogota(referencia);
}

/** Verifica que `y-m-d` corresponda a una fecha calendario real (evita rollover como `2026-02-31`). */
export function esFechaCalendarioValida(y: number, m: number, d: number): boolean {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Parsea cadenas de fecha en `America/Bogota` (`-05:00`):
 * - `YYYY-MM-DD` → mediodía Bogotá (`T12:00:00-05:00`), rechazando fechas con rollover.
 * - `YYYY-MM-DDTHH:mm[:ss]` (`datetime-local` sin zona) → con offset `-05:00`, rechazando rollover.
 * - Cualquier otro formato ISO con zona explícita → `new Date(valor)`.
 */
export function parseFechaBogota(valor: string): Date {
  const v = valor.trim();
  const matchYmd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (matchYmd) {
    const [, y, m, d] = matchYmd;
    if (!esFechaCalendarioValida(Number(y), Number(m), Number(d))) {
      return new Date(Number.NaN);
    }
    return new Date(`${v}T12:00:00-05:00`);
  }

  const matchLocal = /^(\d{4})-(\d{2})-(\d{2})T\d{2}:\d{2}(?::\d{2})?$/.exec(v);
  if (matchLocal) {
    const [, y, m, d] = matchLocal;
    if (!esFechaCalendarioValida(Number(y), Number(m), Number(d))) {
      return new Date(Number.NaN);
    }
    return new Date(`${v}-05:00`);
  }

  return new Date(v);
}

/** Cota de fin del día actual en Bogotá (`23:59:59-05:00`). */
export function finDeHoyBogota(referencia: Date = new Date()): Date {
  return new Date(`${hoyBogotaYmd(referencia)}T23:59:59-05:00`);
}

export type DireccionOrden = 'asc' | 'desc';

export type CriterioOrden<K extends string> = {
  col: K;
  dir: DireccionOrden;
};

export type OpcionConteo = {
  value: string;
  label: string;
  count: number;
};

/**
 * Actualiza un criterio de ordenamiento múltiple:
 * - Si la columna ya está en la lista, actualiza su dirección manteniendo su prioridad.
 * - Si no está, la agrega al final (prioridad N + 1).
 */
export function actualizarOrdenMultiple<K extends string>(
  actual: readonly CriterioOrden<K>[],
  col: K,
  dir: DireccionOrden,
): CriterioOrden<K>[] {
  const idx = actual.findIndex((c) => c.col === col);
  if (idx === -1) {
    return [...actual, { col, dir }];
  }
  return actual.map((c, i) => (i === idx ? { col, dir } : c));
}

/** Quita una columna de la lista de criterios de ordenamiento. */
export function quitarOrdenMultiple<K extends string>(
  actual: readonly CriterioOrden<K>[],
  col: K,
): CriterioOrden<K>[] {
  return actual.filter((c) => c.col !== col);
}

/** Devuelve la dirección activa y la prioridad (base 1) de una columna. */
export function obtenerEstadoOrden<K extends string>(
  actual: readonly CriterioOrden<K>[],
  col: K,
): { dir: DireccionOrden | null; prioridad: number | null } {
  const idx = actual.findIndex((c) => c.col === col);
  if (idx === -1) return { dir: null, prioridad: null };
  return { dir: actual[idx].dir, prioridad: idx + 1 };
}

function esFaltante(valor: string | null | undefined): boolean {
  if (valor == null) return true;
  const v = valor.trim();
  return v === '' || v === '—';
}

/**
 * Compara dos textos enviando valores faltantes (`null`, `undefined`, `''`, `'—'`)
 * siempre al final, tanto en orden ascendente como descendente.
 */
export function compararTextoONulo(
  a: string | null | undefined,
  b: string | null | undefined,
  numeric = false,
  dir: DireccionOrden = 'asc',
): number {
  const faltaA = esFaltante(a);
  const faltaB = esFaltante(b);
  if (faltaA && faltaB) return 0;
  if (faltaA) return 1;
  if (faltaB) return -1;
  const cmp = (a as string).localeCompare(b as string, 'es', { numeric });
  return dir === 'asc' ? cmp : -cmp;
}

/**
 * Ordena una copia de `filas` aplicando los criterios en secuencia hasta encontrar
 * una diferencia (`!== 0`). Si hay empate o no hay criterios, usa `desempate`.
 * El comparador recibe `dir` para permitir ubicar nulos siempre al final.
 */
export function ordenarPorCriterios<T, K extends string>(
  filas: readonly T[],
  criterios: readonly CriterioOrden<K>[],
  comparador: (a: T, b: T, col: K, dir: DireccionOrden) => number,
  desempate?: (a: T, b: T) => number,
): T[] {
  if (filas.length <= 1) return [...filas];
  return [...filas].sort((a, b) => {
    for (const criterio of criterios) {
      const cmp = comparador(a, b, criterio.col, criterio.dir);
      if (cmp !== 0) return cmp;
    }
    return desempate ? desempate(a, b) : 0;
  });
}

/** Agrupa y cuenta ocurrencias de valores para las listas de autofiltro. */
export function contarOpciones(
  valores: string[],
  ordenNumerico = false,
): OpcionConteo[] {
  const mapa = new Map<string, number>();
  for (const v of valores) {
    mapa.set(v, (mapa.get(v) ?? 0) + 1);
  }
  return Array.from(mapa.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'es', { numeric: ordenNumerico }))
    .map(([value, count]) => ({ value, label: value, count }));
}

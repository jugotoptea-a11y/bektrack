import { db } from '@/lib/db';
import type { Rol } from '@/lib/permissions';

/** Obtiene el periodo académico activo sin efectos secundarios; retorna `null` si no existe. */
export async function obtenerPeriodoActivoOpcional() {
  return db.periodoAcademico.findFirst({
    where: { activo: true },
    orderBy: { creadoEn: 'desc' },
  });
}

/** Obtiene el periodo activo; lanza un error si no hay ninguno (no auto-crea ni auto-activa). */
export async function obtenerPeriodoActivo() {
  const activo = await obtenerPeriodoActivoOpcional();
  if (!activo) {
    throw new Error(
      'No hay un periodo académico activo. Créalo o actívalo en /dashboard/periodos.',
    );
  }
  return activo;
}

export async function obtenerPeriodosVisibles(rol: Rol) {
  const where =
    rol === 'ADMIN'
      ? { visibleAdmin: true }
      : rol === 'BECARIO'
        ? { visibleBecario: true }
        : { visibleDependencia: true };

  return db.periodoAcademico.findMany({
    where,
    orderBy: [{ activo: 'desc' }, { codigo: 'desc' }],
  });
}

export async function resolverPeriodoConsulta(
  rol: Rol,
  codigoSolicitado?: string | null,
) {
  const visibles = await obtenerPeriodosVisibles(rol);
  const seleccionado =
    (codigoSolicitado
      ? visibles.find((p) => p.codigo === codigoSolicitado)
      : undefined) ??
    visibles.find((p) => p.activo) ??
    visibles[0] ??
    null;

  return { visibles, seleccionado };
}

/**
 * Devuelve la cláusula Prisma `where` para aislar estrictamente registros por periodo.
 * Si no hay periodo seleccionado visible, devuelve un filtro imposible para evitar fugas históricas.
 */
export function filtroPeriodoPrisma(
  seleccionado: { id: string; activo?: boolean } | null,
) {
  if (!seleccionado) return { periodoId: '__sin_periodo__' };
  return { periodoId: seleccionado.id };
}

import { db } from '@/lib/db';
import type { Rol } from '@/lib/permissions';

/** Obtiene el periodo académico activo; si no existe ninguno, crea "2026-2" como periodo inicial. */
export async function obtenerPeriodoActivo() {
  const activo = await db.periodoAcademico.findFirst({
    where: { activo: true },
    orderBy: { creadoEn: 'desc' },
  });
  if (activo) return activo;

  const existente = await db.periodoAcademico.findFirst({
    orderBy: { creadoEn: 'desc' },
  });
  if (existente) {
    return db.periodoAcademico.update({
      where: { id: existente.id },
      data: { activo: true },
    });
  }

  return db.periodoAcademico.create({
    data: {
      codigo: '2026-2',
      nombre: '2026-2 (Periodo actual)',
      activo: true,
      visibleAdmin: true,
      visibleBecario: true,
      visibleDependencia: true,
    },
  });
}

export async function obtenerPeriodosVisibles(rol: Rol) {
  await obtenerPeriodoActivo();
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
 * Devuelve la cláusula Prisma `where` para aislar registros por periodo.
 * En el periodo activo incluye registros legacy con `periodoId: null`.
 * En periodos históricos filtra estrictamente por `periodoId`.
 */
export function filtroPeriodoPrisma(
  seleccionado: { id: string; activo: boolean } | null,
) {
  if (!seleccionado) return {};
  if (seleccionado.activo) {
    return {
      OR: [{ periodoId: seleccionado.id }, { periodoId: null }],
    };
  }
  return { periodoId: seleccionado.id };
}

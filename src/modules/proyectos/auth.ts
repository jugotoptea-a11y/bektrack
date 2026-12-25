import { db } from '@/lib/db';
import type { RolProyecto } from '@prisma/client';

export type ResultadoAutorizacion =
  | {
      ok: true;
      proyectoId: string;
      miembro?: { id: string; rol: RolProyecto; becarioId: string };
    }
  | { ok: false; motivo: 'forbidden' | 'not_found' };

/**
 * Defensa en profundidad por proyecto:
 * - `ADMIN`: acceso total.
 * - `DEPENDENCIA`: siempre rechazado (403).
 * - `BECARIO`: exige `ProyectoMiembro.activo = true`, proyecto `archivado = false` y un
 *   `rol` dentro de `allowedRoles`.
 */
export async function requireProjectRole(
  userId: string,
  proyectoId: string,
  allowedRoles: RolProyecto[],
): Promise<ResultadoAutorizacion> {
  const usuario = await db.usuario.findUnique({
    where: { id: userId },
    select: {
      rol: true,
      activo: true,
      becario: { select: { id: true } },
    },
  });
  if (!usuario) return { ok: false, motivo: 'not_found' };
  if (!usuario.activo) return { ok: false, motivo: 'forbidden' };
  if (usuario.rol === 'DEPENDENCIA') return { ok: false, motivo: 'forbidden' };

  const proyecto = await db.proyecto.findUnique({
    where: { id: proyectoId },
    select: { id: true, archivado: true },
  });
  if (!proyecto) return { ok: false, motivo: 'not_found' };

  if (usuario.rol === 'ADMIN') return { ok: true, proyectoId: proyecto.id };

  // BECARIO
  if (proyecto.archivado) return { ok: false, motivo: 'forbidden' };
  const becarioId = usuario.becario?.id;
  if (!becarioId) return { ok: false, motivo: 'forbidden' };

  const miembro = await db.proyectoMiembro.findFirst({
    where: { proyectoId, becarioId, activo: true },
    select: { id: true, rol: true, becarioId: true },
  });
  if (!miembro) return { ok: false, motivo: 'forbidden' };
  if (!allowedRoles.includes(miembro.rol)) return { ok: false, motivo: 'forbidden' };

  return { ok: true, proyectoId: proyecto.id, miembro };
}

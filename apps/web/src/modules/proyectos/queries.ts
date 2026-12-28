import { db } from '@/lib/db';

/** Progreso oficial: solo avanza con etapas aprobadas. `0` si no hay etapas. */
export function progresoOficial(aprobadas: number, totalEtapas: number): number {
  if (totalEtapas === 0) return 0;
  return Math.round((aprobadas / totalEtapas) * 100);
}

/** Detalle completo de un proyecto: etapas ordenadas, miembros activos y archivos. */
export async function detalleProyecto(proyectoId: string) {
  const proyecto = await db.proyecto.findUnique({
    where: { id: proyectoId },
    include: {
      periodo: { select: { id: true, codigo: true, nombre: true } },
      etapas: { orderBy: { orden: 'asc' } },
      miembros: {
        where: { activo: true },
        include: {
          becario: {
            select: {
              id: true,
              documento: true,
              usuario: { select: { nombre: true, email: true } },
            },
          },
        },
        orderBy: { fechaVinculacion: 'asc' },
      },
      archivos: {
        orderBy: { creadoEn: 'desc' },
        include: { subidoPor: { select: { nombre: true } } },
      },
    },
  });
  if (!proyecto) return null;

  const aprobadas = proyecto.etapas.filter((e) => e.estado === 'APROBADO').length;
  return {
    ...proyecto,
    totalEtapas: proyecto.etapas.length,
    aprobadas,
    progresoOficial: progresoOficial(aprobadas, proyecto.etapas.length),
  };
}

/** Listado según rol y periodo: `ADMIN` ve todos (incluidos archivados); `BECARIO` solo sus activos. */
export async function listarProyectos(
  rol: 'ADMIN' | 'BECARIO',
  usuarioId: string,
  periodoId?: string | null,
) {
  const filtroPeriodo =
    periodoId === undefined ? {} : { periodoId: periodoId ?? '__sin_periodo__' };
  const where =
    rol === 'ADMIN'
      ? filtroPeriodo
      : {
          archivado: false,
          ...filtroPeriodo,
          miembros: { some: { becario: { usuarioId }, activo: true } },
        };

  const proyectos = await db.proyecto.findMany({
    where,
    orderBy: [{ archivado: 'asc' }, { creadoEn: 'desc' }],
    include: {
      periodo: { select: { codigo: true } },
      _count: {
        select: {
          miembros: { where: { activo: true } },
          etapas: true,
          archivos: true,
        },
      },
      etapas: { select: { estado: true } },
    },
  });

  return proyectos.map((p) => ({
    id: p.id,
    nombre: p.nombre,
    estado: p.estado,
    archivado: p.archivado,
    fechaInicio: p.fechaInicio,
    fechaFin: p.fechaFin,
    periodo: p.periodo?.codigo ?? null,
    conteos: p._count,
    progresoOficial: progresoOficial(
      p.etapas.filter((e) => e.estado === 'APROBADO').length,
      p.etapas.length,
    ),
    enRevision: p.etapas.filter((e) => e.estado === 'EN_REVISION').length,
    rechazadas: p.etapas.filter((e) => e.estado === 'RECHAZADO').length,
  }));
}

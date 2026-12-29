import type { MetricasResumen } from '@becatrack/contracts';
import { db } from '@/lib/db';
import { hoyBogotaYmd } from '@/lib/fechas';
import { filtroPeriodoPrisma, resolverPeriodoConsulta } from '@/lib/periodo';

/**
 * Extrae las 13 agregaciones ejecutivas del tablero de Métricas
 * para compartir entre `/dashboard/metricas` y `GET /api/v1/metricas`.
 */
export async function obtenerMetricasResumen(
  codigoSolicitado?: string | null,
): Promise<MetricasResumen> {
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'ADMIN',
    codigoSolicitado,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [
    becariosActivos,
    becariosInactivos,
    horasAgg,
    dependenciasActivas,
    solicitudesPendientes,
    solicitudesAprobadas,
    apoyosStaffAsignados,
    evaluacionesAgg,
    eventosTotal,
    tareasPendientes,
    proyectosActivos,
    etapasRevision,
    tareasVencidas,
  ] = await Promise.all([
    db.becario.count({ where: { usuario: { activo: true } } }),
    db.becario.count({ where: { usuario: { activo: false } } }),
    db.registroHoras.aggregate({
      where: { estado: { not: 'RECHAZADO' }, ...wherePeriodo },
      _sum: { horas: true },
      _count: { id: true },
    }),
    db.dependencia.count({ where: { activa: true } }),
    db.solicitudStaff.count({
      where: { estado: 'PENDIENTE', ...wherePeriodo },
    }),
    db.solicitudStaff.count({
      where: { estado: 'APROBADA', ...wherePeriodo },
    }),
    db.solicitudStaffBecario.count({
      where: { solicitud: { estado: 'APROBADA', ...wherePeriodo } },
    }),
    db.solicitudStaffBecario.aggregate({
      where: { calificacion: { not: null }, solicitud: wherePeriodo },
      _avg: { calificacion: true },
      _count: { calificacion: true },
    }),
    db.evento.count({ where: wherePeriodo }),
    db.tarea.count({ where: { estado: { not: 'COMPLETADA' } } }),
    db.proyecto.count({
      where: {
        archivado: false,
        estado: { notIn: ['FINALIZADO', 'CANCELADO'] },
        ...wherePeriodo,
      },
    }),
    db.proyectoEtapa.count({
      where: {
        estado: 'EN_REVISION',
        proyecto: { archivado: false, ...wherePeriodo },
      },
    }),
    db.proyectoTarea.count({
      where: {
        estado: { not: 'COMPLETADA' },
        proyecto: { archivado: false, ...wherePeriodo },
        fechaLimite: { lt: new Date(`${hoyBogotaYmd()}T00:00:00-05:00`) },
      },
    }),
  ]);

  return {
    periodo: seleccionado
      ? {
          id: seleccionado.id,
          codigo: seleccionado.codigo,
          nombre: seleccionado.nombre,
          activo: seleccionado.activo,
        }
      : null,
    periodosVisibles: visibles.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      activo: p.activo,
    })),
    becariosActivos,
    becariosInactivos,
    totalHoras: Number(horasAgg._sum.horas ?? 0),
    registrosHorasCount: horasAgg._count.id,
    dependenciasActivas,
    solicitudesPendientes,
    solicitudesAprobadas,
    apoyosStaffAsignados,
    promedioEvaluacionStaff: evaluacionesAgg._avg.calificacion
      ? Number(evaluacionesAgg._avg.calificacion.toFixed(1))
      : null,
    evaluacionesStaffCount: evaluacionesAgg._count.calificacion,
    eventosTotal,
    tareasPendientes,
    proyectosActivos,
    etapasRevision,
    tareasVencidas,
  };
}

import { db } from '@/lib/db';

const PERIODO_VACIO = '__sin_periodo__';

function wherePeriodoOpcional(periodoId?: string | null) {
  if (periodoId === undefined) return {};
  return { periodoId: periodoId ?? PERIODO_VACIO };
}

export async function resumenHoras(
  becarioId: string,
  periodoId?: string | null,
) {
  const filtroPeriodo = wherePeriodoOpcional(periodoId);
  const [becario, registro, cantidadStaff] = await Promise.all([
    db.becario.findUniqueOrThrow({
      where: { id: becarioId },
      select: {
        id: true,
        documento: true,
        programa: true,
        semestre: true,
        horasRequeridas: true,
        usuario: { select: { nombre: true, email: true } },
      },
    }),
    db.registroHoras.aggregate({
      where: { becarioId, estado: { not: 'RECHAZADO' }, ...filtroPeriodo },
      _sum: { horas: true },
    }),
    db.solicitudStaffBecario.count({
      where: {
        becarioId,
        solicitud: { estado: 'APROBADA', ...filtroPeriodo },
      },
    }),
  ]);
  const horasRegistro = Number(registro._sum.horas ?? 0);
  // Los apoyos Staff se cuentan por cantidad y no se suman a las horas.
  const porcentaje = Math.min(
    100,
    Math.round((horasRegistro / becario.horasRequeridas) * 100),
  );
  return {
    becario,
    horasRegistro,
    cantidadStaff,
    total: horasRegistro,
    requeridas: becario.horasRequeridas,
    porcentaje,
  };
}

/**
 * Obtiene el resumen de horas sociales y cantidad de apoyos Staff de todos los becarios
 * (o de un usuario específico) en solo 3 consultas agregadas en paralelo.
 * Cuando se indica `periodoId`, aísla estrictamente los registros y apoyos a ese periodo.
 */
export async function resumenHorasListado(
  usuarioId?: string,
  periodoId?: string | null,
) {
  const filtroBecario = usuarioId ? { usuarioId } : undefined;
  const filtroPeriodo = wherePeriodoOpcional(periodoId);
  const [becarios, registrosAgrupados, staffAgrupado] = await Promise.all([
    db.becario.findMany({
      where: filtroBecario,
      orderBy: { usuario: { nombre: 'asc' } },
      select: {
        id: true,
        documento: true,
        promocion: true,
        programa: true,
        semestre: true,
        horasRequeridas: true,
        usuario: { select: { nombre: true, activo: true } },
      },
    }),
    db.registroHoras.groupBy({
      by: ['becarioId'],
      where: {
        estado: { not: 'RECHAZADO' },
        ...filtroPeriodo,
        ...(usuarioId ? { becario: { usuarioId } } : {}),
      },
      _sum: { horas: true },
    }),
    db.solicitudStaffBecario.groupBy({
      by: ['becarioId'],
      where: {
        solicitud: { estado: 'APROBADA', ...filtroPeriodo },
        ...(usuarioId ? { becario: { usuarioId } } : {}),
      },
      _count: { id: true },
    }),
  ]);

  const docs = becarios.map((b) => b.documento);
  const estudiantesPromo =
    docs.length > 0
      ? await db.student.findMany({
          where: { id: { in: docs } },
          select: { id: true, promo: true },
        })
      : [];
  const mapaPromoEstudiante = new Map(
    estudiantesPromo.map((e) => [e.id, e.promo]),
  );

  const mapaRegistro = new Map(
    registrosAgrupados.map((r) => [r.becarioId, Number(r._sum.horas ?? 0)]),
  );
  const mapaStaff = new Map(
    staffAgrupado.map((s) => [s.becarioId, s._count.id]),
  );

  return becarios.map((becario) => {
    const horasRegistro = mapaRegistro.get(becario.id) ?? 0;
    const cantidadStaff = mapaStaff.get(becario.id) ?? 0;
    // Los apoyos Staff se cuentan por cantidad y no se suman a las horas.
    const porcentaje = Math.min(
      100,
      Math.round((horasRegistro / becario.horasRequeridas) * 100),
    );
    return {
      becario: {
        ...becario,
        promocion:
          becario.promocion ?? mapaPromoEstudiante.get(becario.documento) ?? '—',
      },
      horasRegistro,
      cantidadStaff,
      total: horasRegistro,
      requeridas: becario.horasRequeridas,
      porcentaje,
    };
  });
}

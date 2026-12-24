import { db } from '@/lib/db';

export async function resumenHoras(becarioId: string) {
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
      where: { becarioId, estado: { not: 'RECHAZADO' } },
      _sum: { horas: true },
    }),
    db.solicitudStaffBecario.count({
      where: {
        becarioId,
        solicitud: { estado: 'APROBADA' },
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
 */
export async function resumenHorasListado(usuarioId?: string) {
  const filtroBecario = usuarioId ? { usuarioId } : undefined;
  const [becarios, registrosAgrupados, staffAgrupado] = await Promise.all([
    db.becario.findMany({
      where: filtroBecario,
      orderBy: { usuario: { nombre: 'asc' } },
      select: {
        id: true,
        documento: true,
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
        ...(usuarioId ? { becario: { usuarioId } } : {}),
      },
      _sum: { horas: true },
    }),
    db.solicitudStaffBecario.groupBy({
      by: ['becarioId'],
      where: {
        solicitud: { estado: 'APROBADA' },
        ...(usuarioId ? { becario: { usuarioId } } : {}),
      },
      _count: { id: true },
    }),
  ]);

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
      becario,
      horasRegistro,
      cantidadStaff,
      total: horasRegistro,
      requeridas: becario.horasRequeridas,
      porcentaje,
    };
  });
}

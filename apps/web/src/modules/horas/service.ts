import {
  RegistrarHorasRequestSchema,
  type BecarioHorasResponse,
  type ConteoHorasAdminResponse,
  type DependenciaInicioResponse,
  type RegistroHorasItem,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { fechaYmdBogota, finDeHoyBogota, parseFechaBogota } from '@/lib/fechas';
import {
  filtroPeriodoPrisma,
  obtenerPeriodoActivo,
  resolverPeriodoConsulta,
} from '@/lib/periodo';
import { notificarUsuariosPush } from '@/lib/push-transport';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { calcularValoracionPendiente } from '@/modules/solicitudes-staff/queries';
import { resumenHoras, resumenHorasListado } from './queries';

function mapearPeriodo(p: { id: string; codigo: string; nombre: string; activo: boolean }) {
  return { id: p.id, codigo: p.codigo, nombre: p.nombre, activo: p.activo };
}

export async function obtenerHorasBecarioService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<BecarioHorasResponse>> {
  if (actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Esta consulta es exclusiva para becarios.');
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: actor.id },
    select: { id: true, documento: true, usuario: { select: { nombre: true } } },
  });
  if (!becario) {
    return fail('NOT_FOUND', 'No se encontró tu ficha de becario.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'BECARIO',
    periodoCodigo,
  );
  const periodoId = seleccionado?.id ?? null;
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [resumen, registros] = await Promise.all([
    resumenHoras(becario.id, periodoId),
    db.registroHoras.findMany({
      where: { becarioId: becario.id, ...wherePeriodo },
      orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
      include: {
        dependencia: { select: { id: true, nombre: true } },
      },
    }),
  ]);

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    resumen: {
      horasRegistro: resumen.horasRegistro,
      requeridas: resumen.requeridas,
      porcentaje: resumen.porcentaje,
    },
    registros: registros.map((r) => ({
      id: r.id,
      becarioId: r.becarioId,
      becarioNombre: becario.usuario.nombre,
      becarioDocumento: becario.documento,
      dependenciaId: r.dependencia.id,
      dependenciaNombre: r.dependencia.nombre,
      fechaIso: fechaYmdBogota(r.fecha),
      horas: Number(r.horas),
      actividad: r.actividad,
      diasSemana: r.diasSemana,
      responsable: r.responsable,
      calificacion: r.calificacion,
      comentario: r.comentario,
      estado: r.estado,
    })),
  });
}

export async function listarRegistrosHorasService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<
  ServiceResult<{
    periodo: BecarioHorasResponse['periodo'];
    periodosVisibles: BecarioHorasResponse['periodosVisibles'];
    registros: RegistroHorasItem[];
  }>
> {
  if (actor.rol !== 'ADMIN' && actor.rol !== 'DEPENDENCIA') {
    return fail('FORBIDDEN', 'No autorizado para consultar registros de horas.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    actor.rol,
    periodoCodigo,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  let dependenciaFiltro: { dependenciaId?: string } = {};
  if (actor.rol === 'DEPENDENCIA') {
    const dep = await db.dependencia.findFirst({
      where: { usuarioId: actor.id, activa: true },
      select: { id: true },
    });
    if (!dep) {
      return fail('FORBIDDEN', 'Tu dependencia está inactiva o no fue encontrada.');
    }
    dependenciaFiltro = { dependenciaId: dep.id };
  }

  const registros = await db.registroHoras.findMany({
    where: { ...wherePeriodo, ...dependenciaFiltro },
    orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
    take: 250,
    include: {
      becario: { select: { id: true, documento: true, usuario: { select: { nombre: true } } } },
      dependencia: { select: { id: true, nombre: true } },
    },
  });

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    registros: registros.map((r) => ({
      id: r.id,
      becarioId: r.becario.id,
      becarioNombre: r.becario.usuario.nombre,
      becarioDocumento: r.becario.documento,
      dependenciaId: r.dependencia.id,
      dependenciaNombre: r.dependencia.nombre,
      fechaIso: fechaYmdBogota(r.fecha),
      horas: Number(r.horas),
      actividad: r.actividad,
      diasSemana: r.diasSemana,
      responsable: r.responsable,
      calificacion: r.calificacion,
      comentario: r.comentario,
      estado: r.estado,
    })),
  });
}

export async function registrarHorasService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  if (actor.rol === 'BECARIO') {
    return fail('FORBIDDEN', 'Los becarios no pueden registrar horas sociales.');
  }

  const raw = (input ?? {}) as Record<string, unknown>;
  let calificacionNorm: number | null | undefined = undefined;
  if (raw.calificacion !== undefined && raw.calificacion !== '' && raw.calificacion !== null) {
    const n = Number(raw.calificacion);
    calificacionNorm = Number.isInteger(n) ? n : Number.NaN;
  } else {
    calificacionNorm = null;
  }

  const parsed = RegistrarHorasRequestSchema.safeParse({
    ...raw,
    dependenciaId:
      typeof raw.dependenciaId === 'string' && raw.dependenciaId.trim()
        ? raw.dependenciaId.trim()
        : undefined,
    diasSemana:
      typeof raw.diasSemana === 'string' && raw.diasSemana.trim()
        ? raw.diasSemana.trim()
        : null,
    responsable:
      typeof raw.responsable === 'string' && raw.responsable.trim()
        ? raw.responsable.trim()
        : null,
    comentario:
      typeof raw.comentario === 'string' && raw.comentario.trim()
        ? raw.comentario.trim()
        : null,
    calificacion: calificacionNorm,
  });
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ??
        'Revisa los datos: fecha no futura, horas entre 0.1 y 500, y actividad descrita.',
    );
  }

  const fecha = parseFechaBogota(parsed.data.fecha);
  if (Number.isNaN(fecha.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha inválida.');
  }
  if (fecha > finDeHoyBogota()) {
    return fail('VALIDATION_ERROR', 'La fecha no puede ser futura.');
  }

  const dependencia = await db.dependencia.findFirst({
    where:
      actor.rol === 'DEPENDENCIA'
        ? { usuarioId: actor.id, activa: true }
        : { id: parsed.data.dependenciaId, activa: true },
  });
  if (!dependencia) {
    return fail('NOT_FOUND', 'Dependencia no encontrada o inactiva.');
  }

  const becario = await db.becario.findUnique({
    where: { documento: parsed.data.documento },
    select: {
      id: true,
      usuarioId: true,
    },
  });
  if (!becario) {
    return fail('NOT_FOUND', 'No existe un becario con ese documento.');
  }

  if (actor.rol === 'DEPENDENCIA') {
    const asignado = await db.asignacionDependencia.findFirst({
      where: {
        dependenciaId: dependencia.id,
        becarioId: becario.id,
        fechaFin: null,
      },
      select: { id: true },
    });
    if (!asignado) {
      return fail(
        'FORBIDDEN',
        'Solo puedes registrar horas a los becarios asignados a tu dependencia.',
      );
    }
  }

  const puedeValorar =
    actor.rol === 'DEPENDENCIA' ||
    (actor.rol === 'ADMIN' && dependencia.esInstitucional);
  if (
    !puedeValorar &&
    (parsed.data.calificacion !== null || parsed.data.comentario !== null)
  ) {
    return fail(
      'FORBIDDEN',
      'Solo la dependencia dueña (o Directiva OP-A en sus asignaciones propias) puede calificar o comentar el servicio social.',
    );
  }

  let periodoActivo: { id: string };
  try {
    periodoActivo = await obtenerPeriodoActivo();
  } catch (err) {
    return fail(
      'CONFLICT',
      err instanceof Error ? err.message : 'No hay un periodo académico activo.',
    );
  }

  const creado = await db.registroHoras.create({
    data: {
      becarioId: becario.id,
      dependenciaId: dependencia.id,
      periodoId: periodoActivo.id,
      fecha,
      horas: parsed.data.horas,
      actividad: parsed.data.actividad,
      diasSemana: parsed.data.diasSemana ?? null,
      responsable: parsed.data.responsable ?? dependencia.responsable,
      calificacion: puedeValorar ? (parsed.data.calificacion ?? null) : null,
      comentario: puedeValorar ? (parsed.data.comentario ?? null) : null,
      estado: 'APROBADO',
    },
    select: { id: true },
  });

  if (becario.usuarioId) {
    notificarUsuariosPush([becario.usuarioId], {
      title: 'Nuevas horas sociales registradas',
      body: `${dependencia.nombre} registró ${parsed.data.horas} h en tu historial.`,
      data: creado?.id ? { tipo: 'horas', id: creado.id } : { tipo: 'horas' },
    });
  }

  return ok({
    id: creado?.id ?? '',
    mensaje: 'Horas registradas correctamente.',
  });
}

export async function eliminarRegistroHorasService(
  actor: ActorContext,
  id: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede eliminar registros de horas.');
  }
  await db.registroHoras.deleteMany({ where: { id } });
  return ok({ ok: true, mensaje: 'Registro de horas eliminado.' });
}

export async function obtenerConteoHorasAdminService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<ConteoHorasAdminResponse>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A accede al conteo global de horas.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'ADMIN',
    periodoCodigo,
  );
  const listado = await resumenHorasListado(undefined, seleccionado?.id ?? null);

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    filas: listado.map((item) => ({
      becarioId: item.becario.id,
      documento: item.becario.documento,
      nombre: item.becario.usuario.nombre,
      activo: item.becario.usuario.activo,
      promocion: item.becario.promocion,
      programa: item.becario.programa,
      semestre: item.becario.semestre,
      horasRegistro: item.horasRegistro,
      cantidadStaff: item.cantidadStaff,
      requeridas: item.requeridas,
      porcentaje: item.porcentaje,
    })),
  });
}

export async function obtenerInicioDependenciaService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<DependenciaInicioResponse>> {
  if (actor.rol !== 'DEPENDENCIA') {
    return fail('FORBIDDEN', 'Esta vista es exclusiva para dependencias.');
  }

  const dependencia = await db.dependencia.findFirst({
    where: { usuarioId: actor.id, activa: true },
    select: {
      id: true,
      nombre: true,
      responsable: true,
      email: true,
      esInstitucional: true,
    },
  });
  if (!dependencia) {
    return fail('FORBIDDEN', 'No se encontró una dependencia activa asociada.');
  }

  const { seleccionado } = await resolverPeriodoConsulta('DEPENDENCIA', periodoCodigo);
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [asignaciones, registrosAgg, solicitudes] = await Promise.all([
    db.asignacionDependencia.findMany({
      where: { dependenciaId: dependencia.id, fechaFin: null },
      orderBy: { becario: { usuario: { nombre: 'asc' } } },
      select: {
        becario: {
          select: {
            id: true,
            documento: true,
            programa: true,
            horasRequeridas: true,
            usuario: { select: { nombre: true } },
          },
        },
      },
    }),
    db.registroHoras.aggregate({
      where: {
        dependenciaId: dependencia.id,
        estado: { not: 'RECHAZADO' },
        ...wherePeriodo,
      },
      _sum: { horas: true },
      _count: { id: true },
    }),
    db.solicitudStaff.findMany({
      where: { dependenciaId: dependencia.id, ...wherePeriodo },
      select: {
        estado: true,
        fecha: true,
        horaFin: true,
        jornadas: {
          select: {
            fecha: true,
            horaFin: true,
            becarios: { select: { calificacion: true } },
          },
        },
      },
    }),
  ]);

  const becarioIds = asignaciones.map((a) => a.becario.id);
  const horasPorBecario =
    becarioIds.length > 0
      ? await db.registroHoras.groupBy({
          by: ['becarioId'],
          where: {
            dependenciaId: dependencia.id,
            becarioId: { in: becarioIds },
            estado: { not: 'RECHAZADO' },
            ...wherePeriodo,
          },
          _sum: { horas: true },
        })
      : [];
  const mapaHoras = new Map(
    horasPorBecario.map((h) => [h.becarioId, Number(h._sum.horas ?? 0)]),
  );

  let valoracionesPendientes = 0;
  for (const sol of solicitudes) {
    for (const j of sol.jornadas) {
      if (calcularValoracionPendiente(sol.estado, j.fecha, j.horaFin, j.becarios)) {
        valoracionesPendientes++;
      }
    }
  }

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    dependencia,
    kpis: {
      becariosAsignados: asignaciones.length,
      registrosEnviados: registrosAgg._count.id,
      horasRegistradas: Number(registrosAgg._sum.horas ?? 0),
      solicitudesStaff: solicitudes.length,
      valoracionesPendientes,
    },
    becariosAsignados: asignaciones.map(({ becario }) => ({
      id: becario.id,
      documento: becario.documento,
      nombre: becario.usuario.nombre,
      programa: becario.programa,
      horasRegistradasPeriodo: mapaHoras.get(becario.id) ?? 0,
      horasRequeridas: becario.horasRequeridas,
    })),
  });
}

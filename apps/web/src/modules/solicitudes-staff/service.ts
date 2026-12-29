import {
  AprobarSolicitudStaffRequestSchema,
  CrearSolicitudStaffRequestSchema,
  GuardarValoracionesStaffRequestSchema,
  RechazarSolicitudStaffRequestSchema,
  type BecarioApoyosStaffResponse,
  type SolicitudesStaffResponse,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { fechaYmdBogota, parseFechaBogota } from '@/lib/fechas';
import {
  filtroPeriodoPrisma,
  obtenerPeriodoActivo,
  resolverPeriodoConsulta,
} from '@/lib/periodo';
import { notificarUsuariosPush } from '@/lib/push-transport';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { HORAS, toMin } from '@/modules/horario/constants';
import { solicitudesAsignadasBecario } from './becario';
import { obtenerDatosSolicitudesStaff } from './queries';

function mapearPeriodo(p: { id: string; codigo: string; nombre: string; activo: boolean }) {
  return { id: p.id, codigo: p.codigo, nombre: p.nombre, activo: p.activo };
}

export async function obtenerApoyosStaffBecarioService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<BecarioApoyosStaffResponse>> {
  if (actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Esta consulta es exclusiva para becarios.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'BECARIO',
    periodoCodigo,
  );
  const apoyos = await solicitudesAsignadasBecario(
    actor.id,
    seleccionado?.id ?? null,
  );

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    apoyos: apoyos.map((s) => ({
      id: s.id,
      nombreEvento: s.nombreEvento,
      descripcion: s.descripcion,
      observacionAdmin: s.observacionAdmin,
      respondidaEnIso: s.respondidaEn.toISOString(),
      dependencia: s.dependencia,
      jornadas: s.jornadas.map((j) => ({
        id: j.id,
        orden: j.orden,
        fechaIso: fechaYmdBogota(new Date(j.fechaIso)),
        fechaTexto: j.fechaTexto,
        diaSemana: j.diaSemana,
        horaInicio: j.horaInicio,
        horaFin: j.horaFin,
        cantidadRequerida: j.cantidadRequerida,
        estoyAsignado: j.estoyAsignado,
        integrantes: j.integrantes,
      })),
    })),
  });
}

export async function listarSolicitudesStaffService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<SolicitudesStaffResponse>> {
  if (actor.rol !== 'ADMIN' && actor.rol !== 'DEPENDENCIA') {
    return fail('FORBIDDEN', 'No autorizado para consultar solicitudes Staff.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    actor.rol,
    periodoCodigo,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);
  const datos = await obtenerDatosSolicitudesStaff(actor.rol, actor.id, wherePeriodo);

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    solicitudes: datos.solicitudes.map((sol) => ({
      id: sol.id,
      nombreEvento: sol.nombreEvento,
      descripcion: sol.descripcion,
      estado: sol.estado,
      observacionAdmin: sol.observacionAdmin,
      dependencia: sol.dependencia,
      jornadas: sol.jornadas.map((j) => ({
        id: j.id,
        orden: j.orden,
        fechaIso: fechaYmdBogota(j.fecha),
        fechaTexto: j.fechaTexto,
        diaSemana: j.diaSemana,
        horaInicio: j.horaInicio,
        horaFin: j.horaFin,
        cantidadRequerida: j.cantidadRequerida,
        asignados: j.asignados,
        valoracionPendiente: j.valoracionPendiente,
      })),
    })),
    catalogoBecarios: datos.catalogoBecarios,
    dependencias: datos.dependencias,
  });
}

export async function obtenerSolicitudStaffDetalleService(
  actor: ActorContext,
  solicitudId: string,
): Promise<ServiceResult<SolicitudesStaffResponse['solicitudes'][number]>> {
  if (actor.rol !== 'ADMIN' && actor.rol !== 'DEPENDENCIA') {
    return fail('FORBIDDEN', 'No autorizado.');
  }
  const datos = await obtenerDatosSolicitudesStaff(actor.rol, actor.id, { id: solicitudId });
  const encontrada = datos.solicitudes[0];
  if (!encontrada) {
    return fail('NOT_FOUND', 'La solicitud no existe o no tienes acceso.');
  }
  return ok({
    id: encontrada.id,
    nombreEvento: encontrada.nombreEvento,
    descripcion: encontrada.descripcion,
    estado: encontrada.estado,
    observacionAdmin: encontrada.observacionAdmin,
    dependencia: encontrada.dependencia,
    jornadas: encontrada.jornadas.map((j) => ({
      id: j.id,
      orden: j.orden,
      fechaIso: fechaYmdBogota(j.fecha),
      fechaTexto: j.fechaTexto,
      diaSemana: j.diaSemana,
      horaInicio: j.horaInicio,
      horaFin: j.horaFin,
      cantidadRequerida: j.cantidadRequerida,
      asignados: j.asignados,
      valoracionPendiente: j.valoracionPendiente,
    })),
  });
}

export async function crearSolicitudStaffService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN' && actor.rol !== 'DEPENDENCIA') {
    return fail('FORBIDDEN', 'No autorizado para crear solicitudes Staff.');
  }

  const parsed = CrearSolicitudStaffRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos de la solicitud.',
    );
  }

  const jornadasValidadas: Array<{
    fecha: Date;
    horaInicio: string;
    horaFin: string;
    cantidadRequerida: number;
  }> = [];

  for (const j of parsed.data.jornadas) {
    const fecha = parseFechaBogota(j.fecha);
    if (Number.isNaN(fecha.getTime())) {
      return fail(
        'VALIDATION_ERROR',
        'La fecha de la jornada no existe en el calendario.',
      );
    }
    if (!HORAS.includes(j.horaInicio)) {
      return fail('VALIDATION_ERROR', 'Selecciona la hora de inicio.');
    }
    if (!HORAS.includes(j.horaFin)) {
      return fail('VALIDATION_ERROR', 'Selecciona la hora de finalización.');
    }
    const ini = toMin(j.horaInicio);
    const fin = toMin(j.horaFin);
    if (ini === null || fin === null || fin <= ini) {
      return fail(
        'VALIDATION_ERROR',
        'En cada jornada, la hora de finalización debe ser posterior a la hora de inicio.',
      );
    }
    jornadasValidadas.push({
      fecha,
      horaInicio: j.horaInicio,
      horaFin: j.horaFin,
      cantidadRequerida: j.cantidadRequerida,
    });
  }

  if (actor.rol === 'DEPENDENCIA') {
    const hoy = fechaYmdBogota(new Date());
    if (jornadasValidadas.some((j) => fechaYmdBogota(j.fecha) < hoy)) {
      return fail(
        'VALIDATION_ERROR',
        'Las jornadas deben programarse desde el día actual en adelante.',
      );
    }
  }

  const dependencia = await db.dependencia.findFirst({
    where:
      actor.rol === 'DEPENDENCIA'
        ? { usuarioId: actor.id, activa: true }
        : { id: parsed.data.dependenciaId, activa: true },
    select: { id: true },
  });
  if (!dependencia) {
    return fail('NOT_FOUND', 'No se encontró una dependencia activa asociada.');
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

  const primera = jornadasValidadas[0];
  const totalRequeridos = jornadasValidadas.reduce(
    (acc, j) => acc + j.cantidadRequerida,
    0,
  );

  const creada = await db.solicitudStaff.create({
    data: {
      dependenciaId: dependencia.id,
      periodoId: periodoActivo.id,
      nombreEvento: parsed.data.nombreEvento,
      fecha: primera.fecha,
      horaInicio: primera.horaInicio,
      horaFin: primera.horaFin,
      cantidadRequerida: totalRequeridos,
      descripcion: parsed.data.descripcion,
      jornadas: {
        create: jornadasValidadas.map((j, idx) => ({
          orden: idx + 1,
          fecha: j.fecha,
          horaInicio: j.horaInicio,
          horaFin: j.horaFin,
          cantidadRequerida: j.cantidadRequerida,
        })),
      },
    },
    select: { id: true },
  });

  return ok({
    id: creada?.id ?? '',
    mensaje:
      'Solicitud enviada. Directiva OP-A revisará la disponibilidad y asignará el listado por jornada.',
  });
}

export async function aprobarSolicitudStaffService(
  actor: ActorContext,
  solicitudId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede aprobar solicitudes.');
  }

  const parsed = AprobarSolicitudStaffRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ??
        'Cada jornada debe tener al menos un becario cargado antes de aprobar.',
    );
  }

  const filas: { solicitudId: string; jornadaId: string; becarioId: string }[] = [];
  for (const item of parsed.data.asignacionesPorJornada) {
    const unicos = Array.from(new Set(item.becarioIds.filter(Boolean)));
    if (unicos.length === 0) {
      return fail(
        'VALIDATION_ERROR',
        'Cada jornada debe tener al menos un becario cargado antes de aprobar.',
      );
    }
    for (const becarioId of unicos) {
      filas.push({ solicitudId, jornadaId: item.jornadaId, becarioId });
    }
  }

  if (filas.length === 0) {
    return fail('VALIDATION_ERROR', 'Pega o selecciona al menos un becario antes de aprobar.');
  }

  const resultadoTx = await db.$transaction(async (tx) => {
    const jornadasDB = await tx.solicitudStaffJornada.findMany({
      where: { solicitudId },
      select: { id: true },
    });
    let mapaJornadaId = new Set(jornadasDB.map((j) => j.id));
    let idJornadaFallback: string | null = null;

    if (jornadasDB.length === 0) {
      const sol = await tx.solicitudStaff.findUnique({ where: { id: solicitudId } });
      if (!sol) {
        return fail('NOT_FOUND', 'La solicitud no existe.');
      }
      const creada = await tx.solicitudStaffJornada.create({
        data: {
          solicitudId: sol.id,
          orden: 1,
          fecha: sol.fecha,
          horaInicio: sol.horaInicio,
          horaFin: sol.horaFin,
          cantidadRequerida: sol.cantidadRequerida,
        },
      });
      idJornadaFallback = creada.id;
      mapaJornadaId = new Set([creada.id]);
    } else if (filas.some((f) => !mapaJornadaId.has(f.jornadaId))) {
      return fail('VALIDATION_ERROR', 'Hay jornadas que no pertenecen a esta solicitud.');
    }

    const becarioIdsUnicosTx = Array.from(new Set(filas.map((f) => f.becarioId)));
    const becariosActivos = await tx.becario.findMany({
      where: { id: { in: becarioIdsUnicosTx }, usuario: { activo: true } },
      select: { id: true, usuarioId: true },
    });
    if (becariosActivos.length !== becarioIdsUnicosTx.length) {
      return fail(
        'VALIDATION_ERROR',
        'Uno o más becarios seleccionados no existen o están inactivos.',
      );
    }

    const filasNormalizadas = filas.map((f) => ({
      solicitudId: f.solicitudId,
      jornadaId: mapaJornadaId.has(f.jornadaId) ? f.jornadaId : idJornadaFallback!,
      becarioId: f.becarioId,
    }));

    const existentes = await tx.solicitudStaffBecario.findMany({
      where: { solicitudId },
      select: { id: true, jornadaId: true, becarioId: true },
    });
    const nuevasClaves = new Set(
      filasNormalizadas.map((f) => `${f.jornadaId}:${f.becarioId}`),
    );
    const existentesClaves = new Set(
      existentes.map((e) => `${e.jornadaId ?? ''}:${e.becarioId}`),
    );

    const idsEliminar = existentes
      .filter((e) => !nuevasClaves.has(`${e.jornadaId ?? ''}:${e.becarioId}`))
      .map((e) => e.id);
    if (idsEliminar.length > 0) {
      await tx.solicitudStaffBecario.deleteMany({ where: { id: { in: idsEliminar } } });
    }

    const porInsertar = filasNormalizadas.filter(
      (f) => !existentesClaves.has(`${f.jornadaId}:${f.becarioId}`),
    );
    if (porInsertar.length > 0) {
      await tx.solicitudStaffBecario.createMany({ data: porInsertar, skipDuplicates: true });
    }

    await tx.solicitudStaff.update({
      where: { id: solicitudId },
      data: {
        estado: 'APROBADA',
        observacionAdmin: parsed.data.observacionAdmin?.trim() || null,
      },
    });
    return ok({ usuarioIds: becariosActivos.map((b) => b.usuarioId).filter(Boolean) });
  });

  if (!resultadoTx.ok) return resultadoTx;

  const solInfo = await db.solicitudStaff.findUnique({
    where: { id: solicitudId },
    select: { nombreEvento: true, dependencia: { select: { nombre: true } } },
  });
  if (solInfo && resultadoTx.data.usuarioIds.length > 0) {
    notificarUsuariosPush(resultadoTx.data.usuarioIds, {
      title: 'Nuevo Apoyo Staff asignado',
      body: `Fuiste asignado a "${solInfo.nombreEvento}" (${solInfo.dependencia.nombre}).`,
      data: { tipo: 'apoyo_staff', solicitudId },
    });
  }

  return ok({
    ok: true,
    mensaje: `Solicitud aprobada y listado enviado (${filas.length} asignación(es) en ${parsed.data.asignacionesPorJornada.length} jornada(s)).`,
  });
}

export async function rechazarSolicitudStaffService(
  actor: ActorContext,
  solicitudId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede rechazar solicitudes.');
  }

  const parsed = RechazarSolicitudStaffRequestSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const rechazada = await db.$transaction(async (tx) => {
    const sol = await tx.solicitudStaff.findUnique({
      where: { id: solicitudId },
      select: { estado: true },
    });
    if (!sol) return fail('NOT_FOUND', 'La solicitud no existe.');
    if (sol.estado === 'APROBADA') {
      const evaluadas = await tx.solicitudStaffBecario.count({
        where: { solicitudId, calificacion: { not: null } },
      });
      if (evaluadas > 0) {
        return fail(
          'CONFLICT',
          'No se puede rechazar una solicitud aprobada que ya tiene valoraciones registradas.',
        );
      }
    }
    await tx.solicitudStaffBecario.deleteMany({ where: { solicitudId } });
    await tx.solicitudStaff.update({
      where: { id: solicitudId },
      data: {
        estado: 'RECHAZADA',
        observacionAdmin: parsed.data.observacionAdmin?.trim() || null,
      },
    });
    return ok({ ok: true as const });
  });

  if (!rechazada.ok) return rechazada;
  return ok({ ok: true, mensaje: 'Solicitud marcada como rechazada.' });
}

export async function eliminarSolicitudStaffService(
  actor: ActorContext,
  solicitudId: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede eliminar solicitudes.');
  }
  const solicitud = await db.solicitudStaff.findUnique({
    where: { id: solicitudId },
    select: { estado: true },
  });
  if (!solicitud) {
    return fail('NOT_FOUND', 'La solicitud no existe.');
  }
  if (solicitud.estado === 'APROBADA') {
    return fail(
      'CONFLICT',
      'No se puede eliminar físicamente una solicitud aprobada para preservar su historial.',
    );
  }
  await db.solicitudStaff.deleteMany({ where: { id: solicitudId } });
  return ok({ ok: true, mensaje: 'Solicitud eliminada.' });
}

export async function guardarEvaluacionesJornadaService(
  actor: ActorContext,
  solicitudId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  const parsed = GuardarValoracionesStaffRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Datos de valoración inválidos.',
    );
  }

  const { jornadaId, evaluaciones } = parsed.data;
  const solicitud = await db.solicitudStaff.findUnique({
    where: { id: solicitudId },
    select: {
      id: true,
      estado: true,
      dependencia: { select: { usuarioId: true, esInstitucional: true } },
    },
  });

  if (!solicitud) {
    return fail('NOT_FOUND', 'La solicitud no existe.');
  }
  if (solicitud.estado !== 'APROBADA') {
    return fail(
      'CONFLICT',
      'Solo se pueden evaluar becarios en solicitudes aprobadas.',
    );
  }
  const esPropiaDeOpa =
    actor.rol === 'ADMIN' && solicitud.dependencia.esInstitucional;
  const esPropiaDeDependencia =
    actor.rol === 'DEPENDENCIA' && solicitud.dependencia.usuarioId === actor.id;

  if (!esPropiaDeOpa && !esPropiaDeDependencia) {
    return fail(
      'FORBIDDEN',
      'Solo la dependencia solicitante (o Directiva OP-A en sus asignaciones propias) puede valorar este Staff.',
    );
  }

  const jornadaValida = await db.solicitudStaffJornada.findFirst({
    where: { id: jornadaId, solicitudId },
    select: { id: true },
  });
  if (!jornadaValida) {
    return fail('VALIDATION_ERROR', 'La jornada no pertenece a esta solicitud.');
  }

  const ahora = new Date();
  await db.$transaction(
    evaluaciones.map((ev) =>
      db.solicitudStaffBecario.updateMany({
        where: {
          solicitudId,
          becarioId: ev.becarioId,
          jornadaId,
        },
        data: {
          calificacion: ev.calificacion,
          observacion: ev.observacion?.trim() || null,
          evaluadoEn: ahora,
        },
      }),
    ),
  );

  return ok({
    ok: true,
    mensaje: `Se guardaron ${evaluaciones.length} valoración(es) correctamente.`,
  });
}

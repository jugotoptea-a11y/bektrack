import {
  CrearEventoRequestSchema,
  EditarEventoRequestSchema,
  type AdminInicioResponse,
  type BecarioInicioResponse,
  type CalendarioResponse,
  type EventoDetalle,
  type EventoResumen,
  type QrLoteResponse,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { fechaYmdBogota, hoyBogotaYmd, parseFechaBogota } from '@/lib/fechas';
import {
  filtroPeriodoPrisma,
  obtenerPeriodoActivo,
  resolverPeriodoConsulta,
} from '@/lib/periodo';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import {
  detalleEvento,
  historialBecarioPorId,
  itemsCalendarioAdmin,
  itemsCalendarioBecario,
  itemsCalendarioDependencia,
} from './queries';
import { emitirLoteTokensQr } from './token';

function mapearPeriodo(p: { id: string; codigo: string; nombre: string; activo: boolean }) {
  return { id: p.id, codigo: p.codigo, nombre: p.nombre, activo: p.activo };
}

export async function resolverListaCongeladaConvocatoria(
  tipo: 'GENERAL' | 'PROMOCION' | 'PROGRAMA' | 'MUNICIPIO' | 'MANUAL',
  filtroValor: string,
  becariosManuales: string[],
): Promise<ServiceResult<{ becarioIds: string[]; criterioConvocatoria: string }>> {
  if (tipo === 'MANUAL') {
    const ids = becariosManuales.map((s) => s.trim()).filter(Boolean);
    if (ids.length === 0) {
      return fail(
        'VALIDATION_ERROR',
        'Selecciona al menos un becario en la convocatoria manual.',
      );
    }
    const validos = await db.becario.findMany({
      where: { id: { in: ids }, usuario: { activo: true } },
      select: { id: true },
    });
    return ok({
      becarioIds: validos.map((b) => b.id),
      criterioConvocatoria: `Selección manual (${validos.length})`,
    });
  }

  if (tipo === 'PROMOCION') {
    if (!filtroValor) {
      return fail('VALIDATION_ERROR', 'Selecciona una promoción para la convocatoria.');
    }
    const becarios = await db.becario.findMany({
      where: { promocion: filtroValor, usuario: { activo: true } },
      select: { id: true },
    });
    return ok({
      becarioIds: becarios.map((b) => b.id),
      criterioConvocatoria: `Promoción: ${filtroValor} (${becarios.length})`,
    });
  }

  if (tipo === 'PROGRAMA') {
    if (!filtroValor) {
      return fail(
        'VALIDATION_ERROR',
        'Selecciona una carrera/programa para la convocatoria.',
      );
    }
    const becarios = await db.becario.findMany({
      where: { programa: filtroValor, usuario: { activo: true } },
      select: { id: true },
    });
    return ok({
      becarioIds: becarios.map((b) => b.id),
      criterioConvocatoria: `Programa: ${filtroValor} (${becarios.length})`,
    });
  }

  if (tipo === 'MUNICIPIO') {
    if (!filtroValor) {
      return fail('VALIDATION_ERROR', 'Selecciona un municipio para la convocatoria.');
    }
    const becarios = await db.becario.findMany({
      where: { municipio: filtroValor, usuario: { activo: true } },
      select: { id: true },
    });
    return ok({
      becarioIds: becarios.map((b) => b.id),
      criterioConvocatoria: `Municipio: ${filtroValor} (${becarios.length})`,
    });
  }

  const todos = await db.becario.findMany({
    where: { usuario: { activo: true } },
    select: { id: true },
  });
  return ok({
    becarioIds: todos.map((b) => b.id),
    criterioConvocatoria: `General (${todos.length} becarios)`,
  });
}

export async function obtenerLoteQrBecarioService(
  actor: ActorContext,
): Promise<ServiceResult<QrLoteResponse>> {
  if (actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Solo los becarios pueden generar códigos QR personales.');
  }
  const becarioId =
    actor.becarioId ??
    (
      await db.becario.findUnique({
        where: { usuarioId: actor.id },
        select: { id: true },
      })
    )?.id;

  if (!becarioId) {
    return fail('NOT_FOUND', 'Tu usuario no tiene ficha de becario.');
  }

  return ok(emitirLoteTokensQr(becarioId));
}

export async function listarEventosAdminService(
  actor: ActorContext,
  opciones?: { periodoCodigo?: string; soloActivos?: boolean },
): Promise<
  ServiceResult<{
    periodo: CalendarioResponse['periodo'];
    periodosVisibles: CalendarioResponse['periodosVisibles'];
    eventos: EventoResumen[];
  }>
> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede consultar todos los eventos.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'ADMIN',
    opciones?.periodoCodigo,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const eventos = await db.evento.findMany({
    where: {
      ...wherePeriodo,
      ...(opciones?.soloActivos ? { estado: 'ACTIVA' } : {}),
    },
    orderBy: [{ fecha: 'desc' }, { creadoEn: 'desc' }],
    include: {
      _count: { select: { convocados: true, escaneos: true } },
    },
  });

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    eventos: eventos.map((e) => ({
      id: e.id,
      nombre: e.nombre,
      fechaIso: fechaYmdBogota(e.fecha),
      horaInicio: e.horaInicio,
      horaFin: e.horaFin,
      lugar: e.lugar,
      notas: e.notas,
      estado: e.estado,
      criterioConvocatoria: e.criterioConvocatoria,
      convocadosCount: e._count.convocados,
      escaneosCount: e._count.escaneos,
    })),
  });
}

export async function obtenerDetalleEventoService(
  actor: ActorContext,
  eventoId: string,
): Promise<ServiceResult<EventoDetalle>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A consulta el detalle de asistencia.');
  }
  const detalle = await detalleEvento(eventoId);
  if (!detalle) {
    return fail('NOT_FOUND', 'Evento no encontrado.');
  }

  return ok({
    evento: {
      id: detalle.evento.id,
      nombre: detalle.evento.nombre,
      fechaIso: fechaYmdBogota(detalle.evento.fecha),
      horaInicio: detalle.evento.horaInicio,
      horaFin: detalle.evento.horaFin,
      lugar: detalle.evento.lugar,
      notas: detalle.evento.notas,
      estado: detalle.evento.estado,
      criterioConvocatoria: detalle.evento.criterioConvocatoria,
    },
    conteo: {
      completa: detalle.conteo.COMPLETA,
      parcial: detalle.conteo.PARCIAL,
      ausente: detalle.conteo.AUSENTE,
      total: detalle.filas.length,
    },
    filas: detalle.filas.map((f) => ({
      becarioId: f.becarioId,
      nombre: f.nombre,
      documento: f.documento,
      programa: f.programa,
      inicioIso: f.inicio ? f.inicio.toISOString() : null,
      finIso: f.fin ? f.fin.toISOString() : null,
      horas: f.horas,
      estado: f.estado,
    })),
  });
}

export async function crearEventoService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string; criterioConvocatoria: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona eventos y asistencia.');
  }

  const parsed = CrearEventoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos del evento.',
    );
  }

  const fecha = parseFechaBogota(parsed.data.fecha);
  if (Number.isNaN(fecha.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha inválida.');
  }

  const convocatoria = await resolverListaCongeladaConvocatoria(
    parsed.data.tipoConvocatoria,
    parsed.data.filtroValor,
    parsed.data.becariosManuales,
  );
  if (!convocatoria.ok) return convocatoria;

  let periodoActivo: { id: string };
  try {
    periodoActivo = await obtenerPeriodoActivo();
  } catch (err) {
    return fail(
      'CONFLICT',
      err instanceof Error ? err.message : 'No hay un periodo académico activo.',
    );
  }

  const creado = await db.evento.create({
    data: {
      nombre: parsed.data.nombre,
      fecha,
      horaInicio: parsed.data.horaInicio,
      horaFin: parsed.data.horaFin,
      lugar: parsed.data.lugar,
      notas: parsed.data.notas || null,
      estado: 'ACTIVA',
      periodoId: periodoActivo.id,
      criterioConvocatoria: convocatoria.data.criterioConvocatoria,
      convocados:
        convocatoria.data.becarioIds.length > 0
          ? {
              createMany: {
                data: convocatoria.data.becarioIds.map((becarioId) => ({ becarioId })),
                skipDuplicates: true,
              },
            }
          : undefined,
    },
    select: { id: true },
  });

  return ok({
    id: creado?.id ?? '',
    criterioConvocatoria: convocatoria.data.criterioConvocatoria,
    mensaje: `Evento creado (${convocatoria.data.criterioConvocatoria}) con asistencia QR habilitada.`,
  });
}

export async function editarOReactivarEventoService(
  actor: ActorContext,
  eventoId: string,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona eventos y asistencia.');
  }
  const id = eventoId.trim();
  if (!id) return fail('VALIDATION_ERROR', 'Identificador de evento inválido.');

  const body = (input ?? {}) as Record<string, unknown>;
  if (body.accion === 'REACTIVAR') {
    await db.evento.update({
      where: { id },
      data: { estado: 'ACTIVA' },
    });
    return ok({ id, mensaje: 'Evento reactivado.' });
  }

  const parsed = EditarEventoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos del evento.',
    );
  }

  const fecha = parseFechaBogota(parsed.data.fecha);
  if (Number.isNaN(fecha.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha inválida.');
  }

  let nuevaConvocatoria: { becarioIds: string[]; criterioConvocatoria: string } | null = null;
  if (parsed.data.actualizarConvocados) {
    const conv = await resolverListaCongeladaConvocatoria(
      parsed.data.tipoConvocatoria,
      parsed.data.filtroValor,
      parsed.data.becariosManuales,
    );
    if (!conv.ok) return conv;
    nuevaConvocatoria = conv.data;
  }

  await db.$transaction(async (tx) => {
    await tx.evento.update({
      where: { id },
      data: {
        nombre: parsed.data.nombre,
        fecha,
        horaInicio: parsed.data.horaInicio,
        horaFin: parsed.data.horaFin,
        lugar: parsed.data.lugar,
        notas: parsed.data.notas || null,
        ...(nuevaConvocatoria
          ? { criterioConvocatoria: nuevaConvocatoria.criterioConvocatoria }
          : {}),
      },
    });
    if (nuevaConvocatoria) {
      await tx.eventoConvocado.deleteMany({ where: { eventoId: id } });
      if (nuevaConvocatoria.becarioIds.length > 0) {
        await tx.eventoConvocado.createMany({
          data: nuevaConvocatoria.becarioIds.map((becarioId) => ({
            eventoId: id,
            becarioId,
          })),
          skipDuplicates: true,
        });
      }
    }
  });

  return ok({ id, mensaje: 'Evento actualizado.' });
}

export async function eliminarOCancelarEventoService(
  actor: ActorContext,
  eventoId: string,
): Promise<ServiceResult<{ id: string; cancelado: boolean; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona eventos y asistencia.');
  }
  const totalEscaneos = await db.escaneo.count({ where: { eventoId } });
  if (totalEscaneos > 0) {
    await db.evento.update({
      where: { id: eventoId },
      data: { estado: 'CANCELADA' },
    });
    return ok({
      id: eventoId,
      cancelado: true,
      mensaje: 'Evento marcado como CANCELADA preservando los escaneos QR.',
    });
  }

  await db.evento.deleteMany({ where: { id: eventoId } });
  return ok({ id: eventoId, cancelado: false, mensaje: 'Evento eliminado.' });
}

export async function obtenerCalendarioPorRolService(
  actor: ActorContext,
  opciones?: { periodoCodigo?: string; proyectoId?: string },
): Promise<ServiceResult<CalendarioResponse>> {
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    actor.rol,
    opciones?.periodoCodigo,
  );
  const periodoId = seleccionado?.id ?? null;

  let items =
    actor.rol === 'ADMIN'
      ? await itemsCalendarioAdmin(periodoId)
      : actor.rol === 'BECARIO'
        ? await itemsCalendarioBecario(actor.id, periodoId)
        : await itemsCalendarioDependencia(actor.id, periodoId);

  if (opciones?.proyectoId) {
    items = items.filter((item) => item.proyectoId === opciones.proyectoId);
  }

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    items,
  });
}

export async function obtenerInicioBecarioService(
  actor: ActorContext,
): Promise<ServiceResult<BecarioInicioResponse>> {
  if (actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Esta vista es exclusiva para becarios.');
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: actor.id },
    select: {
      id: true,
      documento: true,
      programa: true,
      semestre: true,
      horasRequeridas: true,
      dependenciasAsignadas: {
        where: { fechaFin: null },
        take: 1,
        select: { dependencia: { select: { nombre: true } } },
      },
    },
  });
  if (!becario) {
    return fail('NOT_FOUND', 'No se encontró tu ficha de becario.');
  }

  const { seleccionado } = await resolverPeriodoConsulta('BECARIO');
  const periodoId = seleccionado?.id ?? null;
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [
    horasAgg,
    cantidadStaff,
    llamadosVigentes,
    excusasPendientes,
    actasPendientesFirma,
    proyectosActivosCount,
    calendarioItems,
    historial,
  ] = await Promise.all([
    db.registroHoras.aggregate({
      where: { becarioId: becario.id, estado: { not: 'RECHAZADO' }, ...wherePeriodo },
      _sum: { horas: true },
    }),
    db.solicitudStaffBecario.count({
      where: {
        becarioId: becario.id,
        solicitud: { estado: 'APROBADA', ...wherePeriodo },
      },
    }),
    db.llamadoAtencion.count({
      where: { becarioId: becario.id, estado: 'VIGENTE', ...wherePeriodo },
    }),
    db.excusa.count({
      where: { becarioId: becario.id, estado: 'PENDIENTE', ...wherePeriodo },
    }),
    db.actaCompromiso.count({
      where: {
        becarioId: becario.id,
        estado: 'PENDIENTE',
        visibleBecario: true,
        emitidaEn: { not: null },
        archivoStorageKey: { not: null },
        revocadaEn: null,
        ...wherePeriodo,
      },
    }),
    db.proyecto.count({
      where: {
        archivado: false,
        ...wherePeriodo,
        miembros: { some: { becarioId: becario.id, activo: true } },
      },
    }),
    itemsCalendarioBecario(actor.id, periodoId),
    historialBecarioPorId(becario.id, periodoId),
  ]);

  const horasRegistro = Number(horasAgg._sum.horas ?? 0);
  const porcentaje = Math.min(
    100,
    Math.round((horasRegistro / becario.horasRequeridas) * 100),
  );
  const hoy = hoyBogotaYmd();

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    becario: {
      id: becario.id,
      documento: becario.documento,
      programa: becario.programa,
      semestre: becario.semestre,
      dependenciaActiva: becario.dependenciasAsignadas[0]?.dependencia.nombre ?? null,
    },
    resumenHoras: {
      horasRegistro,
      requeridas: becario.horasRequeridas,
      porcentaje,
      cantidadStaff,
    },
    disciplinaResumen: {
      llamadosVigentes,
      excusasPendientes,
      actasPendientesFirma,
    },
    proyectosActivosCount,
    proximosEventos: calendarioItems.filter((i) => i.fechaIso >= hoy).slice(0, 6),
    historialAsistencia: historial.slice(0, 15).map((h) => ({
      id: h.id,
      nombre: h.nombre,
      fechaIso: fechaYmdBogota(h.fecha),
      horaInicio: h.horaInicio,
      horaFin: h.horaFin,
      lugar: h.lugar,
      estadoAsistencia: h.estadoAsistencia,
      estadoEvento: h.estadoEvento,
    })),
  });
}

export async function obtenerInicioAdminService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<AdminInicioResponse>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A accede al inicio administrativo.');
  }

  const { seleccionado } = await resolverPeriodoConsulta('ADMIN', periodoCodigo);
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [
    becariosActivos,
    solicitudesStaffPendientes,
    horasAgg,
    tareasPendientes,
    eventosActivos,
    excusasPendientes,
    proyectosActivos,
  ] = await Promise.all([
    db.becario.count({ where: { usuario: { activo: true } } }),
    db.solicitudStaff.count({ where: { estado: 'PENDIENTE', ...wherePeriodo } }),
    db.registroHoras.aggregate({
      where: { estado: { not: 'RECHAZADO' }, ...wherePeriodo },
      _sum: { horas: true },
    }),
    db.tarea.count({ where: { estado: { not: 'COMPLETADA' } } }),
    db.evento.count({ where: { estado: 'ACTIVA', ...wherePeriodo } }),
    db.excusa.count({ where: { estado: 'PENDIENTE', ...wherePeriodo } }),
    db.proyecto.count({
      where: {
        archivado: false,
        estado: { notIn: ['FINALIZADO', 'CANCELADO'] },
        ...wherePeriodo,
      },
    }),
  ]);

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    kpis: {
      becariosActivos,
      solicitudesStaffPendientes,
      horasSocialesAcumuladas: Number(horasAgg._sum.horas ?? 0),
      tareasPendientes,
      eventosActivos,
      excusasPendientes,
      proyectosActivos,
    },
  });
}

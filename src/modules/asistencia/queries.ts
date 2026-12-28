import { db } from '@/lib/db';
import { fechaYmdBogota } from '@/lib/fechas';
import { solicitudesAsignadasBecario } from '@/modules/solicitudes-staff/becario';
import { estadoAsistencia, contarAsistencia, horasEntre } from './resumen';

import type { ItemCalendario } from '@/components/calendario/types';
export type { ItemCalendario } from '@/components/calendario/types';
export { fechaYmdBogota };

/** Becarios convocados (lista congelada si existe; legacy = todos los activos) con su asistencia. */
export async function detalleEvento(eventoId: string) {
  const [evento, convocados] = await Promise.all([
    db.evento.findUnique({ where: { id: eventoId } }),
    db.eventoConvocado.findMany({
      where: { eventoId },
      select: { becarioId: true },
    }),
  ]);
  if (!evento) return null;

  const idsConvocados = convocados.map((c) => c.becarioId);
  const whereBecarios =
    idsConvocados.length > 0 || evento.criterioConvocatoria !== null
      ? {
          OR: [
            { id: { in: idsConvocados } },
            { escaneos: { some: { eventoId } } },
          ],
        }
        : { usuario: { activo: true } };

  const becarios = await db.becario.findMany({
    where: whereBecarios,
    orderBy: { usuario: { nombre: 'asc' } },
    select: {
      id: true,
      documento: true,
      programa: true,
      usuario: { select: { nombre: true } },
      escaneos: { where: { eventoId }, select: { tipo: true, fecha: true } },
    },
  });

  const filas = becarios.map((b) => {
    const inicio = b.escaneos.find((e) => e.tipo === 'INICIO')?.fecha;
    const fin = b.escaneos.find((e) => e.tipo === 'FIN')?.fecha;
    return {
      becarioId: b.id,
      nombre: b.usuario.nombre,
      documento: b.documento,
      programa: b.programa,
      inicio,
      fin,
      horas: horasEntre(inicio, fin),
      estado: estadoAsistencia(b.escaneos.map((e) => e.tipo)),
    };
  });
  return { evento, filas, conteo: contarAsistencia(filas.map((f) => f.estado)) };
}

const PERIODO_VACIO = '__sin_periodo__';

function wherePeriodo(periodoId?: string | null) {
  if (periodoId === undefined) return {};
  return { periodoId: periodoId ?? PERIODO_VACIO };
}

export async function historialBecarioPorId(
  becarioId: string,
  periodoId?: string | null,
) {
  const eventos = await db.evento.findMany({
    where: {
      ...wherePeriodo(periodoId),
      OR: [
        { convocados: { none: {} }, criterioConvocatoria: null },
        { convocados: { some: { becarioId } } },
      ],
    },
    orderBy: { fecha: 'desc' },
    take: 50,
    select: {
      id: true,
      nombre: true,
      fecha: true,
      horaInicio: true,
      horaFin: true,
      lugar: true,
      estado: true,
      escaneos: { where: { becarioId }, select: { tipo: true, fecha: true } },
    },
  });
  // estado representa la asistencia del becario y estadoEvento el estado de la reunión.
  return eventos.map((e) => ({
    ...e,
    estadoAsistencia: estadoAsistencia(e.escaneos.map((s) => s.tipo)),
    estado: estadoAsistencia(e.escaneos.map((s) => s.tipo)),
    estadoEvento: e.estado,
  }));
}

export async function historialBecario(
  usuarioId: string,
  periodoId?: string | null,
) {
  const becario = await db.becario.findUnique({
    where: { usuarioId },
    select: { id: true },
  });
  if (!becario) return [];
  return historialBecarioPorId(becario.id, periodoId);
}

/** Solo jornadas aprobadas de la dependencia activa del usuario. */
export async function itemsCalendarioDependencia(
  usuarioId: string,
  periodoId?: string | null,
): Promise<ItemCalendario[]> {
  const jornadas = await db.solicitudStaffJornada.findMany({
    where: {
      solicitud: {
        estado: 'APROBADA',
        ...wherePeriodo(periodoId),
        dependencia: { usuarioId, activa: true },
      },
    },
    orderBy: { fecha: 'asc' },
    select: {
      id: true, fecha: true, horaInicio: true, horaFin: true, orden: true,
      solicitud: { select: { nombreEvento: true, descripcion: true } },
    },
  });
  return jornadas.map((j) => ({
    id: j.id, tipo: 'STAFF', titulo: j.solicitud.nombreEvento,
    fechaIso: fechaYmdBogota(j.fecha), horaInicio: j.horaInicio, horaFin: j.horaFin,
    notas: j.solicitud.descripcion, jornadaOrden: j.orden,
  }));
}

/** Fechas de proyectos visibles para el calendario según la membresía vigente y periodo. */
async function fechasProyectos(
  usuarioId?: string,
  periodoId?: string | null,
): Promise<ItemCalendario[]> {
  const filtroPeriodo = wherePeriodo(periodoId);
  const proyectos = await db.proyecto.findMany({
    where: usuarioId
      ? {
          archivado: false,
          ...filtroPeriodo,
          miembros: { some: { activo: true, becario: { usuarioId } } },
        }
      : filtroPeriodo,
    select: {
      id: true, nombre: true, fechaInicio: true, fechaFin: true,
      etapas: { select: { id: true, titulo: true, fechaLimite: true } },
      tareas: { select: { id: true, titulo: true, fechaLimite: true } },
    },
  });
  return proyectos.flatMap((p) => {
    const base = { tipo: 'PROYECTO' as const, proyectoId: p.id, href: `/dashboard/proyectos/${encodeURIComponent(p.id)}`, horaInicio: '', horaFin: '' };
    const items: ItemCalendario[] = [
      { ...base, id: `${p.id}-inicio`, titulo: `${p.nombre} · Inicio`, fechaIso: fechaYmdBogota(p.fechaInicio), subtipo: 'INICIO' },
      { ...base, id: `${p.id}-cierre`, titulo: `${p.nombre} · Cierre`, fechaIso: fechaYmdBogota(p.fechaFin), subtipo: 'CIERRE' },
    ];
    for (const e of p.etapas) {
      if (e.fechaLimite) items.push({ ...base, id: e.id, titulo: `${p.nombre} · ${e.titulo}`, fechaIso: fechaYmdBogota(e.fechaLimite), subtipo: 'ETAPA' });
    }
    for (const t of p.tareas) {
      items.push({ ...base, id: t.id, titulo: `${p.nombre} · ${t.titulo}`, fechaIso: fechaYmdBogota(t.fechaLimite), subtipo: 'TAREA' });
    }
    return items;
  });
}

/** Feed unificado para calendario de Directiva OP-A: eventos + jornadas Staff aprobadas + proyectos del periodo. */
export async function itemsCalendarioAdmin(
  periodoId?: string | null,
): Promise<ItemCalendario[]> {
  const filtroPeriodo = wherePeriodo(periodoId);
  const [eventos, jornadasStaff, proyectos] = await Promise.all([
    db.evento.findMany({
      where: filtroPeriodo,
      orderBy: { fecha: 'asc' },
      include: {
        _count: { select: { convocados: true, escaneos: true } },
      },
    }),
    db.solicitudStaffJornada.findMany({
      where: { solicitud: { estado: 'APROBADA', ...filtroPeriodo } },
      orderBy: { fecha: 'asc' },
      include: {
        solicitud: {
          select: {
            nombreEvento: true,
            descripcion: true,
            dependencia: { select: { nombre: true, responsable: true, email: true } },
          },
        },
        _count: { select: { becarios: true } },
      },
    }),
    fechasProyectos(undefined, periodoId),
  ]);

  const itemsEventos: ItemCalendario[] = eventos.map((e) => ({
    id: e.id,
    tipo: 'EVENTO',
    titulo: e.nombre,
    fechaIso: fechaYmdBogota(e.fecha),
    horaInicio: e.horaInicio,
    horaFin: e.horaFin,
    lugar: e.lugar,
    notas: e.notas,
    estado: e.estado,
    criterioConvocatoria: e.criterioConvocatoria,
    convocadosCount: e._count.convocados,
    escaneosCount: e._count.escaneos,
  }));

  const itemsStaff: ItemCalendario[] = jornadasStaff.map((j) => ({
    id: j.id,
    tipo: 'STAFF',
    titulo: j.solicitud.nombreEvento,
    fechaIso: fechaYmdBogota(j.fecha),
    horaInicio: j.horaInicio,
    horaFin: j.horaFin,
    notas: j.solicitud.descripcion,
    jornadaOrden: j.orden,
    convocadosCount: j._count.becarios,
    dependencia: j.solicitud.dependencia,
  }));

  return [...itemsEventos, ...itemsStaff, ...proyectos].sort((a, b) =>
    `${a.fechaIso} ${a.horaInicio}`.localeCompare(`${b.fechaIso} ${b.horaInicio}`),
  );
}

/** Feed unificado para calendario de Becario: sus reuniones convocadas + apoyos Staff + proyectos del periodo. */
export async function itemsCalendarioBecario(
  usuarioId: string,
  periodoId?: string | null,
): Promise<ItemCalendario[]> {
  const becario = await db.becario.findUnique({
    where: { usuarioId },
    select: { id: true },
  });
  if (!becario) return [];

  const filtroPeriodo = wherePeriodo(periodoId);
  const [eventos, solicitudes, proyectos] = await Promise.all([
    db.evento.findMany({
      where: {
        ...filtroPeriodo,
        OR: [
          { convocados: { none: {} }, criterioConvocatoria: null },
          { convocados: { some: { becarioId: becario.id } } },
        ],
      },
      orderBy: { fecha: 'asc' },
      select: {
        id: true,
        nombre: true,
        fecha: true,
        horaInicio: true,
        horaFin: true,
        lugar: true,
        notas: true,
        estado: true,
      },
    }),
    solicitudesAsignadasBecario(usuarioId, periodoId),
    fechasProyectos(usuarioId, periodoId),
  ]);

  const itemsEventos: ItemCalendario[] = eventos.map((e) => ({
    id: e.id,
    tipo: 'EVENTO',
    titulo: e.nombre,
    fechaIso: fechaYmdBogota(e.fecha),
    horaInicio: e.horaInicio,
    horaFin: e.horaFin,
    lugar: e.lugar,
    notas: e.notas,
    estado: e.estado,
  }));

  const itemsStaff: ItemCalendario[] = [];
  for (const sol of solicitudes) {
    for (const j of sol.jornadas) {
      if (!j.estoyAsignado) continue;
      itemsStaff.push({
        id: j.id,
        tipo: 'STAFF',
        titulo: sol.nombreEvento,
        fechaIso: fechaYmdBogota(new Date(j.fechaIso)),
        horaInicio: j.horaInicio,
        horaFin: j.horaFin,
        notas: sol.descripcion,
        jornadaOrden: j.orden,
        dependencia: sol.dependencia,
      });
    }
  }

  return [...itemsEventos, ...itemsStaff, ...proyectos].sort((a, b) =>
    `${a.fechaIso} ${a.horaInicio}`.localeCompare(`${b.fechaIso} ${b.horaInicio}`),
  );
}

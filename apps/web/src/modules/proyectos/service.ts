import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  ActualizarEstadoProyectoTareaRequestSchema,
  CrearEtapaProyectoRequestSchema,
  CrearProyectoRequestSchema,
  CrearProyectoTareaRequestSchema,
  EditarEtapaProyectoRequestSchema,
  GestionProyectoRequestSchema,
  ProyectoEvidenciaEnlaceRequestSchema,
  ProyectoEvidenciaUploadCommitRequestSchema,
  ProyectoEvidenciaUploadIntentRequestSchema,
  ReordenarEtapaRequestSchema,
  RevisarEtapaRequestSchema,
  VincularMiembroProyectoRequestSchema,
  type ProyectoDetalleResponse,
  type ProyectosCargaResponse,
  type ProyectosListadoResponse,
  type UploadIntentResponse,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { fechaYmdBogota, parseFechaBogota } from '@/lib/fechas';
import {
  filtroPeriodoPrisma,
  obtenerPeriodoActivoOpcional,
  resolverPeriodoConsulta,
} from '@/lib/periodo';
import { esVencida } from '@/lib/proyecto-fechas';
import {
  MAX_BYTES_ARCHIVO,
  MIMES_PERMITIDOS_PROYECTO,
  copiarObjetoR2,
  eliminarObjetoR2,
  generarUrlPrefirmadaPutR2,
  headObjetoR2,
  leerCabeceraBytesR2,
  r2Configurado,
  sanitizarNombreArchivo,
  subirObjetoR2,
  verificarMagicBytes,
} from '@/lib/r2';
import {
  CuotaR2ExcedidaError,
  LimiteUploadIntentsError,
  MAX_BYTES_PROYECTOS,
  reservarCuotaR2,
  verificarYLimpiarUploadIntentsUsuario,
} from '@/lib/r2-quota';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { requireProjectRole } from './auth';
import { detalleProyecto, listarProyectos, progresoOficial } from './queries';

const TTL_UPLOAD_INTENT_SEGUNDOS = 300;
const ETAPAS_PLANTILLA = [
  'Planificación y reunión inicial',
  'Cotizaciones y presupuesto',
  'Ejecución y seguimiento',
  'Entregable final y cierre',
];

function mapearPeriodo(p: { id: string; codigo: string; nombre: string; activo: boolean }) {
  return { id: p.id, codigo: p.codigo, nombre: p.nombre, activo: p.activo };
}

/** Valida un enlace externo: solo https:, longitud <= 2048, sin credenciales y sin hosts/IP privados. */
export function validarUrlExterna(raw: string): string | null {
  if (raw.length > 2048) {
    return 'El enlace excede la longitud máxima permitida (2048 caracteres).';
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return 'URL externa inválida.';
  }
  if (url.protocol !== 'https:') return 'Solo se permiten enlaces https:.';
  if (url.username || url.password) return 'El enlace no debe incluir credenciales.';

  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) {
    return 'El enlace apunta a un host privado.';
  }
  const sinCorchetes =
    host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (sinCorchetes.includes(':')) {
    if (
      sinCorchetes === '::1' ||
      sinCorchetes === '::' ||
      sinCorchetes.startsWith('fc') ||
      sinCorchetes.startsWith('fd') ||
      sinCorchetes.startsWith('fe8') ||
      sinCorchetes.startsWith('fe9') ||
      sinCorchetes.startsWith('fea') ||
      sinCorchetes.startsWith('feb') ||
      sinCorchetes.startsWith('::ffff:')
    ) {
      return 'El enlace apunta a una IP privada o reservada.';
    }
  }
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(sinCorchetes)) {
    const [a, b] = sinCorchetes.split('.').map(Number);
    const privada =
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a >= 224;
    if (privada) return 'El enlace apunta a una IP privada o reservada.';
  }
  return null;
}

export async function listarProyectosService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<ProyectosListadoResponse>> {
  if (actor.rol !== 'ADMIN' && actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Las dependencias no tienen acceso al módulo de proyectos.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    actor.rol,
    periodoCodigo,
  );
  const proyectos = await listarProyectos(actor.rol, actor.id, seleccionado?.id ?? null);

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    proyectos: proyectos.map((p) => ({
      id: p.id,
      nombre: p.nombre,
      estado: p.estado,
      archivado: p.archivado,
      fechaInicioIso: fechaYmdBogota(p.fechaInicio),
      fechaFinIso: fechaYmdBogota(p.fechaFin),
      periodo: p.periodo,
      conteos: p.conteos,
      progresoOficial: p.progresoOficial,
      enRevision: p.enRevision,
      rechazadas: p.rechazadas,
    })),
  });
}

export async function obtenerDetalleProyectoService(
  actor: ActorContext,
  proyectoId: string,
): Promise<ServiceResult<ProyectoDetalleResponse>> {
  if (actor.rol !== 'ADMIN' && actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'No autorizado para consultar proyectos.');
  }

  const authz = await requireProjectRole(actor.id, proyectoId, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!authz.ok) {
    return fail(
      authz.motivo === 'not_found' ? 'NOT_FOUND' : 'FORBIDDEN',
      authz.motivo === 'not_found'
        ? 'Proyecto no encontrado.'
        : 'No tienes acceso a este proyecto.',
    );
  }

  const [proyecto, tareas] = await Promise.all([
    detalleProyecto(proyectoId),
    db.proyectoTarea.findMany({
      where: { proyectoId },
      orderBy: [{ fechaLimite: 'asc' }, { creadoEn: 'desc' }],
      include: {
        asignadoA: { select: { id: true, usuario: { select: { nombre: true } } } },
      },
    }),
  ]);

  if (!proyecto) return fail('NOT_FOUND', 'Proyecto no encontrado.');

  const esAdmin = actor.rol === 'ADMIN';
  const miRolProyecto = authz.miembro?.rol ?? null;
  const puedeCargarEvidencias =
    esAdmin || miRolProyecto === 'LIDER' || miRolProyecto === 'COLIDER';

  return ok({
    id: proyecto.id,
    nombre: proyecto.nombre,
    estado: proyecto.estado,
    archivado: proyecto.archivado,
    fechaInicioIso: fechaYmdBogota(proyecto.fechaInicio),
    fechaFinIso: fechaYmdBogota(proyecto.fechaFin),
    objetivo: proyecto.objetivo,
    alcance: proyecto.alcance,
    observaciones: proyecto.observaciones,
    justificacionCierre: proyecto.justificacionCierre,
    periodo: proyecto.periodo,
    totalEtapas: proyecto.totalEtapas,
    aprobadas: proyecto.aprobadas,
    progresoOficial: proyecto.progresoOficial,
    miRolProyecto,
    puedeCargarEvidencias,
    esAdmin,
    miembros: proyecto.miembros.map((m) => ({
      id: m.id,
      becarioId: m.becario.id,
      rol: m.rol,
      nombre: m.becario.usuario.nombre,
      ...(esAdmin ? { documento: m.becario.documento } : {}),
      fechaVinculacionIso: fechaYmdBogota(m.fechaVinculacion),
    })),
    etapas: proyecto.etapas.map((e) => ({
      id: e.id,
      orden: e.orden,
      titulo: e.titulo,
      fechaLimiteIso: e.fechaLimite ? fechaYmdBogota(e.fechaLimite) : null,
      estado: e.estado,
      observacionAdmin: e.observacionAdmin,
      revisadoEnIso: e.revisadoEn ? e.revisadoEn.toISOString() : null,
    })),
    archivos: proyecto.archivos.map((a) => ({
      id: a.id,
      etapaId: a.etapaId,
      nombre: a.nombre,
      mime: a.mime,
      tamano: a.tamano,
      esArchivoR2: Boolean(a.storageKey),
      urlExterna: a.urlExterna,
      subidoPorNombre: a.subidoPor.nombre,
      creadoEnIso: a.creadoEn.toISOString(),
    })),
    tareas: tareas.map((t) => ({
      id: t.id,
      etapaId: t.etapaId,
      asignadoAId: t.asignadoA.id,
      asignadoANombre: t.asignadoA.usuario.nombre,
      titulo: t.titulo,
      descripcion: t.descripcion,
      fechaLimiteIso: fechaYmdBogota(t.fechaLimite),
      estado: t.estado,
      vencida: esVencida(t.fechaLimite, t.estado),
    })),
  });
}

export async function crearProyectoService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona proyectos.');
  }

  const parsed = CrearProyectoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos del proyecto.',
    );
  }

  const fechaInicio = parseFechaBogota(parsed.data.fechaInicio);
  const fechaFin = parseFechaBogota(parsed.data.fechaFin);
  if (Number.isNaN(fechaInicio.getTime()) || Number.isNaN(fechaFin.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha inválida.');
  }
  if (fechaFin < fechaInicio) {
    return fail(
      'VALIDATION_ERROR',
      'La fecha de fin debe ser igual o posterior a la de inicio.',
    );
  }

  const periodoActivo = await obtenerPeriodoActivoOpcional();

  const creadoId = await db.$transaction(async (tx) => {
    const proyecto = await tx.proyecto.create({
      data: {
        periodoId: periodoActivo?.id ?? null,
        nombre: parsed.data.nombre,
        fechaInicio,
        fechaFin,
        objetivo: parsed.data.objetivo,
        alcance: parsed.data.alcance,
        observaciones: parsed.data.observaciones || null,
      },
    });
    await tx.proyectoEtapa.createMany({
      data: ETAPAS_PLANTILLA.map((titulo, i) => ({
        proyectoId: proyecto.id,
        orden: i + 1,
        titulo,
      })),
    });
    return proyecto.id;
  });

  return ok({
    id: creadoId,
    mensaje: 'Proyecto creado con sus 4 etapas plantilla.',
  });
}

export async function editarProyectoService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona proyectos.');
  }

  const parsed = CrearProyectoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos del proyecto.',
    );
  }

  const fechaInicio = parseFechaBogota(parsed.data.fechaInicio);
  const fechaFin = parseFechaBogota(parsed.data.fechaFin);
  if (Number.isNaN(fechaInicio.getTime()) || Number.isNaN(fechaFin.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha inválida.');
  }

  await db.proyecto.update({
    where: { id: proyectoId },
    data: {
      nombre: parsed.data.nombre,
      fechaInicio,
      fechaFin,
      objetivo: parsed.data.objetivo,
      alcance: parsed.data.alcance,
      observaciones: parsed.data.observaciones || null,
    },
  });

  return ok({ ok: true, mensaje: 'Proyecto actualizado.' });
}

export async function archivarProyectoService(
  actor: ActorContext,
  proyectoId: string,
  archivado: boolean,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona proyectos.');
  }
  await db.proyecto.update({ where: { id: proyectoId }, data: { archivado } });
  return ok({
    ok: true,
    mensaje: archivado ? 'Proyecto archivado.' : 'Proyecto desarchivado.',
  });
}

export async function finalizarProyectoService(
  actor: ActorContext,
  proyectoId: string,
  justificacionCierre?: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede finalizar un proyecto.');
  }

  const proyecto = await db.proyecto.findUnique({
    where: { id: proyectoId },
    select: { id: true, etapas: { select: { estado: true } } },
  });
  if (!proyecto) return fail('NOT_FOUND', 'Proyecto no encontrado.');

  const aprobadas = proyecto.etapas.filter((e) => e.estado === 'APROBADO').length;
  const progreso = progresoOficial(aprobadas, proyecto.etapas.length);
  const justificacion = justificacionCierre?.trim() || null;

  if (progreso < 100 && !justificacion) {
    return fail(
      'VALIDATION_ERROR',
      'El proyecto no tiene el 100% de etapas aprobadas: ingresa una justificación para cerrarlo.',
    );
  }

  await db.proyecto.update({
    where: { id: proyectoId },
    data: { estado: 'FINALIZADO', justificacionCierre: justificacion },
  });

  return ok({ ok: true, mensaje: 'Proyecto finalizado.' });
}

export async function gestionarProyectoService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona proyectos.');
  }
  const parsed = GestionProyectoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const data = parsed.data;
  if (data.accion === 'ARCHIVAR') {
    return archivarProyectoService(actor, proyectoId, data.archivado);
  }
  if (data.accion === 'ESTADO') {
    if (data.estado === 'FINALIZADO') {
      return finalizarProyectoService(actor, proyectoId, data.justificacionCierre);
    }
    await db.proyecto.update({
      where: { id: proyectoId },
      data: { estado: data.estado },
    });
    return ok({ ok: true, mensaje: 'Estado actualizado.' });
  }

  return editarProyectoService(actor, proyectoId, data);
}

export async function vincularMiembroProyectoService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona el equipo.');
  }

  const parsed = VincularMiembroProyectoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Revisa el miembro.');
  }

  const activo = await db.proyectoMiembro.findFirst({
    where: { proyectoId, becarioId: parsed.data.becarioId, activo: true },
    select: { id: true },
  });

  if (activo) {
    await db.proyectoMiembro.update({
      where: { id: activo.id },
      data: { rol: parsed.data.rol },
    });
  } else {
    try {
      await db.proyectoMiembro.create({
        data: {
          proyectoId,
          becarioId: parsed.data.becarioId,
          rol: parsed.data.rol,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        await db.proyectoMiembro.updateMany({
          where: { proyectoId, becarioId: parsed.data.becarioId, activo: true },
          data: { rol: parsed.data.rol },
        });
      } else {
        throw e;
      }
    }
  }

  return ok({ ok: true, mensaje: 'Miembro vinculado al proyecto.' });
}

export async function desvincularMiembroProyectoService(
  actor: ActorContext,
  miembroId: string,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona el equipo.');
  }

  const miembro = await db.proyectoMiembro.update({
    where: { id: miembroId },
    data: { activo: false, fechaDesvinculacion: new Date() },
    select: { proyectoId: true },
  });

  return ok({ proyectoId: miembro.proyectoId, mensaje: 'Miembro desvinculado.' });
}

export async function crearEtapaProyectoService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona las etapas.');
  }
  const parsed = CrearEtapaProyectoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Escribe un título de etapa (mínimo 3 caracteres).',
    );
  }
  const fechaLimite = parsed.data.fechaLimite
    ? parseFechaBogota(parsed.data.fechaLimite)
    : null;
  if (fechaLimite && Number.isNaN(fechaLimite.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha límite inválida.');
  }

  await db.$transaction(async (tx) => {
    const max = await tx.proyectoEtapa.aggregate({
      where: { proyectoId },
      _max: { orden: true },
    });
    await tx.proyectoEtapa.create({
      data: {
        proyectoId,
        orden: (max._max.orden ?? 0) + 1,
        titulo: parsed.data.titulo,
        fechaLimite,
      },
    });
  });

  return ok({ ok: true, mensaje: 'Etapa creada.' });
}

export async function editarEtapaProyectoService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona las etapas.');
  }
  const parsed = EditarEtapaProyectoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Escribe un título de etapa (mínimo 3 caracteres).',
    );
  }
  const fechaLimite = parsed.data.fechaLimite
    ? parseFechaBogota(parsed.data.fechaLimite)
    : null;
  if (fechaLimite && Number.isNaN(fechaLimite.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha límite inválida.');
  }

  const etapa = await db.proyectoEtapa.update({
    where: { id: parsed.data.etapaId },
    data: { titulo: parsed.data.titulo, fechaLimite },
    select: { proyectoId: true },
  });

  return ok({ proyectoId: etapa.proyectoId, mensaje: 'Etapa actualizada.' });
}

export async function eliminarEtapaProyectoService(
  actor: ActorContext,
  etapaId: string,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona las etapas.');
  }

  const etapa = await db.proyectoEtapa.findUnique({
    where: { id: etapaId },
    select: { proyectoId: true, estado: true, _count: { select: { archivos: true } } },
  });
  if (!etapa) return fail('NOT_FOUND', 'Etapa no encontrada.');
  if (etapa.estado === 'APROBADO' || etapa._count.archivos > 0) {
    return fail(
      'CONFLICT',
      'No se puede eliminar una etapa aprobada o que ya tiene archivos.',
    );
  }

  await db.proyectoEtapa.delete({ where: { id: etapaId } });
  return ok({ proyectoId: etapa.proyectoId, mensaje: 'Etapa eliminada.' });
}

export async function reordenarEtapaProyectoService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede reordenar etapas.');
  }
  const parsed = ReordenarEtapaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Solicitud de reordenamiento inválida.');
  }

  const resultado = await db.$transaction(async (tx) => {
    const actual = await tx.proyectoEtapa.findUnique({
      where: { id: parsed.data.etapaId },
      select: { id: true, proyectoId: true, orden: true },
    });
    if (!actual) return fail('NOT_FOUND', 'Etapa no encontrada.');

    const etapas = await tx.proyectoEtapa.findMany({
      where: { proyectoId: actual.proyectoId },
      orderBy: [{ orden: 'asc' }, { id: 'asc' }],
      select: { id: true, orden: true },
    });
    const idx = etapas.findIndex((e) => e.id === actual.id);
    const destinoIdx = parsed.data.direccion === 'ARRIBA' ? idx - 1 : idx + 1;
    if (idx < 0 || destinoIdx < 0 || destinoIdx >= etapas.length) {
      return fail('CONFLICT', 'La etapa ya está en el límite del orden.');
    }

    const vecina = etapas[destinoIdx];
    await tx.proyectoEtapa.update({
      where: { id: actual.id },
      data: { orden: vecina.orden },
    });
    await tx.proyectoEtapa.update({
      where: { id: vecina.id },
      data: { orden: actual.orden },
    });
    return ok({ proyectoId: actual.proyectoId, mensaje: 'Orden de etapas actualizado.' });
  });

  return resultado;
}

export async function crearProyectoEvidenciaUploadIntentService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<UploadIntentResponse>> {
  if (!r2Configurado()) {
    return fail('SERVICE_UNAVAILABLE', 'Cloudflare R2 no está configurado.');
  }

  const parsed = ProyectoEvidenciaUploadIntentRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Datos de evidencia inválidos.',
    );
  }

  const authz = await requireProjectRole(actor.id, proyectoId, ['LIDER', 'COLIDER']);
  if (!authz.ok) {
    return fail(
      authz.motivo === 'not_found' ? 'NOT_FOUND' : 'FORBIDDEN',
      authz.motivo === 'not_found'
        ? 'Proyecto no encontrado.'
        : 'No tienes permisos para cargar evidencias en este proyecto.',
    );
  }

  const etapaId = parsed.data.etapaId ?? null;
  if (etapaId) {
    const etapa = await db.proyectoEtapa.findFirst({
      where: { id: etapaId, proyectoId },
      select: { id: true, estado: true },
    });
    if (!etapa) return fail('VALIDATION_ERROR', 'La etapa no pertenece a este proyecto.');
    if (etapa.estado === 'APROBADO') {
      return fail('CONFLICT', 'No se pueden cargar evidencias en una etapa aprobada.');
    }
  }

  const token = crypto.randomUUID();
  const storageKeyStaging = `staging/proyectos/${proyectoId}/${token}`;
  const storageKeyFinal = `proyectos/${proyectoId}/${token}`;
  const expiraEn = new Date(Date.now() + TTL_UPLOAD_INTENT_SEGUNDOS * 1000);

  let intentId = '';
  try {
    const intent = await db.$transaction(async (tx) => {
      await reservarCuotaR2(tx, 'PROYECTO', parsed.data.tamano);
      await verificarYLimpiarUploadIntentsUsuario(tx, actor.id);
      return tx.uploadIntentR2.create({
        data: {
          usuarioId: actor.id,
          particion: 'PROYECTO',
          storageKeyStaging,
          storageKeyFinal,
          mimeEsperado: parsed.data.mime,
          tamanoEsperado: parsed.data.tamano,
          estado: 'PENDIENTE',
          expiraEn,
        },
        select: { id: true },
      });
    });
    intentId = intent.id;
  } catch (err) {
    if (err instanceof CuotaR2ExcedidaError) {
      return fail('QUOTA_EXCEEDED', err.message);
    }
    if (err instanceof LimiteUploadIntentsError) {
      return fail('RATE_LIMITED', err.message);
    }
    throw err;
  }

  const uploadUrl = generarUrlPrefirmadaPutR2(
    storageKeyStaging,
    parsed.data.mime,
    TTL_UPLOAD_INTENT_SEGUNDOS,
  );

  return ok({
    intentId,
    uploadUrl,
    expiresInSeconds: TTL_UPLOAD_INTENT_SEGUNDOS,
    method: 'PUT',
    headers: { 'Content-Type': parsed.data.mime },
    maxBytes: MAX_BYTES_ARCHIVO,
    storageKeyStaging,
  });
}

export async function confirmarProyectoEvidenciaUploadService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  const parsed = ProyectoEvidenciaUploadCommitRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const authz = await requireProjectRole(actor.id, proyectoId, ['LIDER', 'COLIDER']);
  if (!authz.ok) {
    return fail(
      authz.motivo === 'not_found' ? 'NOT_FOUND' : 'FORBIDDEN',
      'No tienes permisos para cargar evidencias en este proyecto.',
    );
  }

  const etapaId = parsed.data.etapaId ?? null;
  if (etapaId) {
    const etapa = await db.proyectoEtapa.findFirst({
      where: { id: etapaId, proyectoId },
      select: { id: true, estado: true },
    });
    if (!etapa) return fail('VALIDATION_ERROR', 'La etapa no pertenece a este proyecto.');
    if (etapa.estado === 'APROBADO') {
      return fail('CONFLICT', 'No se pueden cargar evidencias en una etapa aprobada.');
    }
  }

  const intent = await db.uploadIntentR2.findUnique({
    where: { id: parsed.data.intentId },
  });
  if (!intent || intent.usuarioId !== actor.id || intent.particion !== 'PROYECTO') {
    return fail('NOT_FOUND', 'Intento de carga no encontrado.');
  }
  if (intent.estado !== 'PENDIENTE') {
    return fail('CONFLICT', 'Este intento de carga ya fue procesado o cancelado.');
  }
  if (intent.expiraEn.getTime() < Date.now()) {
    await db.uploadIntentR2.update({
      where: { id: intent.id },
      data: { estado: 'EXPIRADO' },
    });
    return fail('CONFLICT', 'La autorización de subida expiró.');
  }

  const cancelarYLimpiar = async () => {
    await db.uploadIntentR2
      .update({ where: { id: intent.id }, data: { estado: 'CANCELADO' } })
      .catch(() => null);
    await eliminarObjetoR2(intent.storageKeyStaging);
  };

  const metaR2 = await headObjetoR2(intent.storageKeyStaging);
  if (!metaR2.exists || metaR2.contentLength <= 0 || metaR2.contentLength > MAX_BYTES_ARCHIVO) {
    await cancelarYLimpiar();
    return fail('VALIDATION_ERROR', 'El archivo no existe en R2 o supera el límite de 3 MB.');
  }

  const cabecera = await leerCabeceraBytesR2(intent.storageKeyStaging, 16);
  if (!verificarMagicBytes(cabecera, intent.mimeEsperado)) {
    await cancelarYLimpiar();
    return fail(
      'VALIDATION_ERROR',
      'El contenido del archivo no coincide con su formato declarado.',
    );
  }

  await copiarObjetoR2(
    intent.storageKeyStaging,
    intent.storageKeyFinal,
    intent.mimeEsperado,
  );

  const nombreSeguro =
    sanitizarNombreArchivo(parsed.data.nombreArchivo, 160) || 'archivo';

  let archivoId = '';
  try {
    const creado = await db.$transaction(async (tx) => {
      const upd = await tx.uploadIntentR2.updateMany({
        where: { id: intent.id, estado: 'PENDIENTE' },
        data: { estado: 'CONFIRMADO' },
      });
      if (upd.count !== 1) {
        throw new Error('INTENT_CONSUMIDO');
      }
      const delta = Math.max(0, metaR2.contentLength - intent.tamanoEsperado);
      if (delta > 0) {
        await reservarCuotaR2(tx, 'PROYECTO', delta);
      }
      const arch = await tx.proyectoArchivo.create({
        data: {
          proyectoId,
          etapaId,
          nombre: nombreSeguro,
          mime: intent.mimeEsperado,
          tamano: metaR2.contentLength,
          storageKey: intent.storageKeyFinal,
          subidoPorId: actor.id,
        },
        select: { id: true },
      });
      if (etapaId) {
        await tx.proyectoEtapa.updateMany({
          where: { id: etapaId, proyectoId, estado: { in: ['PENDIENTE', 'RECHAZADO'] } },
          data: { estado: 'CARGADO' },
        });
      }
      return arch;
    });
    archivoId = creado.id;
  } catch (err) {
    await eliminarObjetoR2(intent.storageKeyFinal);
    await cancelarYLimpiar();
    if (err instanceof CuotaR2ExcedidaError) return fail('QUOTA_EXCEEDED', err.message);
    if (err instanceof Error && err.message === 'INTENT_CONSUMIDO') {
      return fail('CONFLICT', 'Este intento de subida ya fue confirmado.');
    }
    throw err;
  }

  await eliminarObjetoR2(intent.storageKeyStaging);
  return ok({ id: archivoId, mensaje: 'Evidencia subida correctamente.' });
}

export async function registrarProyectoEvidenciaEnlaceService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  const parsed = ProyectoEvidenciaEnlaceRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Enlace inválido.');
  }

  const authz = await requireProjectRole(actor.id, proyectoId, ['LIDER', 'COLIDER']);
  if (!authz.ok) {
    return fail(
      authz.motivo === 'not_found' ? 'NOT_FOUND' : 'FORBIDDEN',
      'No tienes permisos para cargar evidencias en este proyecto.',
    );
  }

  const etapaId = parsed.data.etapaId ?? null;
  if (etapaId) {
    const etapa = await db.proyectoEtapa.findFirst({
      where: { id: etapaId, proyectoId },
      select: { id: true, estado: true },
    });
    if (!etapa) return fail('VALIDATION_ERROR', 'La etapa no pertenece a este proyecto.');
    if (etapa.estado === 'APROBADO') {
      return fail('CONFLICT', 'No se pueden cargar evidencias en una etapa aprobada.');
    }
  }

  const errorUrl = validarUrlExterna(parsed.data.urlExterna);
  if (errorUrl) return fail('VALIDATION_ERROR', errorUrl);

  const creado = await db.$transaction(async (tx) => {
    const arch = await tx.proyectoArchivo.create({
      data: {
        proyectoId,
        etapaId,
        nombre: parsed.data.urlExterna,
        urlExterna: parsed.data.urlExterna,
        subidoPorId: actor.id,
      },
      select: { id: true },
    });
    if (etapaId) {
      await tx.proyectoEtapa.updateMany({
        where: { id: etapaId, proyectoId, estado: { in: ['PENDIENTE', 'RECHAZADO'] } },
        data: { estado: 'CARGADO' },
      });
    }
    return arch;
  });

  return ok({ id: creado?.id ?? '', mensaje: 'Enlace externo registrado.' });
}

export async function subirEvidenciaWebService(
  actor: ActorContext,
  formData: FormData,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  const proyectoId = String(formData.get('proyectoId') ?? '').trim();
  const etapaId = String(formData.get('etapaId') ?? '').trim() || null;
  if (!proyectoId) return fail('VALIDATION_ERROR', 'Proyecto inválido.');

  const authz = await requireProjectRole(actor.id, proyectoId, ['LIDER', 'COLIDER']);
  if (!authz.ok) {
    return fail(
      authz.motivo === 'not_found' ? 'NOT_FOUND' : 'FORBIDDEN',
      authz.motivo === 'not_found'
        ? 'Proyecto no encontrado.'
        : 'No tienes permisos para cargar evidencias en este proyecto.',
    );
  }

  if (etapaId) {
    const etapa = await db.proyectoEtapa.findFirst({
      where: { id: etapaId, proyectoId },
      select: { id: true, estado: true },
    });
    if (!etapa) return fail('VALIDATION_ERROR', 'La etapa no pertenece a este proyecto.');
    if (etapa.estado === 'APROBADO') {
      return fail('CONFLICT', 'No se pueden cargar evidencias en una etapa aprobada.');
    }
  }

  const archivo = formData.get('archivo');
  const urlExternaRaw = String(formData.get('urlExterna') ?? '').trim() || null;

  if (archivo instanceof File && archivo.size > 0) {
    if (archivo.size > MAX_BYTES_ARCHIVO) {
      return fail('VALIDATION_ERROR', 'El archivo supera el límite de 3 MB.');
    }
    const mime = archivo.type;
    if (
      !MIMES_PERMITIDOS_PROYECTO.includes(
        mime as (typeof MIMES_PERMITIDOS_PROYECTO)[number],
      )
    ) {
      return fail(
        'VALIDATION_ERROR',
        'Formato no permitido. Usa PDF, JPG, PNG, WEBP, DOCX, XLSX o PPTX.',
      );
    }
    const buffer = Buffer.from(await archivo.arrayBuffer());
    if (!verificarMagicBytes(buffer, mime)) {
      return fail(
        'VALIDATION_ERROR',
        'El contenido del archivo no coincide con su formato declarado.',
      );
    }

    const usoActual = await db.proyectoArchivo.aggregate({
      _sum: { tamano: true },
      where: { storageKey: { not: null } },
    });
    if ((usoActual._sum.tamano ?? 0) + archivo.size > MAX_BYTES_PROYECTOS) {
      return fail(
        'QUOTA_EXCEEDED',
        'Se alcanzó el límite de almacenamiento seguro para archivos de proyectos (7.5 GB). Contacta a Directiva OP-A.',
      );
    }

    const nombreSeguro = sanitizarNombreArchivo(archivo.name, 160) || 'archivo';
    const storageKey = `proyectos/${proyectoId}/${crypto.randomUUID()}`;

    try {
      await subirObjetoR2(storageKey, buffer, mime);
    } catch (err) {
      return fail(
        'SERVICE_UNAVAILABLE',
        err instanceof Error ? err.message : 'No se pudo subir el archivo a R2.',
      );
    }

    try {
      await db.$transaction(async (tx) => {
        await reservarCuotaR2(tx, 'PROYECTO', archivo.size);
        await tx.proyectoArchivo.create({
          data: {
            proyectoId,
            etapaId,
            nombre: nombreSeguro,
            mime,
            tamano: archivo.size,
            storageKey,
            subidoPorId: actor.id,
          },
        });
        if (etapaId) {
          await tx.proyectoEtapa.updateMany({
            where: { id: etapaId, proyectoId, estado: { in: ['PENDIENTE', 'RECHAZADO'] } },
            data: { estado: 'CARGADO' },
          });
        }
      });
    } catch (err) {
      await eliminarObjetoR2(storageKey);
      if (err instanceof CuotaR2ExcedidaError) {
        return fail('QUOTA_EXCEEDED', err.message);
      }
      throw err;
    }

    return ok({ proyectoId, mensaje: 'Evidencia subida correctamente.' });
  }

  if (urlExternaRaw) {
    const res = await registrarProyectoEvidenciaEnlaceService(actor, proyectoId, {
      etapaId,
      urlExterna: urlExternaRaw,
    });
    if (!res.ok) return res;
    return ok({ proyectoId, mensaje: res.data.mensaje });
  }

  return fail('VALIDATION_ERROR', 'Adjunta un archivo o escribe un enlace https:.');
}

export async function enviarEtapaARevisionService(
  actor: ActorContext,
  etapaId: string,
  proyectoIdEsperado?: string,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  const etapa = await db.proyectoEtapa.findUnique({
    where: { id: etapaId },
    select: { proyectoId: true, estado: true },
  });
  if (!etapa || (proyectoIdEsperado && etapa.proyectoId !== proyectoIdEsperado)) {
    return fail('NOT_FOUND', 'Etapa no encontrada.');
  }

  const authz = await requireProjectRole(actor.id, etapa.proyectoId, [
    'LIDER',
    'COLIDER',
  ]);
  if (!authz.ok) {
    return fail('FORBIDDEN', 'No tienes permisos para enviar esta etapa.');
  }
  if (etapa.estado !== 'CARGADO') {
    return fail(
      'CONFLICT',
      'La etapa no está en un estado que permita enviarla a revisión.',
    );
  }

  const actualizado = await db.proyectoEtapa.updateMany({
    where: { id: etapaId, estado: 'CARGADO' },
    data: { estado: 'EN_REVISION' },
  });
  if (actualizado.count === 0) {
    return fail(
      'CONFLICT',
      'La etapa no está en un estado que permita enviarla a revisión.',
    );
  }

  return ok({ proyectoId: etapa.proyectoId, mensaje: 'Etapa enviada a revisión.' });
}

export async function revisarEtapaProyectoService(
  actor: ActorContext,
  etapaId: string,
  input: unknown,
  proyectoIdEsperado?: string,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail(
      'FORBIDDEN',
      'Solo Directiva OP-A puede aprobar o rechazar etapas.',
    );
  }

  const parsed = RevisarEtapaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Indica el motivo del rechazo.',
    );
  }

  const etapa = await db.proyectoEtapa.findUnique({
    where: { id: etapaId },
    select: { proyectoId: true, estado: true },
  });
  if (!etapa || (proyectoIdEsperado && etapa.proyectoId !== proyectoIdEsperado)) {
    return fail('NOT_FOUND', 'Etapa no encontrada.');
  }
  if (etapa.estado !== 'EN_REVISION') {
    return fail('CONFLICT', 'Solo se pueden revisar etapas en estado EN_REVISION.');
  }

  const observacion = parsed.data.observacionAdmin?.trim() || null;
  const actualizado = await db.proyectoEtapa.updateMany({
    where: { id: etapaId, estado: 'EN_REVISION' },
    data: {
      estado: parsed.data.decision,
      observacionAdmin: observacion,
      revisadoPorId: actor.id,
      revisadoEn: new Date(),
    },
  });
  if (actualizado.count === 0) {
    return fail('CONFLICT', 'La etapa ya fue revisada o cambió de estado.');
  }

  return ok({
    proyectoId: etapa.proyectoId,
    mensaje:
      parsed.data.decision === 'APROBADO' ? 'Etapa aprobada.' : 'Etapa rechazada.',
  });
}

export async function crearProyectoTareaService(
  actor: ActorContext,
  proyectoId: string,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A crea y asigna tareas de proyecto.');
  }

  const parsed = CrearProyectoTareaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos de la tarea.',
    );
  }
  const fechaLimite = parseFechaBogota(parsed.data.fechaLimite);
  if (Number.isNaN(fechaLimite.getTime())) {
    return fail('VALIDATION_ERROR', 'Fecha inválida.');
  }

  const miembroActivo = await db.proyectoMiembro.findFirst({
    where: { proyectoId, becarioId: parsed.data.asignadoAId, activo: true },
    select: { id: true },
  });
  if (!miembroActivo) {
    return fail(
      'VALIDATION_ERROR',
      'Solo puedes asignar tareas a integrantes activos del proyecto.',
    );
  }

  const etapaId = parsed.data.etapaId ?? null;
  if (etapaId) {
    const etapa = await db.proyectoEtapa.findFirst({
      where: { id: etapaId, proyectoId },
      select: { id: true },
    });
    if (!etapa) {
      return fail(
        'VALIDATION_ERROR',
        'La etapa seleccionada no pertenece a este proyecto.',
      );
    }
  }

  const creada = await db.proyectoTarea.create({
    data: {
      proyectoId,
      etapaId,
      asignadoAId: parsed.data.asignadoAId,
      titulo: parsed.data.titulo,
      descripcion: parsed.data.descripcion || null,
      fechaLimite,
    },
    select: { id: true },
  });

  return ok({
    id: creada?.id ?? '',
    mensaje: 'Tarea de proyecto creada y asignada.',
  });
}

export async function actualizarEstadoProyectoTareaService(
  actor: ActorContext,
  tareaId: string,
  input: unknown,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  const parsed = ActualizarEstadoProyectoTareaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Estado inválido.');
  }

  const tarea = await db.proyectoTarea.findUnique({
    where: { id: tareaId },
    select: { proyectoId: true, asignadoAId: true },
  });
  if (!tarea) return fail('NOT_FOUND', 'Tarea no encontrada.');

  if (actor.rol === 'ADMIN') {
    await db.proyectoTarea.update({
      where: { id: tareaId },
      data: { estado: parsed.data.estado },
    });
    return ok({ proyectoId: tarea.proyectoId, mensaje: 'Estado actualizado.' });
  }

  const authz = await requireProjectRole(actor.id, tarea.proyectoId, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!authz.ok) {
    return fail('FORBIDDEN', 'No tienes permisos sobre este proyecto.');
  }
  if (!authz.miembro || authz.miembro.becarioId !== tarea.asignadoAId) {
    return fail(
      'FORBIDDEN',
      'Solo el becario asignado puede actualizar esta tarea.',
    );
  }

  await db.proyectoTarea.update({
    where: { id: tareaId },
    data: { estado: parsed.data.estado },
  });
  return ok({ proyectoId: tarea.proyectoId, mensaje: 'Estado actualizado.' });
}

export async function eliminarProyectoTareaService(
  actor: ActorContext,
  tareaId: string,
): Promise<ServiceResult<{ proyectoId: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede eliminar tareas de proyecto.');
  }
  const tarea = await db.proyectoTarea.findUnique({
    where: { id: tareaId },
    select: { id: true, proyectoId: true },
  });
  if (!tarea) return fail('NOT_FOUND', 'Tarea no encontrada.');

  await db.proyectoTarea.delete({ where: { id: tareaId } });
  return ok({ proyectoId: tarea.proyectoId, mensaje: 'Tarea eliminada.' });
}

export async function obtenerCargaProyectosService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<ProyectosCargaResponse>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A consulta la carga de proyectos.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'ADMIN',
    periodoCodigo,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const becarios = await db.becario.findMany({
    where: { usuario: { activo: true } },
    orderBy: { usuario: { nombre: 'asc' } },
    select: {
      id: true,
      documento: true,
      programa: true,
      usuario: { select: { nombre: true } },
      proyectosMiembro: {
        where: {
          activo: true,
          proyecto: {
            archivado: false,
            estado: { notIn: ['FINALIZADO', 'CANCELADO'] },
            ...wherePeriodo,
          },
        },
        select: { id: true },
      },
      proyectoTareas: {
        where: {
          estado: { not: 'COMPLETADA' },
          proyecto: { archivado: false, ...wherePeriodo },
        },
        select: { fechaLimite: true, estado: true },
      },
    },
  });

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    becarios: becarios.map((b) => ({
      becarioId: b.id,
      nombre: b.usuario.nombre,
      documento: b.documento,
      programa: b.programa,
      proyectosActivos: b.proyectosMiembro.length,
      tareasPendientes: b.proyectoTareas.length,
      tareasVencidas: b.proyectoTareas.filter((t) =>
        esVencida(t.fechaLimite, t.estado),
      ).length,
    })),
  });
}

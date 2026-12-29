import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import {
  ActaUploadCommitRequestSchema,
  ActaUploadIntentRequestSchema,
  CambiarVisibilidadActaRequestSchema,
  CerrarJornadaStaffRequestSchema,
  EmitirLlamadoManualRequestSchema,
  ExcusaUploadCommitRequestSchema,
  ExcusaUploadIntentRequestSchema,
  FirmarActaBecarioRequestSchema,
  LevantarLlamadoRequestSchema,
  MarcarActaFirmadaRequestSchema,
  RevisarExcusaRequestSchema,
  RevocarActaRequestSchema,
  type DisciplinaAdminResponse,
  type DisciplinaBecarioResponse,
  type UploadIntentResponse,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { fechaYmdBogota, parseFechaBogota } from '@/lib/fechas';
import {
  filtroPeriodoPrisma,
  obtenerPeriodoActivo,
  resolverPeriodoConsulta,
} from '@/lib/periodo';
import {
  MAX_BYTES_ARCHIVO,
  MIMES_PERMITIDOS_SOPORTE,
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
  MAX_BYTES_DISCIPLINA,
  obtenerUsoDisciplinaR2,
  reservarCuotaR2,
  verificarYLimpiarUploadIntentsUsuario,
} from '@/lib/r2-quota';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { detalleEvento } from '@/modules/asistencia/queries';
import { normalizarHora24 } from '@/modules/solicitudes-staff/queries';
import {
  obtenerActasAdmin,
  obtenerActasBecario,
  obtenerLlamadosAdmin,
} from './queries';
import {
  WHERE_ACTA_EMITIDA_ACTIVA,
  asegurarExtensionPdf,
  calcularVersionActa,
} from './reglas';

const TTL_UPLOAD_INTENT_SEGUNDOS = 300;
const FECHA_YMD_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function mapearPeriodo(p: { id: string; codigo: string; nombre: string; activo: boolean }) {
  return { id: p.id, codigo: p.codigo, nombre: p.nombre, activo: p.activo };
}

function extensionPorMime(mime: string): string {
  if (mime === 'application/pdf') return 'pdf';
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

export async function bloquearActas(
  tx: Prisma.TransactionClient,
  becarioId: string,
  periodoId: string,
) {
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`acta:${becarioId}:${periodoId}`}))`;
}

class LlamadoVinculadoError extends Error {
  constructor() {
    super('Revoca primero el acta emitida vinculada a este llamado.');
  }
}

class EmisionActaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'EmisionActaError';
  }
}

export async function comprobarLlamadosLibres(
  tx: Prisma.TransactionClient,
  where: Prisma.LlamadoAtencionWhereInput,
) {
  const vinculo = await tx.actaLlamado.findFirst({
    where: { llamado: where, acta: WHERE_ACTA_EMITIDA_ACTIVA },
    select: { id: true },
  });
  if (vinculo) throw new LlamadoVinculadoError();
}

export async function reconciliarActasEnTx(
  tx: Prisma.TransactionClient,
  becarioId: string,
  periodoId: string,
  motivoAnulacion = 'Disminuyó el número de llamados vigentes libres.',
) {
  await bloquearActas(tx, becarioId, periodoId);
  const libres = await tx.llamadoAtencion.count({
    where: {
      becarioId,
      periodoId,
      estado: 'VIGENTE',
      actasVinculadas: { none: { acta: WHERE_ACTA_EMITIDA_ACTIVA } },
    },
  });
  const actas = await tx.actaCompromiso.findMany({
    where: { becarioId, periodoId },
    orderBy: { numeroCiclo: 'asc' },
    include: { _count: { select: { llamadosVinculados: true } } },
  });
  const actasLegacyFirmadas = actas.filter(
    (a) =>
      a.estado === 'FIRMADA' &&
      !a.revocadaEn &&
      (a._count?.llamadosVinculados ?? 0) === 0,
  );
  const requeridos = Math.floor(
    Math.max(0, libres - actasLegacyFirmadas.length * 3) / 3,
  );
  const borradores = actas.filter(
    (a) =>
      !a.emitidaEn &&
      !a.archivoStorageKey &&
      !a.revocadaEn &&
      a.estado !== 'FIRMADA',
  );
  const pendientes = borradores.filter((a) => a.estado === 'PENDIENTE');
  const anulados = borradores.filter((a) => a.estado === 'ANULADA');
  for (const a of pendientes
    .slice()
    .reverse()
    .slice(0, Math.max(0, pendientes.length - requeridos))) {
    await tx.actaCompromiso.update({
      where: { id: a.id },
      data: {
        estado: 'ANULADA',
        visibleBecario: false,
        motivoAnulacion,
        anuladaEn: new Date(),
      },
    });
  }
  let faltan = requeridos - pendientes.length;
  for (const a of anulados) {
    if (faltan <= 0) break;
    await tx.actaCompromiso.update({
      where: { id: a.id },
      data: {
        estado: 'PENDIENTE',
        visibleBecario: false,
        motivoAnulacion: null,
        anuladaEn: null,
      },
    });
    faltan--;
  }
  let ciclo = Math.max(0, ...actas.map((a) => a.numeroCiclo));
  while (faltan-- > 0) {
    await tx.actaCompromiso.create({
      data: {
        becarioId,
        periodoId,
        numeroCiclo: ++ciclo,
        estado: 'PENDIENTE',
        visibleBecario: false,
      },
    });
  }
}

export async function obtenerDisciplinaBecarioService(
  actor: ActorContext,
  periodoCodigo?: string,
): Promise<ServiceResult<DisciplinaBecarioResponse>> {
  if (actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Esta consulta es exclusiva para becarios.');
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: actor.id },
    select: { id: true },
  });
  if (!becario) {
    return fail('NOT_FOUND', 'No se encontró tu ficha de becario.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'BECARIO',
    periodoCodigo,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [excusas, llamados, actas, eventos, jornadas] = await Promise.all([
    db.excusa.findMany({
      where: { becarioId: becario.id, ...wherePeriodo },
      orderBy: { creadoEn: 'desc' },
      include: {
        evento: { select: { nombre: true } },
        jornadaStaff: {
          select: { orden: true, solicitud: { select: { nombreEvento: true } } },
        },
      },
    }),
    db.llamadoAtencion.findMany({
      where: { becarioId: becario.id, ...wherePeriodo },
      orderBy: { creadoEn: 'desc' },
      include: {
        evento: { select: { nombre: true } },
        jornadaStaff: {
          select: { orden: true, solicitud: { select: { nombreEvento: true } } },
        },
      },
    }),
    seleccionado
      ? obtenerActasBecario(becario.id, seleccionado.id)
      : Promise.resolve([]),
    db.evento.findMany({
      where: {
        estado: 'ACTIVA',
        ...wherePeriodo,
        OR: [
          { convocados: { none: {} }, criterioConvocatoria: null },
          { convocados: { some: { becarioId: becario.id } } },
        ],
      },
      orderBy: { fecha: 'desc' },
      take: 40,
      select: { id: true, nombre: true, fecha: true },
    }),
    db.solicitudStaffJornada.findMany({
      where: {
        solicitud: { estado: 'APROBADA', ...wherePeriodo },
        becarios: { some: { becarioId: becario.id } },
      },
      orderBy: { fecha: 'desc' },
      take: 40,
      select: {
        id: true,
        orden: true,
        fecha: true,
        solicitud: { select: { nombreEvento: true } },
      },
    }),
  ]);

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    excusas: excusas.map((e) => ({
      id: e.id,
      motivo: e.motivo,
      estado: e.estado,
      observacionAdmin: e.observacionAdmin,
      soporteNombre: e.soporteNombre,
      soporteMime: e.soporteMime,
      creadoEnIso: fechaYmdBogota(e.creadoEn),
      origenTitulo: e.evento
        ? e.evento.nombre
        : e.jornadaStaff
          ? `${e.jornadaStaff.solicitud.nombreEvento} (J${e.jornadaStaff.orden})`
          : null,
    })),
    llamados: llamados.map((l) => ({
      id: l.id,
      fechaIso: fechaYmdBogota(l.creadoEn),
      tipoEvento: l.evento
        ? 'Reunión'
        : l.jornadaStaff
          ? 'Apoyo Staff'
          : 'Institucional / Manual',
      motivo: l.evento
        ? l.evento.nombre
        : l.jornadaStaff
          ? `${l.jornadaStaff.solicitud.nombreEvento} (J${l.jornadaStaff.orden})`
          : l.motivo,
      estado: l.estado,
      motivoAnulacion: l.motivoAnulacion,
    })),
    actas,
    opcionesExcusa: {
      eventos: eventos.map((e) => ({
        id: e.id,
        nombre: e.nombre,
        fechaIso: fechaYmdBogota(e.fecha),
      })),
      jornadasStaff: jornadas.map((j) => ({
        id: j.id,
        titulo: `${j.solicitud.nombreEvento} (J${j.orden})`,
        fechaIso: fechaYmdBogota(j.fecha),
      })),
    },
  });
}

export async function obtenerDisciplinaAdminService(
  actor: ActorContext,
  opciones?: { periodoCodigo?: string; incluirAnulados?: boolean },
): Promise<ServiceResult<DisciplinaAdminResponse>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A accede al panel disciplinario admin.');
  }

  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    'ADMIN',
    opciones?.periodoCodigo,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);
  const incluir = opciones?.incluirAnulados ?? true;

  const [excusas, llamados, actas, becariosActivos] = await Promise.all([
    db.excusa.findMany({
      where: wherePeriodo,
      orderBy: { creadoEn: 'desc' },
      include: {
        becario: {
          select: {
            id: true,
            documento: true,
            usuario: { select: { nombre: true } },
          },
        },
        evento: { select: { nombre: true } },
        jornadaStaff: {
          select: { orden: true, solicitud: { select: { nombreEvento: true } } },
        },
      },
    }),
    seleccionado
      ? obtenerLlamadosAdmin(seleccionado.id, { incluirAnulados: incluir })
      : Promise.resolve([]),
    seleccionado
      ? obtenerActasAdmin(seleccionado.id, { incluirAnuladas: incluir })
      : Promise.resolve([]),
    db.becario.findMany({
      where: { usuario: { activo: true } },
      orderBy: { usuario: { nombre: 'asc' } },
      select: { id: true, documento: true, usuario: { select: { nombre: true } } },
    }),
  ]);

  return ok({
    periodo: seleccionado ? mapearPeriodo(seleccionado) : null,
    periodosVisibles: visibles.map(mapearPeriodo),
    excusas: excusas.map((e) => ({
      id: e.id,
      becarioId: e.becario.id,
      becarioNombre: e.becario.usuario.nombre,
      documento: e.becario.documento,
      motivo: e.motivo,
      estado: e.estado,
      observacionAdmin: e.observacionAdmin,
      soporteNombre: e.soporteNombre,
      soporteMime: e.soporteMime,
      creadoEnIso: fechaYmdBogota(e.creadoEn),
      origenTitulo: e.evento
        ? e.evento.nombre
        : e.jornadaStaff
          ? `${e.jornadaStaff.solicitud.nombreEvento} (J${e.jornadaStaff.orden})`
          : null,
    })),
    llamados,
    actas,
    becariosActivos: becariosActivos.map((b) => ({
      id: b.id,
      nombre: b.usuario.nombre,
      documento: b.documento,
    })),
  });
}

async function validarOrigenExcusaBecario(
  becarioId: string,
  eventoId: string | null,
  jornadaStaffId: string | null,
): Promise<string | null> {
  if (eventoId && jornadaStaffId) {
    return 'Selecciona solo una reunión o una jornada Staff, no ambas.';
  }
  if (eventoId) {
    const eventoValido = await db.evento.findFirst({
      where: {
        id: eventoId,
        estado: 'ACTIVA',
        OR: [
          { convocados: { none: {} }, criterioConvocatoria: null },
          { convocados: { some: { becarioId } } },
        ],
      },
      select: { id: true },
    });
    if (!eventoValido) {
      return 'La reunión seleccionada no existe o no estás convocado en ella.';
    }
  }
  if (jornadaStaffId) {
    const jornadaValida = await db.solicitudStaffJornada.findFirst({
      where: {
        id: jornadaStaffId,
        solicitud: { estado: 'APROBADA' },
        becarios: { some: { becarioId } },
      },
      select: { id: true },
    });
    if (!jornadaValida) {
      return 'La jornada Staff seleccionada no existe o no estás asignado a ella.';
    }
  }
  return null;
}

export async function crearExcusaUploadIntentService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<UploadIntentResponse>> {
  if (actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Solo los becarios pueden radicar excusas.');
  }
  if (!r2Configurado()) {
    return fail('SERVICE_UNAVAILABLE', 'Cloudflare R2 no está configurado.');
  }

  const parsed = ExcusaUploadIntentRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Datos de soporte inválidos.',
    );
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: actor.id },
    select: { id: true },
  });
  if (!becario) return fail('NOT_FOUND', 'No se encontró tu ficha de becario.');

  const errorOrigen = await validarOrigenExcusaBecario(
    becario.id,
    parsed.data.eventoId ?? null,
    parsed.data.jornadaStaffId ?? null,
  );
  if (errorOrigen) return fail('VALIDATION_ERROR', errorOrigen);

  let periodo: { id: string; codigo: string };
  try {
    periodo = await obtenerPeriodoActivo();
  } catch (err) {
    return fail(
      'CONFLICT',
      err instanceof Error ? err.message : 'No hay periodo académico activo.',
    );
  }

  const ext = extensionPorMime(parsed.data.mime);
  const token = crypto.randomUUID();
  const storageKeyStaging = `staging/excusas/${periodo.codigo}/${becario.id}/${token}.${ext}`;
  const storageKeyFinal = `excusas/${periodo.codigo}/${becario.id}/${token}.${ext}`;
  const expiraEn = new Date(Date.now() + TTL_UPLOAD_INTENT_SEGUNDOS * 1000);

  let intentId = '';
  try {
    const intent = await db.$transaction(async (tx) => {
      await reservarCuotaR2(tx, 'EXCUSA', parsed.data.tamano);
      await verificarYLimpiarUploadIntentsUsuario(tx, actor.id);
      return tx.uploadIntentR2.create({
        data: {
          usuarioId: actor.id,
          particion: 'DISCIPLINA',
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

export async function confirmarExcusaUploadService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ id: string; mensaje: string }>> {
  if (actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'Solo los becarios pueden radicar excusas.');
  }

  const parsed = ExcusaUploadCommitRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos de la excusa.',
    );
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: actor.id },
    select: { id: true },
  });
  if (!becario) return fail('NOT_FOUND', 'No se encontró tu ficha de becario.');

  const errorOrigen = await validarOrigenExcusaBecario(
    becario.id,
    parsed.data.eventoId ?? null,
    parsed.data.jornadaStaffId ?? null,
  );
  if (errorOrigen) return fail('VALIDATION_ERROR', errorOrigen);

  const intent = await db.uploadIntentR2.findUnique({
    where: { id: parsed.data.intentId },
  });
  if (!intent || intent.usuarioId !== actor.id || intent.particion !== 'DISCIPLINA') {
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
    return fail('CONFLICT', 'La autorización de subida expiró. Vuelve a adjuntar el soporte.');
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
    return fail(
      'VALIDATION_ERROR',
      'El archivo no se encontró en el almacenamiento o supera el límite de 3 MB.',
    );
  }

  const cabecera = await leerCabeceraBytesR2(intent.storageKeyStaging, 16);
  if (!verificarMagicBytes(cabecera, intent.mimeEsperado)) {
    await cancelarYLimpiar();
    return fail(
      'VALIDATION_ERROR',
      'El contenido del archivo no coincide con su formato declarado.',
    );
  }

  let periodo: { id: string };
  try {
    periodo = await obtenerPeriodoActivo();
  } catch (err) {
    await cancelarYLimpiar();
    return fail(
      'CONFLICT',
      err instanceof Error ? err.message : 'No hay un periodo académico activo.',
    );
  }

  await copiarObjetoR2(
    intent.storageKeyStaging,
    intent.storageKeyFinal,
    intent.mimeEsperado,
  );

  const ext = extensionPorMime(intent.mimeEsperado);
  const nombreSeguro =
    sanitizarNombreArchivo(parsed.data.nombreArchivo, 120) || `soporte.${ext}`;

  let excusaId = '';
  try {
    const creada = await db.$transaction(async (tx) => {
      const upd = await tx.uploadIntentR2.updateMany({
        where: { id: intent.id, estado: 'PENDIENTE' },
        data: { estado: 'CONFIRMADO' },
      });
      if (upd.count !== 1) {
        throw new EmisionActaError('Este intento de carga ya fue confirmado.');
      }
      const delta = Math.max(0, metaR2.contentLength - intent.tamanoEsperado);
      if (delta > 0) {
        await reservarCuotaR2(tx, 'EXCUSA', delta);
      }
      return tx.excusa.create({
        data: {
          becarioId: becario.id,
          periodoId: periodo.id,
          eventoId: parsed.data.eventoId ?? null,
          jornadaStaffId: parsed.data.jornadaStaffId ?? null,
          motivo: parsed.data.motivo,
          estado: 'PENDIENTE',
          soporteNombre: nombreSeguro,
          soporteMime: intent.mimeEsperado,
          soporteTamano: metaR2.contentLength,
          soporteStorageKey: intent.storageKeyFinal,
        },
        select: { id: true },
      });
    });
    excusaId = creada.id;
  } catch (err) {
    await eliminarObjetoR2(intent.storageKeyFinal);
    await cancelarYLimpiar();
    if (err instanceof CuotaR2ExcedidaError) return fail('QUOTA_EXCEEDED', err.message);
    if (err instanceof EmisionActaError) return fail('CONFLICT', err.message);
    throw err;
  }

  await eliminarObjetoR2(intent.storageKeyStaging);

  return ok({
    id: excusaId,
    mensaje:
      'Excusa radicada correctamente. Queda pendiente de revisión por Directiva OP-A.',
  });
}

export async function radicarExcusaWebService(
  actor: ActorContext,
  formData: FormData,
): Promise<ServiceResult<{ mensaje: string }>> {
  if (actor.rol !== 'BECARIO') {
    return fail(
      'FORBIDDEN',
      'Solo los becarios pueden radicar excusas desde este formulario.',
    );
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: actor.id },
    select: { id: true },
  });
  if (!becario) return fail('NOT_FOUND', 'No se encontró tu ficha de becario.');

  const motivo = String(formData.get('motivo') ?? '').trim();
  if (motivo.length < 10) {
    return fail(
      'VALIDATION_ERROR',
      'Describe el motivo de la excusa (mínimo 10 caracteres).',
    );
  }

  const eventoIdRaw = String(formData.get('eventoId') ?? '').trim() || null;
  const jornadaStaffIdRaw =
    String(formData.get('jornadaStaffId') ?? '').trim() || null;
  const errorOrigen = await validarOrigenExcusaBecario(
    becario.id,
    eventoIdRaw,
    jornadaStaffIdRaw,
  );
  if (errorOrigen) return fail('VALIDATION_ERROR', errorOrigen);

  const archivo = formData.get('soporte');
  if (!(archivo instanceof File) || archivo.size === 0) {
    return fail(
      'VALIDATION_ERROR',
      'Debes adjuntar un archivo de soporte (PDF o imagen).',
    );
  }
  if (archivo.size > MAX_BYTES_ARCHIVO) {
    return fail('VALIDATION_ERROR', 'El archivo supera el límite máximo de 3 MB.');
  }
  if (
    !MIMES_PERMITIDOS_SOPORTE.includes(
      archivo.type as (typeof MIMES_PERMITIDOS_SOPORTE)[number],
    )
  ) {
    return fail(
      'VALIDATION_ERROR',
      'Formato no permitido. Usa PDF, JPG, PNG o WEBP.',
    );
  }

  const buffer = Buffer.from(await archivo.arrayBuffer());
  if (!verificarMagicBytes(buffer, archivo.type)) {
    return fail(
      'VALIDATION_ERROR',
      'El contenido del archivo no coincide con su formato declarado.',
    );
  }

  const bytesUsados = await obtenerUsoDisciplinaR2(db);
  if (bytesUsados + archivo.size > MAX_BYTES_DISCIPLINA) {
    return fail(
      'QUOTA_EXCEEDED',
      'Se alcanzó el límite de almacenamiento seguro para archivos de Disciplina (2 GB). Contacta a Directiva OP-A.',
    );
  }

  const periodo = await obtenerPeriodoActivo();
  const ext = extensionPorMime(archivo.type);
  const storageKey = `excusas/${periodo.codigo}/${becario.id}/${crypto.randomUUID()}.${ext}`;
  const nombreSeguro =
    sanitizarNombreArchivo(archivo.name, 120) || `soporte.${ext}`;

  try {
    await subirObjetoR2(storageKey, buffer, archivo.type);
  } catch (err) {
    return fail(
      'SERVICE_UNAVAILABLE',
      err instanceof Error
        ? err.message
        : 'No se pudo subir el soporte a Cloudflare R2.',
    );
  }

  try {
    await db.$transaction(async (tx) => {
      await reservarCuotaR2(tx, 'EXCUSA', archivo.size);
      await tx.excusa.create({
        data: {
          becarioId: becario.id,
          periodoId: periodo.id,
          eventoId: eventoIdRaw,
          jornadaStaffId: jornadaStaffIdRaw,
          motivo,
          estado: 'PENDIENTE',
          soporteNombre: nombreSeguro || `soporte.${ext}`,
          soporteMime: archivo.type,
          soporteTamano: archivo.size,
          soporteStorageKey: storageKey,
        },
      });
    });
  } catch (err) {
    await eliminarObjetoR2(storageKey);
    if (err instanceof CuotaR2ExcedidaError) {
      return fail('QUOTA_EXCEEDED', err.message);
    }
    throw err;
  }

  return ok({
    mensaje:
      'Excusa radicada correctamente. Queda pendiente de revisión por Directiva OP-A.',
  });
}

export async function revisarExcusaService(
  actor: ActorContext,
  excusaId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede realizar esta acción disciplinaria.');
  }
  const parsed = RevisarExcusaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const excusa = await db.excusa.findUnique({ where: { id: excusaId } });
  if (!excusa) return fail('NOT_FOUND', 'Excusa no encontrada.');

  const { decision, observacion } = parsed.data;

  const resuelta = await db
    .$transaction(async (tx) => {
      if (decision === 'APROBADA') {
        await bloquearActas(tx, excusa.becarioId, excusa.periodoId);
        if (excusa.eventoId || excusa.jornadaStaffId) {
          await comprobarLlamadosLibres(tx, {
            becarioId: excusa.becarioId,
            periodoId: excusa.periodoId,
            estado: 'VIGENTE',
            ...(excusa.eventoId
              ? { eventoId: excusa.eventoId }
              : { jornadaStaffId: excusa.jornadaStaffId }),
          });
        }
      }
      const updated = await tx.excusa.updateMany({
        where: { id: excusaId, estado: 'PENDIENTE' },
        data: {
          estado: decision,
          observacionAdmin: observacion?.trim() || null,
          revisadoPorId: actor.id,
          revisadoEn: new Date(),
        },
      });
      if (updated.count === 0) return false;

      if (
        decision === 'APROBADA' &&
        (excusa.eventoId || excusa.jornadaStaffId)
      ) {
        await tx.llamadoAtencion.updateMany({
          where: {
            becarioId: excusa.becarioId,
            periodoId: excusa.periodoId,
            estado: 'VIGENTE',
            ...(excusa.eventoId
              ? { eventoId: excusa.eventoId }
              : { jornadaStaffId: excusa.jornadaStaffId }),
          },
          data: {
            estado: 'ANULADO',
            excusaId: excusa.id,
            motivoAnulacion: 'Excusa aprobada por Directiva OP-A',
            anuladoPorId: actor.id,
            anuladoEn: new Date(),
          },
        });
        await reconciliarActasEnTx(
          tx,
          excusa.becarioId,
          excusa.periodoId,
          'Excusa aprobada retroactivamente por Directiva OP-A',
        );
      }
      return true;
    })
    .catch((error: unknown) => {
      if (error instanceof LlamadoVinculadoError) return error;
      throw error;
    });

  if (resuelta instanceof LlamadoVinculadoError) {
    return fail('CONFLICT', resuelta.message);
  }
  if (!resuelta) {
    return fail('CONFLICT', 'Esta excusa ya fue revisada anteriormente.');
  }

  return ok({
    ok: true,
    mensaje:
      decision === 'APROBADA'
        ? 'Excusa aprobada (llamado y acta recalculados automáticamente).'
        : 'Excusa rechazada.',
  });
}

export async function cerrarAsistenciaYEmitirLlamadosService(
  actor: ActorContext,
  eventoId: string,
): Promise<ServiceResult<{ creados: number; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede cerrar asistencia.');
  }

  const detalle = await detalleEvento(eventoId);
  if (!detalle) return fail('NOT_FOUND', 'Reunión no encontrada.');
  if (detalle.evento.estado === 'CANCELADA') {
    return fail('CONFLICT', 'No se emiten llamados para reuniones canceladas.');
  }

  const periodo = detalle.evento.periodoId
    ? { id: detalle.evento.periodoId }
    : await obtenerPeriodoActivo();

  const ausentes = detalle.filas.filter((f) => f.estado === 'AUSENTE');
  if (ausentes.length === 0) {
    return ok({
      creados: 0,
      mensaje: 'No hay convocados ausentes en esta reunión.',
    });
  }

  let creados = 0;
  await db.$transaction(
    async (tx) => {
      const excusasAprobadas = await tx.excusa.findMany({
        where: {
          eventoId,
          estado: 'APROBADA',
          becarioId: { in: ausentes.map((a) => a.becarioId) },
        },
        select: { becarioId: true },
      });
      const setExcusados = new Set(excusasAprobadas.map((e) => e.becarioId));

      for (const a of ausentes) {
        if (setExcusados.has(a.becarioId)) continue;
        const yaExiste = await tx.llamadoAtencion.findUnique({
          where: {
            becarioId_eventoId: { becarioId: a.becarioId, eventoId },
          },
          select: { id: true },
        });
        if (yaExiste) continue;

        try {
          await tx.llamadoAtencion.create({
            data: {
              becarioId: a.becarioId,
              periodoId: periodo.id,
              eventoId,
              motivo: `Inasistencia a reunión: ${detalle.evento.nombre}`,
              estado: 'VIGENTE',
            },
          });
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === 'P2002'
          ) {
            continue;
          }
          throw e;
        }
        creados += 1;
        await reconciliarActasEnTx(tx, a.becarioId, periodo.id);
      }
    },
    { timeout: 20_000 },
  );

  return ok({
    creados,
    mensaje: `Asistencia cerrada: se emitieron ${creados} llamado(s) de atención.`,
  });
}

export async function cerrarJornadaStaffService(
  actor: ActorContext,
  jornadaId: string,
  ausentesInput: unknown,
): Promise<ServiceResult<{ creados: number; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede cerrar jornadas de Staff.');
  }

  const parsed = CerrarJornadaStaffRequestSchema.safeParse({
    ausentes: Array.isArray(ausentesInput) ? ausentesInput : [],
  });
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const ausentes = [...new Set(parsed.data.ausentes)];
  const jornada = await db.solicitudStaffJornada.findUnique({
    where: { id: jornadaId },
    include: {
      solicitud: true,
      becarios: { select: { becarioId: true } },
    },
  });
  if (!jornada || jornada.solicitud.estado !== 'APROBADA') {
    return fail('NOT_FOUND', 'La jornada no existe o la solicitud no está aprobada.');
  }
  const fin = fechaYmdBogota(jornada.fecha);
  const horaFin24 = normalizarHora24(jornada.horaFin);
  if (!horaFin24) {
    return fail('VALIDATION_ERROR', 'La hora de finalización de la jornada no es válida.');
  }
  const finIso = parseFechaBogota(`${fin}T${horaFin24}`);
  if (Number.isNaN(finIso.getTime()) || finIso > new Date()) {
    return fail('CONFLICT', 'Solo se puede cerrar una jornada que ya terminó.');
  }
  const asignados = new Set(jornada.becarios.map((b) => b.becarioId));
  if (ausentes.some((id) => !asignados.has(id))) {
    return fail('VALIDATION_ERROR', 'Hay becarios que no pertenecen a la jornada.');
  }
  const periodo = jornada.solicitud.periodoId
    ? { id: jornada.solicitud.periodoId }
    : await obtenerPeriodoActivo();

  let creados = 0;
  await db.$transaction(
    async (tx) => {
      const excusas = await tx.excusa.findMany({
        where: {
          jornadaStaffId: jornadaId,
          estado: 'APROBADA',
          becarioId: { in: ausentes },
        },
        select: { becarioId: true },
      });
      const excusados = new Set(excusas.map((e) => e.becarioId));
      for (const becarioId of ausentes) {
        if (excusados.has(becarioId)) continue;
        const existente = await tx.llamadoAtencion.findFirst({
          where: { becarioId, jornadaStaffId: jornadaId },
          select: { id: true },
        });
        if (existente) continue;
        try {
          await tx.llamadoAtencion.create({
            data: {
              becarioId,
              jornadaStaffId: jornadaId,
              periodoId: periodo.id,
              motivo: `Inasistencia a apoyo Staff: ${jornada.solicitud.nombreEvento}`,
            },
          });
        } catch (e) {
          if (
            e instanceof Prisma.PrismaClientKnownRequestError &&
            e.code === 'P2002'
          ) {
            continue;
          }
          throw e;
        }
        creados++;
        await reconciliarActasEnTx(tx, becarioId, periodo.id);
      }
    },
    { timeout: 20_000 },
  );

  return ok({
    creados,
    mensaje: `Se emitieron ${creados} llamado(s) de atención.`,
  });
}

export async function emitirLlamadoManualService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede emitir llamados.');
  }
  const parsed = EmitirLlamadoManualRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  let periodo: { id: string };
  try {
    periodo = await obtenerPeriodoActivo();
  } catch (err) {
    return fail(
      'CONFLICT',
      err instanceof Error ? err.message : 'No hay un periodo académico activo.',
    );
  }

  const creado = await db.$transaction(async (tx) => {
    const becarioActivo = await tx.becario.findFirst({
      where: { id: parsed.data.becarioId, usuario: { activo: true } },
      select: { id: true },
    });
    if (!becarioActivo) return false;
    await tx.llamadoAtencion.create({
      data: {
        becarioId: parsed.data.becarioId,
        periodoId: periodo.id,
        motivo: parsed.data.motivo,
        estado: 'VIGENTE',
      },
    });
    await reconciliarActasEnTx(tx, parsed.data.becarioId, periodo.id);
    return true;
  });

  if (!creado) {
    return fail('NOT_FOUND', 'El becario seleccionado no existe o no está activo.');
  }

  return ok({ ok: true, mensaje: 'Llamado de atención emitido y actas evaluadas.' });
}

export async function levantarLlamadoService(
  actor: ActorContext,
  llamadoId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede levantar llamados.');
  }
  const parsed = LevantarLlamadoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Indica el motivo para levantar el llamado.',
    );
  }

  const llamado = await db.llamadoAtencion.findUnique({ where: { id: llamadoId } });
  if (!llamado) return fail('NOT_FOUND', 'Llamado no encontrado.');

  const motivo = parsed.data.motivoAnulacion;

  const levantado = await db
    .$transaction(async (tx) => {
      await bloquearActas(tx, llamado.becarioId, llamado.periodoId);
      await comprobarLlamadosLibres(tx, { id: llamadoId, estado: 'VIGENTE' });
      const updated = await tx.llamadoAtencion.updateMany({
        where: { id: llamadoId, estado: 'VIGENTE' },
        data: {
          estado: 'ANULADO',
          motivoAnulacion: motivo,
          anuladoPorId: actor.id,
          anuladoEn: new Date(),
        },
      });
      if (updated.count === 0) return false;
      await reconciliarActasEnTx(
        tx,
        llamado.becarioId,
        llamado.periodoId,
        `Llamado levantado por Directiva OP-A: ${motivo}`,
      );
      return true;
    })
    .catch((error: unknown) => {
      if (error instanceof LlamadoVinculadoError) return error;
      throw error;
    });

  if (levantado instanceof LlamadoVinculadoError) {
    return fail('CONFLICT', levantado.message);
  }
  if (!levantado) {
    return fail('CONFLICT', 'Este llamado ya fue anulado anteriormente.');
  }

  return ok({ ok: true, mensaje: 'Llamado levantado y actas recalculadas.' });
}

export async function crearActaUploadIntentService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<UploadIntentResponse>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede subir PDFs de actas.');
  }
  if (!r2Configurado()) {
    return fail('SERVICE_UNAVAILABLE', 'Cloudflare R2 no está configurado.');
  }

  const parsed = ActaUploadIntentRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Datos de carga del acta inválidos.',
    );
  }

  const acta = await db.actaCompromiso.findUnique({
    where: { id: parsed.data.actaId },
    include: { periodo: { select: { codigo: true } } },
  });
  if (!acta) return fail('NOT_FOUND', 'Acta no encontrada.');
  if (acta.estado !== 'PENDIENTE' || acta.revocadaEn) {
    return fail(
      'CONFLICT',
      'Solo se pueden emitir o actualizar actas vigentes en estado PENDIENTE.',
    );
  }
  if (acta.visibleBecario) {
    return fail(
      'CONFLICT',
      'Oculta el acta al becario antes de modificar el PDF o los llamados vinculados.',
    );
  }

  const token = crypto.randomUUID();
  const storageKeyStaging = `staging/actas/${acta.periodo.codigo}/${acta.becarioId}/${token}.pdf`;
  const storageKeyFinal = `actas/${acta.periodo.codigo}/${acta.becarioId}/${token}.pdf`;
  const expiraEn = new Date(Date.now() + TTL_UPLOAD_INTENT_SEGUNDOS * 1000);
  const delta = Math.max(0, parsed.data.tamano - (acta.archivoTamano ?? 0));

  let intentId = '';
  try {
    const intent = await db.$transaction(async (tx) => {
      await bloquearActas(tx, acta.becarioId, acta.periodoId);
      if (delta > 0) {
        await reservarCuotaR2(tx, 'ACTA', delta);
      }
      await verificarYLimpiarUploadIntentsUsuario(tx, actor.id);
      return tx.uploadIntentR2.create({
        data: {
          usuarioId: actor.id,
          particion: 'DISCIPLINA',
          storageKeyStaging,
          storageKeyFinal,
          mimeEsperado: 'application/pdf',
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
    'application/pdf',
    TTL_UPLOAD_INTENT_SEGUNDOS,
  );

  return ok({
    intentId,
    uploadUrl,
    expiresInSeconds: TTL_UPLOAD_INTENT_SEGUNDOS,
    method: 'PUT',
    headers: { 'Content-Type': 'application/pdf' },
    maxBytes: MAX_BYTES_ARCHIVO,
    storageKeyStaging,
  });
}

export async function confirmarActaUploadService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede emitir actas.');
  }

  const parsed = ActaUploadCommitRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const fecha = parseFechaBogota(parsed.data.fechaGeneracion);
  if (Number.isNaN(fecha.getTime())) {
    return fail('VALIDATION_ERROR', 'La fecha de emisión es inválida.');
  }

  let nuevaKey: string | null = null;
  let nuevoTamano: number | null = null;
  let nuevoNombre: string | null = null;
  let stagingKeyToClean: string | null = null;
  let intentIdToConfirm: string | null = null;

  if (parsed.data.intentId) {
    const intent = await db.uploadIntentR2.findUnique({
      where: { id: parsed.data.intentId },
    });
    if (!intent || intent.usuarioId !== actor.id || intent.particion !== 'DISCIPLINA') {
      return fail('NOT_FOUND', 'Intento de carga del PDF no encontrado.');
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

    const metaR2 = await headObjetoR2(intent.storageKeyStaging);
    if (!metaR2.exists || metaR2.contentLength <= 0 || metaR2.contentLength > MAX_BYTES_ARCHIVO) {
      await db.uploadIntentR2.update({
        where: { id: intent.id },
        data: { estado: 'CANCELADO' },
      });
      await eliminarObjetoR2(intent.storageKeyStaging);
      return fail('VALIDATION_ERROR', 'El archivo PDF no existe o supera el límite de 3 MB.');
    }

    const cabecera = await leerCabeceraBytesR2(intent.storageKeyStaging, 16);
    if (!verificarMagicBytes(cabecera, 'application/pdf')) {
      await db.uploadIntentR2.update({
        where: { id: intent.id },
        data: { estado: 'CANCELADO' },
      });
      await eliminarObjetoR2(intent.storageKeyStaging);
      return fail(
        'VALIDATION_ERROR',
        'El contenido del archivo no corresponde a un PDF válido.',
      );
    }

    await copiarObjetoR2(
      intent.storageKeyStaging,
      intent.storageKeyFinal,
      'application/pdf',
    );
    nuevaKey = intent.storageKeyFinal;
    nuevoTamano = metaR2.contentLength;
    stagingKeyToClean = intent.storageKeyStaging;
    intentIdToConfirm = intent.id;
  }

  let anteriorKey: string | null = null;
  try {
    await db.$transaction(
      async (tx) => {
        const ref = await tx.actaCompromiso.findUnique({
          where: { id: parsed.data.actaId },
          select: { id: true, becarioId: true, periodoId: true, numeroCiclo: true },
        });
        if (!ref) throw new EmisionActaError('Acta no encontrada.');

        await bloquearActas(tx, ref.becarioId, ref.periodoId);

        const actaActual = await tx.actaCompromiso.findUnique({
          where: { id: parsed.data.actaId },
        });
        if (!actaActual) throw new EmisionActaError('Acta no encontrada.');
        if (actaActual.estado !== 'PENDIENTE' || actaActual.revocadaEn) {
          throw new EmisionActaError(
            'Solo se pueden emitir o actualizar actas vigentes en estado PENDIENTE.',
          );
        }
        if (actaActual.visibleBecario) {
          throw new EmisionActaError(
            'Oculta el acta al becario antes de modificar el PDF o los llamados vinculados.',
          );
        }
        if (!nuevaKey && !actaActual.archivoStorageKey) {
          throw new EmisionActaError('Debes adjuntar el archivo PDF del acta.');
        }

        const llamadosTx = await tx.llamadoAtencion.findMany({
          where: {
            id: { in: parsed.data.llamadoIds },
            becarioId: actaActual.becarioId,
            periodoId: actaActual.periodoId,
            estado: 'VIGENTE',
            actasVinculadas: {
              none: {
                actaId: { not: actaActual.id },
                acta: WHERE_ACTA_EMITIDA_ACTIVA,
              },
            },
          },
          select: { id: true },
        });
        if (llamadosTx.length !== 3) {
          throw new EmisionActaError(
            'Los 3 llamados deben estar vigentes, libres y pertenecer al mismo becario y periodo.',
          );
        }

        if (intentIdToConfirm && nuevaKey && nuevoTamano !== null) {
          const upd = await tx.uploadIntentR2.updateMany({
            where: { id: intentIdToConfirm, estado: 'PENDIENTE' },
            data: { estado: 'CONFIRMADO' },
          });
          if (upd.count !== 1) {
            throw new EmisionActaError('El intento de subida ya fue utilizado.');
          }
          const delta = Math.max(0, nuevoTamano - (actaActual.archivoTamano ?? 0));
          if (delta > 0) {
            await reservarCuotaR2(tx, 'ACTA', delta);
          }
          anteriorKey = actaActual.archivoStorageKey ?? null;
          nuevoNombre = asegurarExtensionPdf(
            parsed.data.nombreArchivo,
            `acta-ciclo-${actaActual.numeroCiclo}`,
          );
        }

        await tx.actaLlamado.deleteMany({ where: { actaId: actaActual.id } });
        await tx.actaLlamado.createMany({
          data: parsed.data.llamadoIds.map((llamadoId) => ({
            actaId: actaActual.id,
            llamadoId,
          })),
        });

        await tx.actaCompromiso.update({
          where: { id: actaActual.id },
          data: {
            fechaGeneracion: fecha,
            emitidaEn: actaActual.emitidaEn ?? new Date(),
            emitidaPorId: actor.id,
            visibleBecario: parsed.data.visibleBecario,
            ...(nuevaKey && nuevoTamano !== null && nuevoNombre
              ? {
                  archivoNombre: nuevoNombre,
                  archivoMime: 'application/pdf',
                  archivoTamano: nuevoTamano,
                  archivoStorageKey: nuevaKey,
                }
              : {}),
          },
        });

        await reconciliarActasEnTx(tx, actaActual.becarioId, actaActual.periodoId);
      },
      { timeout: 20_000 },
    );
  } catch (err) {
    if (nuevaKey) await eliminarObjetoR2(nuevaKey);
    if (stagingKeyToClean) await eliminarObjetoR2(stagingKeyToClean);
    if (intentIdToConfirm) {
      await db.uploadIntentR2
        .update({ where: { id: intentIdToConfirm }, data: { estado: 'CANCELADO' } })
        .catch(() => null);
    }
    if (err instanceof CuotaR2ExcedidaError) return fail('QUOTA_EXCEEDED', err.message);
    if (err instanceof EmisionActaError) return fail('CONFLICT', err.message);
    throw err;
  }

  if (stagingKeyToClean) await eliminarObjetoR2(stagingKeyToClean);
  if (anteriorKey && anteriorKey !== nuevaKey) {
    await eliminarObjetoR2(anteriorKey);
  }

  return ok({
    ok: true,
    mensaje: parsed.data.visibleBecario
      ? 'Acta emitida y visible para el becario.'
      : 'Acta emitida correctamente (oculta para el becario).',
  });
}

export async function emitirActaWebService(
  actor: ActorContext,
  formData: FormData,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede emitir actas.');
  }

  const actaId = String(formData.get('actaId') ?? '').trim();
  const fechaGeneracionStr = String(formData.get('fechaGeneracion') ?? '').trim();
  const llamadoIdsRaw = formData
    .getAll('llamadoIds')
    .map((v) => String(v).trim())
    .filter(Boolean);
  const llamadoIds = [...new Set(llamadoIdsRaw)];
  const visibleRaw = String(formData.get('visibleBecario') ?? '').toLowerCase();
  const visibleBecario =
    visibleRaw === 'true' || visibleRaw === 'on' || visibleRaw === '1';

  if (!actaId) return fail('VALIDATION_ERROR', 'Acta inválida.');
  if (!FECHA_YMD_REGEX.test(fechaGeneracionStr)) {
    return fail(
      'VALIDATION_ERROR',
      'La fecha de emisión debe tener formato YYYY-MM-DD.',
    );
  }
  const fecha = parseFechaBogota(fechaGeneracionStr);
  if (Number.isNaN(fecha.getTime())) {
    return fail('VALIDATION_ERROR', 'La fecha de emisión es inválida.');
  }
  if (llamadoIdsRaw.length !== 3 || llamadoIds.length !== 3) {
    return fail(
      'VALIDATION_ERROR',
      'Debes seleccionar exactamente 3 llamados vigentes distintos.',
    );
  }

  const archivoRaw = formData.get('archivo');
  const archivo =
    archivoRaw instanceof File && archivoRaw.size > 0 ? archivoRaw : null;

  const actaPre = await db.actaCompromiso.findUnique({
    where: { id: actaId },
    include: { periodo: { select: { codigo: true } } },
  });
  if (!actaPre) return fail('NOT_FOUND', 'Acta no encontrada.');
  if (actaPre.estado !== 'PENDIENTE' || actaPre.revocadaEn) {
    return fail(
      'CONFLICT',
      'Solo se pueden emitir o actualizar actas vigentes en estado PENDIENTE.',
    );
  }
  if (actaPre.visibleBecario) {
    return fail(
      'CONFLICT',
      'Oculta el acta al becario antes de modificar el PDF o los llamados vinculados.',
    );
  }
  if (!archivo && !actaPre.archivoStorageKey) {
    return fail('VALIDATION_ERROR', 'Debes adjuntar el archivo PDF del acta.');
  }

  const llamadosPre = await db.llamadoAtencion.findMany({
    where: {
      id: { in: llamadoIds },
      becarioId: actaPre.becarioId,
      periodoId: actaPre.periodoId,
      estado: 'VIGENTE',
      actasVinculadas: {
        none: {
          actaId: { not: actaPre.id },
          acta: WHERE_ACTA_EMITIDA_ACTIVA,
        },
      },
    },
    select: { id: true },
  });
  if (llamadosPre.length !== 3) {
    return fail(
      'VALIDATION_ERROR',
      'Los 3 llamados deben estar vigentes, libres y pertenecer al mismo becario y periodo.',
    );
  }

  let nuevaKey: string | null = null;
  let nuevoNombre: string | null = null;

  if (archivo) {
    if (!r2Configurado()) {
      return fail(
        'SERVICE_UNAVAILABLE',
        'Cloudflare R2 no está configurado. Define las credenciales R2 en el servidor.',
      );
    }
    if (archivo.size > MAX_BYTES_ARCHIVO) {
      return fail('VALIDATION_ERROR', 'El archivo PDF supera el límite máximo de 3 MB.');
    }
    if (archivo.type !== 'application/pdf') {
      return fail('VALIDATION_ERROR', 'Solo se permiten archivos en formato PDF.');
    }
    const buffer = Buffer.from(await archivo.arrayBuffer());
    if (!verificarMagicBytes(buffer, 'application/pdf')) {
      return fail(
        'VALIDATION_ERROR',
        'El contenido del archivo no corresponde a un PDF válido.',
      );
    }

    const deltaPre = Math.max(0, archivo.size - (actaPre.archivoTamano ?? 0));
    let bytesUsados: number;
    try {
      bytesUsados = await obtenerUsoDisciplinaR2(db);
    } catch (err) {
      console.error('[disciplina] Error consultando cuota R2 antes de emitir acta:', err);
      return fail(
        'INTERNAL_ERROR',
        'No se pudo verificar la cuota de almacenamiento antes de emitir el acta. Revisa que las migraciones de la base de datos estén aplicadas.',
      );
    }
    if (deltaPre > 0 && bytesUsados + deltaPre > MAX_BYTES_DISCIPLINA) {
      return fail(
        'QUOTA_EXCEEDED',
        'Se alcanzó el límite de almacenamiento seguro para archivos de Disciplina (2 GB). Contacta a Directiva OP-A.',
      );
    }

    nuevaKey = `actas/${actaPre.periodo.codigo}/${actaPre.becarioId}/${crypto.randomUUID()}.pdf`;
    nuevoNombre = asegurarExtensionPdf(
      archivo.name,
      `acta-ciclo-${actaPre.numeroCiclo}`,
    );

    try {
      await subirObjetoR2(nuevaKey, buffer, 'application/pdf');
    } catch (err) {
      return fail(
        'SERVICE_UNAVAILABLE',
        err instanceof Error
          ? err.message
          : 'No se pudo subir el PDF del acta a Cloudflare R2.',
      );
    }
  }

  let anteriorKey: string | null = null;

  try {
    await db.$transaction(
      async (tx) => {
        const ref = await tx.actaCompromiso.findUnique({
          where: { id: actaId },
          select: { id: true, becarioId: true, periodoId: true },
        });
        if (!ref) throw new EmisionActaError('Acta no encontrada.');

        await bloquearActas(tx, ref.becarioId, ref.periodoId);

        const actaActual = await tx.actaCompromiso.findUnique({
          where: { id: actaId },
        });
        if (!actaActual) throw new EmisionActaError('Acta no encontrada.');
        if (actaActual.estado !== 'PENDIENTE' || actaActual.revocadaEn) {
          throw new EmisionActaError(
            'Solo se pueden emitir o actualizar actas vigentes en estado PENDIENTE.',
          );
        }
        if (actaActual.visibleBecario) {
          throw new EmisionActaError(
            'Oculta el acta al becario antes de modificar el PDF o los llamados vinculados.',
          );
        }
        if (!archivo && !actaActual.archivoStorageKey) {
          throw new EmisionActaError('Debes adjuntar el archivo PDF del acta.');
        }

        const llamadosTx = await tx.llamadoAtencion.findMany({
          where: {
            id: { in: llamadoIds },
            becarioId: actaActual.becarioId,
            periodoId: actaActual.periodoId,
            estado: 'VIGENTE',
            actasVinculadas: {
              none: {
                actaId: { not: actaActual.id },
                acta: WHERE_ACTA_EMITIDA_ACTIVA,
              },
            },
          },
          select: { id: true },
        });
        if (llamadosTx.length !== 3) {
          throw new EmisionActaError(
            'Los 3 llamados deben estar vigentes, libres y pertenecer al mismo becario y periodo.',
          );
        }

        if (archivo && nuevaKey) {
          const delta = Math.max(
            0,
            archivo.size - (actaActual.archivoTamano ?? 0),
          );
          await reservarCuotaR2(tx, 'ACTA', delta);
          anteriorKey = actaActual.archivoStorageKey ?? null;
        }

        await tx.actaLlamado.deleteMany({ where: { actaId: actaActual.id } });
        await tx.actaLlamado.createMany({
          data: llamadoIds.map((llamadoId) => ({
            actaId: actaActual.id,
            llamadoId,
          })),
        });

        await tx.actaCompromiso.update({
          where: { id: actaActual.id },
          data: {
            fechaGeneracion: fecha,
            emitidaEn: actaActual.emitidaEn ?? new Date(),
            emitidaPorId: actor.id,
            visibleBecario,
            ...(archivo && nuevaKey && nuevoNombre
              ? {
                  archivoNombre: nuevoNombre,
                  archivoMime: 'application/pdf',
                  archivoTamano: archivo.size,
                  archivoStorageKey: nuevaKey,
                }
              : {}),
          },
        });

        await reconciliarActasEnTx(tx, actaActual.becarioId, actaActual.periodoId);
      },
      { timeout: 20_000 },
    );
  } catch (err) {
    if (nuevaKey) await eliminarObjetoR2(nuevaKey);
    if (err instanceof CuotaR2ExcedidaError) return fail('QUOTA_EXCEEDED', err.message);
    if (err instanceof EmisionActaError) return fail('CONFLICT', err.message);
    console.error('[disciplina] Error inesperado en transacción de emisión de acta:', err);
    return fail(
      'INTERNAL_ERROR',
      'Error interno al guardar la emisión del acta en la base de datos. Revisa los logs del servidor.',
    );
  }

  if (anteriorKey && anteriorKey !== nuevaKey) {
    await eliminarObjetoR2(anteriorKey);
  }

  return ok({
    ok: true,
    mensaje: visibleBecario
      ? 'Acta emitida y visible para el becario.'
      : 'Acta emitida correctamente (oculta para el becario).',
  });
}

export async function cambiarVisibilidadActaService(
  actor: ActorContext,
  actaId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A cambia la visibilidad de actas.');
  }
  const parsed = CambiarVisibilidadActaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  const visible = parsed.data.visible;
  const resultado = await db.$transaction(async (tx) => {
    const ref = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      select: { id: true, becarioId: true, periodoId: true },
    });
    if (!ref) return fail('NOT_FOUND', 'Acta no encontrada.');

    await bloquearActas(tx, ref.becarioId, ref.periodoId);

    const acta = await tx.actaCompromiso.findUnique({ where: { id: actaId } });
    if (!acta || acta.estado === 'ANULADA' || acta.revocadaEn) {
      return fail(
        'CONFLICT',
        'No se puede cambiar la visibilidad de un acta anulada o revocada.',
      );
    }
    if (visible && !acta.archivoStorageKey && acta.estado !== 'FIRMADA') {
      return fail(
        'CONFLICT',
        'Debes cargar el PDF del acta antes de hacerla visible al becario.',
      );
    }
    if (visible && acta.estado === 'PENDIENTE' && !acta.emitidaEn) {
      return fail(
        'CONFLICT',
        'Debes emitir el acta antes de hacerla visible al becario.',
      );
    }

    await tx.actaCompromiso.update({
      where: { id: acta.id },
      data: { visibleBecario: visible },
    });

    return ok({
      ok: true as const,
      mensaje: visible
        ? 'Acta visible para el becario.'
        : 'Acta ocultada para el becario.',
    });
  });

  return resultado;
}

export async function firmarActaBecarioService(
  actor: ActorContext,
  actaId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'BECARIO') {
    return fail(
      'FORBIDDEN',
      'Solo el becario titular puede firmar el acta desde este flujo.',
    );
  }
  const parsed = FirmarActaBecarioRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ??
        'Debes confirmar que leíste y aceptas el acta de compromiso.',
    );
  }

  const versionLimpia = parsed.data.versionDocumento.trim();
  const becario = await db.becario.findUnique({
    where: { usuarioId: actor.id },
    select: { id: true },
  });
  if (!becario) {
    return fail('NOT_FOUND', 'No se encontró tu ficha de becario.');
  }

  return db.$transaction(async (tx) => {
    const ref = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      select: { id: true, becarioId: true, periodoId: true },
    });
    if (!ref || ref.becarioId !== becario.id) {
      return fail('FORBIDDEN', 'No autorizado para firmar esta acta.');
    }

    await bloquearActas(tx, ref.becarioId, ref.periodoId);

    const actaActual = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      include: { periodo: { select: { visibleBecario: true } } },
    });
    if (!actaActual || actaActual.becarioId !== becario.id) {
      return fail('FORBIDDEN', 'No autorizado para firmar esta acta.');
    }
    if (actaActual.estado === 'FIRMADA' && !actaActual.revocadaEn) {
      return fail('CONFLICT', 'Esta acta ya fue firmada anteriormente.');
    }
    if (
      actaActual.estado !== 'PENDIENTE' ||
      !actaActual.emitidaEn ||
      !actaActual.archivoStorageKey ||
      !actaActual.visibleBecario ||
      actaActual.revocadaEn !== null ||
      !actaActual.periodo.visibleBecario
    ) {
      return fail(
        'CONFLICT',
        'Esta acta no está disponible para firma en este momento.',
      );
    }

    const versionActual = calcularVersionActa({
      archivoStorageKey: actaActual.archivoStorageKey,
      actualizadoEn: actaActual.actualizadoEn,
    });
    if (versionActual !== versionLimpia) {
      return fail(
        'CONFLICT',
        'El documento del acta cambió recientemente. Recarga la página y revísalo antes de firmar.',
      );
    }

    await tx.actaCompromiso.update({
      where: { id: actaActual.id },
      data: {
        estado: 'FIRMADA',
        firmadaEn: new Date(),
        firmadaPorId: actor.id,
      },
    });

    return ok({ ok: true as const, mensaje: 'Acta firmada digitalmente.' });
  });
}

export async function marcarActaFirmadaService(
  actor: ActorContext,
  actaId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede marcar actas como firmadas.');
  }
  const parsed = MarcarActaFirmadaRequestSchema.safeParse(input ?? {});
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      'Las observaciones no pueden superar 1000 caracteres.',
    );
  }
  const obs = parsed.data.observaciones?.trim() || null;

  const marcada = await db.$transaction(async (tx) => {
    const ref = await tx.actaCompromiso.findUnique({
      where: { id: actaId },
      select: { id: true, becarioId: true, periodoId: true },
    });
    if (!ref) return false;
    await bloquearActas(tx, ref.becarioId, ref.periodoId);
    const updated = await tx.actaCompromiso.updateMany({
      where: {
        id: actaId,
        estado: 'PENDIENTE',
        emitidaEn: { not: null },
        archivoStorageKey: { not: null },
        revocadaEn: null,
      },
      data: {
        estado: 'FIRMADA',
        firmadaEn: new Date(),
        firmadaPorId: actor.id,
        observaciones: obs,
      },
    });
    return updated.count === 1;
  });

  if (!marcada) {
    return fail(
      'CONFLICT',
      'Solo se pueden firmar actas emitidas con PDF, vigentes y en estado PENDIENTE.',
    );
  }

  return ok({ ok: true, mensaje: 'Acta marcada como firmada.' });
}

export async function revocarActaCompromisoService(
  actor: ActorContext,
  actaId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A puede revocar actas.');
  }
  const parsed = RevocarActaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', 'Indica un motivo de 3 a 1000 caracteres.');
  }
  const { motivo: razon, recrearBorrador } = parsed.data;

  const revocada = await db.$transaction(async (tx) => {
    const acta = await tx.actaCompromiso.findUnique({ where: { id: actaId } });
    if (!acta) return false;
    await bloquearActas(tx, acta.becarioId, acta.periodoId);
    const ahora = new Date();
    const cambio = await tx.actaCompromiso.updateMany({
      where: {
        id: actaId,
        revocadaEn: null,
        OR: [
          { estado: 'FIRMADA' },
          {
            estado: 'PENDIENTE',
            emitidaEn: { not: null },
            archivoStorageKey: { not: null },
          },
        ],
      },
      data: {
        estado: 'ANULADA',
        visibleBecario: false,
        revocadaEn: ahora,
        anuladaEn: ahora,
        motivoRevocacion: razon,
        motivoAnulacion: razon,
      },
    });
    if (cambio.count === 1 && recrearBorrador) {
      await reconciliarActasEnTx(tx, acta.becarioId, acta.periodoId);
    }
    return cambio.count === 1;
  });

  if (!revocada) {
    return fail(
      'CONFLICT',
      'Solo se pueden revocar actas emitidas o firmadas vigentes.',
    );
  }

  return ok({ ok: true, mensaje: 'Acta revocada.' });
}

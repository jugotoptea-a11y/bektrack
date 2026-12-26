'use server';

import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import { parseFechaBogota } from '@/lib/fechas';
import { obtenerPeriodoActivoOpcional } from '@/lib/periodo';
import {
  MAX_BYTES_ARCHIVO,
  MIMES_PERMITIDOS_PROYECTO,
  eliminarObjetoR2,
  sanitizarNombreArchivo,
  subirObjetoR2,
  verificarMagicBytes,
} from '@/lib/r2';
import { CuotaR2ExcedidaError, MAX_BYTES_PROYECTOS, reservarCuotaR2 } from '@/lib/r2-quota';
import { requireProjectRole } from './auth';
import { progresoOficial } from './queries';

const RUTA_LISTA = '/dashboard/proyectos';
const ETAPAS_PLANTILLA = [
  'Planificación y reunión inicial',
  'Cotizaciones y presupuesto',
  'Ejecución y seguimiento',
  'Entregable final y cierre',
];

async function sesion() {
  const session = await auth();
  return session?.user ?? null;
}

/** Valida sesión `ADMIN` y cuenta activa en BD sin usar `redirect()`, preservando contratos RPC. */
async function sesionAdmin() {
  const user = await sesion();
  if (!user || user.rol !== 'ADMIN') return null;
  const estado = await obtenerEstadoUsuario(user.id);
  if (!estado.activo) return null;
  return user;
}

const fechaEsquema = z
  .string()
  .trim()
  .min(1, 'Selecciona una fecha.')
  .transform((v) => parseFechaBogota(v))
  .refine((d) => !Number.isNaN(d.getTime()), 'Fecha inválida.');

const ProyectoBaseSchema = z
  .object({
    nombre: z.string().trim().min(3, 'Escribe un nombre de proyecto.').max(160),
    fechaInicio: fechaEsquema,
    fechaFin: fechaEsquema,
    objetivo: z.string().trim().min(5, 'Describe el objetivo del proyecto.'),
    alcance: z.string().trim().min(5, 'Describe el alcance del proyecto.'),
    observaciones: z
      .string()
      .trim()
      .max(1000)
      .optional()
      .transform((v) => v || null),
  })
  .refine((d) => d.fechaFin >= d.fechaInicio, {
    message: 'La fecha de fin debe ser igual o posterior a la de inicio.',
    path: ['fechaFin'],
  });

/** Valida un enlace externo: solo https:, longitud <= 2048, sin credenciales y sin hosts/IP privados. */
function validarUrlExterna(raw: string): string | null {
  if (raw.length > 2048) return 'El enlace excede la longitud máxima permitida (2048 caracteres).';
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
  const sinCorchetes = host.startsWith('[') && host.endsWith(']') ? host.slice(1, -1) : host;
  if (sinCorchetes.includes(':')) {
    // Bloquea loopback, enlace local, ULA e IPv4-mapped en IPv6.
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

export async function crearProyecto(
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona proyectos.');

  const datos = ProyectoBaseSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return datos.error.issues[0]?.message ?? 'Revisa los datos del proyecto.';

  const periodoActivo = await obtenerPeriodoActivoOpcional();

  await db.$transaction(async (tx) => {
    const proyecto = await tx.proyecto.create({
      data: {
        periodoId: periodoActivo?.id ?? null,
        nombre: datos.data.nombre,
        fechaInicio: datos.data.fechaInicio,
        fechaFin: datos.data.fechaFin,
        objetivo: datos.data.objetivo,
        alcance: datos.data.alcance,
        observaciones: datos.data.observaciones,
      },
    });
    await tx.proyectoEtapa.createMany({
      data: ETAPAS_PLANTILLA.map((titulo, i) => ({
        proyectoId: proyecto.id,
        orden: i + 1,
        titulo,
      })),
    });
  });

  revalidatePath(RUTA_LISTA);
  return 'Proyecto creado con sus 4 etapas plantilla.';
}

export async function editarProyecto(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona proyectos.');

  const datos = ProyectoBaseSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return datos.error.issues[0]?.message ?? 'Revisa los datos del proyecto.';

  await db.proyecto.update({
    where: { id: proyectoId },
    data: {
      nombre: datos.data.nombre,
      fechaInicio: datos.data.fechaInicio,
      fechaFin: datos.data.fechaFin,
      objetivo: datos.data.objetivo,
      alcance: datos.data.alcance,
      observaciones: datos.data.observaciones,
    },
  });

  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return 'Proyecto actualizado.';
}

export async function archivarProyecto(
  proyectoId: string,
  archivado: boolean,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) return { ok: false, mensaje: 'Solo Directiva OP-A gestiona proyectos.' };

  await db.proyecto.update({ where: { id: proyectoId }, data: { archivado } });
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return {
    ok: true,
    mensaje: archivado ? 'Proyecto archivado.' : 'Proyecto desarchivado.',
  };
}

export async function actualizarEstadoProyecto(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona proyectos.');
  const estado = z.enum(['NO_INICIADO', 'EN_PLANIFICACION', 'EN_EJECUCION', 'PAUSADO', 'FINALIZADO', 'CANCELADO'])
    .safeParse(formData.get('estado'));
  if (!estado.success) return 'Estado inválido.';
  if (estado.data === 'FINALIZADO') {
    const resultado = await finalizarProyecto(proyectoId, String(formData.get('justificacionCierre') ?? ''));
    return resultado.mensaje;
  }
  await db.proyecto.update({ where: { id: proyectoId }, data: { estado: estado.data } });
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return 'Estado actualizado.';
}

const MiembroSchema = z.object({
  becarioId: z.string().min(1, 'Selecciona un becario.'),
  rol: z.enum(['LIDER', 'COLIDER', 'EQUIPO_TRABAJO']),
});

export async function vincularMiembro(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona el equipo.');

  const datos = MiembroSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) return datos.error.issues[0]?.message ?? 'Revisa el miembro.';

  const activo = await db.proyectoMiembro.findFirst({
    where: { proyectoId, becarioId: datos.data.becarioId, activo: true },
    select: { id: true },
  });

  if (activo) {
    // Si ya está activo, solo actualiza el rol sin tocar el historial previo.
    await db.proyectoMiembro.update({
      where: { id: activo.id },
      data: { rol: datos.data.rol },
    });
  } else {
    // Nueva fila de vinculación: conserva intactas las filas históricas (activo = false)
    // gracias al índice único parcial WHERE activo = true.
    try {
      await db.proyectoMiembro.create({
        data: {
          proyectoId,
          becarioId: datos.data.becarioId,
          rol: datos.data.rol,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        await db.proyectoMiembro.updateMany({
          where: { proyectoId, becarioId: datos.data.becarioId, activo: true },
          data: { rol: datos.data.rol },
        });
      } else {
        throw e;
      }
    }
  }

  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return 'Miembro vinculado al proyecto.';
}

export async function desvincularMiembro(
  miembroId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) return { ok: false, mensaje: 'Solo Directiva OP-A gestiona el equipo.' };

  const miembro = await db.proyectoMiembro.update({
    where: { id: miembroId },
    data: { activo: false, fechaDesvinculacion: new Date() },
    select: { proyectoId: true },
  });

  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${miembro.proyectoId}`);
  return { ok: true, mensaje: 'Miembro desvinculado.' };
}

export async function crearEtapa(
  proyectoId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona las etapas.');

  const titulo = String(formData.get('titulo') ?? '').trim();
  if (titulo.length < 3) return 'Escribe un título de etapa (mínimo 3 caracteres).';
  const fechaRaw = String(formData.get('fechaLimite') ?? '').trim();
  const fecha = fechaRaw ? fechaEsquema.safeParse(fechaRaw) : null;
  if (fecha && !fecha.success) return 'Fecha límite inválida.';

  await db.$transaction(async (tx) => {
    const max = await tx.proyectoEtapa.aggregate({
      where: { proyectoId },
      _max: { orden: true },
    });
    await tx.proyectoEtapa.create({
      data: {
        proyectoId,
        orden: (max._max.orden ?? 0) + 1,
        titulo,
        fechaLimite: fecha?.success ? fecha.data : null,
      },
    });
  });

  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return 'Etapa creada.';
}

export async function editarEtapa(
  etapaId: string,
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesionAdmin();
  if (!user) throw new Error('Solo Directiva OP-A gestiona las etapas.');
  const titulo = String(formData.get('titulo') ?? '').trim();
  if (titulo.length < 3) return 'Escribe un título de etapa (mínimo 3 caracteres).';
  const fechaRaw = String(formData.get('fechaLimite') ?? '').trim();
  const fecha = fechaRaw ? fechaEsquema.safeParse(fechaRaw) : null;
  if (fecha && !fecha.success) return 'Fecha límite inválida.';
  const etapa = await db.proyectoEtapa.update({
    where: { id: etapaId }, data: { titulo, fechaLimite: fecha?.success ? fecha.data : null },
    select: { proyectoId: true },
  });
  revalidatePath(`${RUTA_LISTA}/${etapa.proyectoId}`);
  return 'Etapa actualizada.';
}

export async function eliminarEtapa(
  etapaId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) return { ok: false, mensaje: 'Solo Directiva OP-A gestiona las etapas.' };

  const etapa = await db.proyectoEtapa.findUnique({
    where: { id: etapaId },
    select: { proyectoId: true, estado: true, _count: { select: { archivos: true } } },
  });
  if (!etapa) return { ok: false, mensaje: 'Etapa no encontrada.' };
  if (etapa.estado === 'APROBADO' || etapa._count.archivos > 0) {
    return {
      ok: false,
      mensaje: 'No se puede eliminar una etapa aprobada o que ya tiene archivos.',
    };
  }

  await db.proyectoEtapa.delete({ where: { id: etapaId } });
  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${etapa.proyectoId}`);
  return { ok: true, mensaje: 'Etapa eliminada.' };
}

/** Reordena una etapa intercambiando su `orden` con la etapa adyacente en transacción. */
export async function reordenarEtapa(
  etapaId: string,
  direccion: 'ARRIBA' | 'ABAJO',
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) {
    return { ok: false, mensaje: 'Solo Directiva OP-A puede reordenar etapas.' };
  }

  const resultado = await db.$transaction(async (tx) => {
    const actual = await tx.proyectoEtapa.findUnique({
      where: { id: etapaId },
      select: { id: true, proyectoId: true, orden: true },
    });
    if (!actual) return { ok: false as const, mensaje: 'Etapa no encontrada.' };

    const etapas = await tx.proyectoEtapa.findMany({
      where: { proyectoId: actual.proyectoId },
      orderBy: [{ orden: 'asc' }, { id: 'asc' }],
      select: { id: true, orden: true },
    });
    const idx = etapas.findIndex((e) => e.id === actual.id);
    const destinoIdx = direccion === 'ARRIBA' ? idx - 1 : idx + 1;
    if (idx < 0 || destinoIdx < 0 || destinoIdx >= etapas.length) {
      return { ok: false as const, mensaje: 'La etapa ya está en el límite del orden.' };
    }

    const vecina = etapas[destinoIdx];
    await tx.proyectoEtapa.update({ where: { id: actual.id }, data: { orden: vecina.orden } });
    await tx.proyectoEtapa.update({ where: { id: vecina.id }, data: { orden: actual.orden } });
    return { ok: true as const, proyectoId: actual.proyectoId };
  });

  if (!resultado.ok) return resultado;
  revalidatePath(`${RUTA_LISTA}/${resultado.proyectoId}`);
  return { ok: true, mensaje: 'Orden de etapas actualizado.' };
}

async function autorizarCarga(userId: string, proyectoId: string) {
  return requireProjectRole(userId, proyectoId, ['LIDER', 'COLIDER']);
}

export async function subirEvidencia(
  _prev: string | undefined,
  formData: FormData,
): Promise<string> {
  const user = await sesion();
  if (!user) return 'No autenticado.';

  const proyectoId = String(formData.get('proyectoId') ?? '').trim();
  const etapaId = String(formData.get('etapaId') ?? '').trim() || null;
  if (!proyectoId) return 'Proyecto inválido.';

  const authz = await autorizarCarga(user.id, proyectoId);
  if (!authz.ok) {
    return authz.motivo === 'not_found'
      ? 'Proyecto no encontrado.'
      : 'No tienes permisos para cargar evidencias en este proyecto.';
  }

  if (etapaId) {
    const etapa = await db.proyectoEtapa.findFirst({
      where: { id: etapaId, proyectoId },
      select: { id: true, estado: true },
    });
    if (!etapa) return 'La etapa no pertenece a este proyecto.';
    if (etapa.estado === 'APROBADO') return 'No se pueden cargar evidencias en una etapa aprobada.';
  }

  const archivo = formData.get('archivo');
  const urlExternaRaw = String(formData.get('urlExterna') ?? '').trim() || null;

  if (archivo instanceof File && archivo.size > 0) {
    if (archivo.size > MAX_BYTES_ARCHIVO) return 'El archivo supera el límite de 3 MB.';
    const mime = archivo.type;
    if (!MIMES_PERMITIDOS_PROYECTO.includes(mime as (typeof MIMES_PERMITIDOS_PROYECTO)[number])) {
      return 'Formato no permitido. Usa PDF, JPG, PNG, WEBP, DOCX, XLSX o PPTX.';
    }
    const buffer = Buffer.from(await archivo.arrayBuffer());
    if (!verificarMagicBytes(buffer, mime)) {
      return 'El contenido del archivo no coincide con su formato declarado.';
    }

    // Pre-chequeo rápido de cuota antes de subir a R2 (la reserva definitiva sigue siendo atómica en tx).
    const usoActual = await db.proyectoArchivo.aggregate({
      _sum: { tamano: true },
      where: { storageKey: { not: null } },
    });
    if ((usoActual._sum.tamano ?? 0) + archivo.size > MAX_BYTES_PROYECTOS) {
      return 'Se alcanzó el límite de almacenamiento seguro para archivos de proyectos (7.5 GB). Contacta a Directiva OP-A.';
    }

    const nombreSeguro = sanitizarNombreArchivo(archivo.name, 160) || 'archivo';
    const storageKey = `proyectos/${proyectoId}/${crypto.randomUUID()}`;

    try {
      await subirObjetoR2(storageKey, buffer, mime);
    } catch (err) {
      return err instanceof Error ? err.message : 'No se pudo subir el archivo a R2.';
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
            subidoPorId: user.id,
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
      if (err instanceof CuotaR2ExcedidaError) return err.message;
      throw err;
    }

    revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
    return 'Evidencia subida correctamente.';
  }

  if (urlExternaRaw) {
    const errorUrl = validarUrlExterna(urlExternaRaw);
    if (errorUrl) return errorUrl;

    await db.$transaction(async (tx) => {
      await tx.proyectoArchivo.create({
        data: {
          proyectoId,
          etapaId,
          nombre: urlExternaRaw,
          urlExterna: urlExternaRaw,
          subidoPorId: user.id,
        },
      });
      if (etapaId) {
        await tx.proyectoEtapa.updateMany({
          where: { id: etapaId, proyectoId, estado: { in: ['PENDIENTE', 'RECHAZADO'] } },
          data: { estado: 'CARGADO' },
        });
      }
    });

    revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
    return 'Enlace externo registrado.';
  }

  return 'Adjunta un archivo o escribe un enlace https:.';
}

export async function enviarEtapaARevision(
  etapaId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesion();
  if (!user) return { ok: false, mensaje: 'No autenticado.' };

  const etapa = await db.proyectoEtapa.findUnique({
    where: { id: etapaId },
    select: { proyectoId: true, estado: true },
  });
  if (!etapa) return { ok: false, mensaje: 'Etapa no encontrada.' };

  const authz = await autorizarCarga(user.id, etapa.proyectoId);
  if (!authz.ok) return { ok: false, mensaje: 'No tienes permisos para enviar esta etapa.' };

  if (etapa.estado !== 'CARGADO') {
    return { ok: false, mensaje: 'La etapa no está en un estado que permita enviarla a revisión.' };
  }

  const actualizado = await db.proyectoEtapa.updateMany({
    where: { id: etapaId, estado: 'CARGADO' },
    data: { estado: 'EN_REVISION' },
  });
  if (actualizado.count === 0) {
    return { ok: false, mensaje: 'La etapa no está en un estado que permita enviarla a revisión.' };
  }

  revalidatePath(`${RUTA_LISTA}/${etapa.proyectoId}`);
  return { ok: true, mensaje: 'Etapa enviada a revisión.' };
}

export async function revisarEtapa(
  etapaId: string,
  decision: 'APROBADO' | 'RECHAZADO',
  observacionAdmin?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) {
    return { ok: false, mensaje: 'Solo Directiva OP-A puede aprobar o rechazar etapas.' };
  }

  const etapa = await db.proyectoEtapa.findUnique({
    where: { id: etapaId },
    select: { proyectoId: true, estado: true },
  });
  if (!etapa) return { ok: false, mensaje: 'Etapa no encontrada.' };
  if (etapa.estado !== 'EN_REVISION') {
    return { ok: false, mensaje: 'Solo se pueden revisar etapas en estado EN_REVISION.' };
  }

  const observacion = observacionAdmin?.trim() || null;
  if (decision === 'RECHAZADO' && !observacion) {
    return { ok: false, mensaje: 'Indica el motivo del rechazo.' };
  }

  const actualizado = await db.proyectoEtapa.updateMany({
    where: { id: etapaId, estado: 'EN_REVISION' },
    data: {
      estado: decision,
      observacionAdmin: observacion,
      revisadoPorId: user.id,
      revisadoEn: new Date(),
    },
  });
  if (actualizado.count === 0) {
    return { ok: false, mensaje: 'La etapa ya fue revisada o cambió de estado.' };
  }

  revalidatePath(`${RUTA_LISTA}/${etapa.proyectoId}`);
  return { ok: true, mensaje: decision === 'APROBADO' ? 'Etapa aprobada.' : 'Etapa rechazada.' };
}

export async function finalizarProyecto(
  proyectoId: string,
  justificacionCierre?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const user = await sesionAdmin();
  if (!user) {
    return { ok: false, mensaje: 'Solo Directiva OP-A puede finalizar un proyecto.' };
  }

  const proyecto = await db.proyecto.findUnique({
    where: { id: proyectoId },
    select: { id: true, etapas: { select: { estado: true } } },
  });
  if (!proyecto) return { ok: false, mensaje: 'Proyecto no encontrado.' };

  const aprobadas = proyecto.etapas.filter((e) => e.estado === 'APROBADO').length;
  const totalEtapas = proyecto.etapas.length;
  const progreso = progresoOficial(aprobadas, totalEtapas);
  const justificacion = justificacionCierre?.trim() || null;

  if (progreso < 100 && !justificacion) {
    return {
      ok: false,
      mensaje: 'El proyecto no tiene el 100% de etapas aprobadas: ingresa una justificación para cerrarlo.',
    };
  }

  await db.proyecto.update({
    where: { id: proyectoId },
    data: { estado: 'FINALIZADO', justificacionCierre: justificacion },
  });

  revalidatePath(RUTA_LISTA);
  revalidatePath(`${RUTA_LISTA}/${proyectoId}`);
  return { ok: true, mensaje: 'Proyecto finalizado.' };
}

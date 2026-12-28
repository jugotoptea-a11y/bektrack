'use server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import bcrypt from 'bcryptjs';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import {
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
  utf8ByteLength,
} from '@/lib/contracts-bridge';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import { revocarSesionesMovilesUsuario } from '@/lib/mobile-auth';
import { eliminarObjetoR2 } from '@/lib/r2';
import { requireModule } from '@/lib/guards';
import { fechaYmdBogota } from '@/lib/fechas';
import { obtenerPeriodoActivoOpcional } from '@/lib/periodo';
import { resumenHoras } from '@/modules/horas/queries';

function fechaCortaBogota(fecha: Date): string {
  return fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' });
}

const BecarioSchema = z.object({
  nombre: z.string().trim().min(3, 'El nombre debe tener al menos 3 caracteres.'),
  email: z.string().trim().toLowerCase().email('Correo electrónico inválido.'),
  documento: z.string().trim().min(5, 'El documento debe tener al menos 5 caracteres.'),
  promocion: z.string().trim().optional(),
  programa: z.string().trim().min(3, 'Indica el programa académico.'),
  semestre: z.preprocess(
    (v) => (v === '' || v === null || v === undefined ? undefined : v),
    z.coerce.number().int().min(1).max(12).optional(),
  ),
  municipio: z.string().trim().max(120).optional(),
  nivelIngles: z.string().trim().max(40).optional(),
  telefono: z.string().trim().optional(),
  horasRequeridas: z.coerce.number().int().min(1).max(1000).default(100),
});

const EditarBecarioSchema = BecarioSchema.extend({
  nuevaClave: z
    .string()
    .optional()
    .transform((v) => v?.trim() ?? ''),
}).refine(
  (d) =>
    d.nuevaClave === '' ||
    (d.nuevaClave.length >= MIN_PASSWORD_LENGTH &&
      utf8ByteLength(d.nuevaClave) <= MAX_PASSWORD_BYTES),
  {
    message: `Si cambias la contraseña, debe tener entre ${MIN_PASSWORD_LENGTH} caracteres y ${MAX_PASSWORD_BYTES} bytes.`,
  },
);

export async function crearBecario(
  _prev: string | undefined,
  formData: FormData,
) {
  await requireModule('crm');
  const datos = BecarioSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) {
    return datos.error.issues[0]?.message ?? 'Revisa los datos del becario.';
  }
  const { nombre, email, promocion, municipio, nivelIngles, telefono, ...ficha } =
    datos.data;

  const existe = await db.usuario.findUnique({ where: { email } });
  if (existe) return 'Ya existe un usuario con ese correo.';

  // Contraseña inicial = documento; se recomienda cambiarla en el primer ingreso.
  const passwordHash = await bcrypt.hash(ficha.documento, 10);
  try {
    await db.$transaction(async (tx) => {
      const usuario = await tx.usuario.create({
        data: {
          nombre,
          email,
          passwordHash,
          rol: 'BECARIO',
          debeCambiarClave: true,
        },
      });
      await tx.becario.create({
        data: {
          ...ficha,
          promocion: promocion || null,
          municipio: municipio || null,
          nivelIngles: nivelIngles || null,
          telefono: telefono || null,
          usuarioId: usuario.id,
        },
      });
      if (municipio) {
        await tx.student.updateMany({
          where: { id: ficha.documento },
          data: { municipio },
        });
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return 'El correo o el documento ya están registrados.';
    }
    throw e;
  }
  revalidatePath('/dashboard/crm');
  return 'Becario creado.';
}

export async function editarBecario(
  becarioId: string,
  _prev: string | undefined,
  formData: FormData,
) {
  await requireModule('crm');
  const datos = EditarBecarioSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) {
    return datos.error.issues[0]?.message ?? 'Revisa los datos del becario.';
  }
  const {
    nombre,
    email,
    promocion,
    municipio,
    nivelIngles,
    telefono,
    nuevaClave,
    ...ficha
  } = datos.data;

  const actual = await db.becario.findUnique({
    where: { id: becarioId },
    select: { id: true, usuarioId: true, documento: true },
  });
  if (!actual) return 'El becario no existe.';

  const passwordHash = nuevaClave ? await bcrypt.hash(nuevaClave, 10) : undefined;

  try {
    await db.$transaction(async (tx) => {
      await tx.usuario.update({
        where: { id: actual.usuarioId },
        data: {
          nombre,
          email,
          ...(passwordHash
            ? { passwordHash, debeCambiarClave: true, tokenVersion: { increment: 1 } }
            : {}),
        },
      });
      if (passwordHash) {
        await revocarSesionesMovilesUsuario(tx, actual.usuarioId);
      }
      await tx.becario.update({
        where: { id: becarioId },
        data: {
          ...ficha,
          promocion: promocion || null,
          municipio: municipio || null,
          nivelIngles: nivelIngles || null,
          telefono: telefono || null,
        },
      });

      const estudiante = await tx.student.findUnique({
        where: { id: actual.documento },
        select: { id: true },
      });
      if (estudiante && ficha.documento !== actual.documento) {
        throw new Error('DOCUMENTO_BLOQUEADO_STUDENT');
      }
      if (estudiante) {
        const nombreNorm = nombre
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toUpperCase();
        await tx.student.update({
          where: { id: actual.documento },
          data: {
            nombre_completo: nombre,
            nombre_norm: nombreNorm,
            programa: ficha.programa,
            promo: promocion || null,
            municipio: municipio || null,
            correo: email,
            contacto: telefono || null,
          },
        });
      }
    });
  } catch (e) {
    if (e instanceof Error && e.message === 'DOCUMENTO_BLOQUEADO_STUDENT') {
      return 'No se puede cambiar el documento porque este becario ya tiene un horario vinculado.';
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return 'El correo o el documento ya pertenecen a otro usuario.';
    }
    throw e;
  }

  invalidarEstadoUsuarios();
  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/dependencias');
  return 'Datos del becario actualizados.';
}

export async function cambiarEstadoBecario(
  becarioId: string,
  activo: boolean,
  motivo?: string,
): Promise<{ ok: boolean; mensaje: string }> {
  await requireModule('crm');
  const motivoLimpio = motivo?.trim() ?? '';
  if (!activo && motivoLimpio.length < 3) {
    return {
      ok: false,
      mensaje: 'Explica el motivo de la desactivación (mínimo 3 caracteres).',
    };
  }

  const becario = await db.becario.findUnique({
    where: { id: becarioId },
    select: { id: true, usuarioId: true },
  });
  if (!becario) return { ok: false, mensaje: 'Becario no encontrado.' };

  await db.$transaction(async (tx) => {
    await tx.usuario.update({
      where: { id: becario.usuarioId },
      data: activo
        ? { activo: true, motivoDesactivacion: null, desactivadoEn: null }
        : {
            activo: false,
            motivoDesactivacion: motivoLimpio,
            desactivadoEn: new Date(),
            tokenVersion: { increment: 1 },
          },
    });
    if (!activo) {
      await revocarSesionesMovilesUsuario(tx, becario.usuarioId);
    }
    await tx.seguimiento.create({
      data: {
        becarioId: becario.id,
        tipo: 'observación',
        nota: activo
          ? 'Cuenta reactivada por el administrador.'
          : `Cuenta desactivada por el administrador. Motivo: ${motivoLimpio}`,
      },
    });
  });

  invalidarEstadoUsuarios();
  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/dependencias');
  return {
    ok: true,
    mensaje: activo ? 'Becario reactivado.' : 'Becario desactivado.',
  };
}

export async function eliminarBecario(
  becarioId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  await requireModule('crm');

  let clavesR2: string[] = [];
  let encontrado = false;

  try {
    await db.$transaction(async (tx) => {
      const becario = await tx.becario.findUnique({
        where: { id: becarioId },
        select: {
          id: true,
          usuarioId: true,
          excusas: { select: { soporteStorageKey: true } },
          actas: { select: { archivoStorageKey: true } },
        },
      });
      if (!becario) return;
      encontrado = true;
      clavesR2 = [
        ...(becario.excusas ?? []).map((e) => e.soporteStorageKey),
        ...(becario.actas ?? []).map((a) => a.archivoStorageKey),
      ].filter((k): k is string => Boolean(k));

      await tx.becario.delete({ where: { id: becario.id } });
      await tx.usuario.delete({ where: { id: becario.usuarioId } });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2003') {
      return {
        ok: false,
        mensaje:
          'No se puede eliminar definitivamente porque el becario tiene archivos de proyectos o tareas asociadas. Desactívalo en su lugar.',
      };
    }
    throw e;
  }

  if (!encontrado) return { ok: false, mensaje: 'Becario no encontrado.' };

  // Solo tras el COMMIT SQL exitoso eliminamos los archivos en R2 (best-effort).
  if (clavesR2.length > 0) {
    await Promise.allSettled(clavesR2.map((key) => eliminarObjetoR2(key)));
  }

  invalidarEstadoUsuarios();
  revalidatePath('/dashboard/crm');
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/dependencias');
  revalidatePath('/dashboard/solicitudes-staff');
  return { ok: true, mensaje: 'Becario eliminado definitivamente.' };
}

export async function actualizarHorasRequeridas(
  becarioId: string,
  horasRequeridas: number,
) {
  await requireModule('crm');
  const valor = z.coerce.number().int().min(1).max(1000).safeParse(horasRequeridas);
  if (!valor.success) return { ok: false, mensaje: 'Valor inválido (1-1000).' };

  await db.becario.update({
    where: { id: becarioId },
    data: { horasRequeridas: valor.data },
  });
  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  revalidatePath('/dashboard/conteo-horas');
  return { ok: true };
}

const ESTADOS_PERIODO = ['En curso', 'Cumplido', 'Pendiente', 'Exonerado'] as const;

export async function actualizarServicioPeriodo(
  becarioId: string,
  estado: string,
) {
  await requireModule('crm');
  const valor = z.enum(ESTADOS_PERIODO).safeParse(estado);
  if (!valor.success) return { ok: false };

  await db.becario.update({
    where: { id: becarioId },
    data: { servicioPeriodoLectivo: valor.data },
  });
  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  return { ok: true };
}

export type EstadoSeguimiento = {
  ok: boolean;
  mensaje: string;
};

export async function agregarSeguimiento(
  becarioId: string,
  _prev: EstadoSeguimiento | undefined,
  formData: FormData,
): Promise<EstadoSeguimiento> {
  await requireModule('crm');
  const datos = z
    .object({ tipo: z.string().trim().min(3), nota: z.string().trim().min(3) })
    .safeParse({ tipo: formData.get('tipo'), nota: formData.get('nota') });
  if (!datos.success) {
    return {
      ok: false,
      mensaje: 'Revisa el tipo y escribe una nota de al menos 3 caracteres.',
    };
  }

  const { tipo, nota } = datos.data;
  const hace10s = new Date(Date.now() - 10_000);

  const creado = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${becarioId}\0${tipo}\0${nota}`}, 0))`;
    const duplicado = await tx.seguimiento.findFirst({
      where: {
        becarioId,
        tipo,
        nota,
        fecha: { gte: hace10s },
      },
      select: { id: true },
    });
    if (duplicado) return false;
    await tx.seguimiento.create({ data: { becarioId, tipo, nota } });
    return true;
  });

  if (!creado) {
    return {
      ok: false,
      mensaje: 'Este seguimiento ya fue registrado hace unos segundos.',
    };
  }

  revalidatePath('/dashboard/crm');
  revalidatePath(`/dashboard/crm/${becarioId}`);
  return { ok: true, mensaje: 'Seguimiento guardado correctamente.' };
}

export async function guardarPromedioAcademico(_becarioId: string, _formData: FormData) {
  await requireModule('crm');
  return { ok: false, mensaje: 'El registro de promedios está deshabilitado.' };
}

export async function eliminarPromedioAcademico(_becarioId: string, _promedioId: string) {
  await requireModule('crm');
  return { ok: false, mensaje: 'La eliminación de promedios está deshabilitada.' };
}

export type HitoBecario = {
  id: string;
  tipo: 'REGISTRO' | 'LLAMADO' | 'ACTA' | 'PROYECTO' | 'DEPENDENCIA';
  fecha: string;
  titulo: string;
  detalle: string;
};

export type FichaBecarioData = {
  id: string;
  documento: string;
  promocion: string | null;
  programa: string;
  semestre: number | null;
  municipio: string | null;
  nivelIngles: string | null;
  telefono: string | null;
  horasRequeridas: number;
  servicioPeriodoLectivo: string;
  usuario: {
    nombre: string;
    email: string;
    activo: boolean;
    motivoDesactivacion: string | null;
    desactivadoEnIso: string | null;
    desactivadoEnTexto: string | null;
  };
  resumen: {
    horasRegistro: number;
    cantidadStaff: number;
    total: number;
    requeridas: number;
    porcentaje: number;
  };
  promedioStaff: string | null;
  solicitudesStaff: {
    id: string;
    calificacion: number;
    observacion: string | null;
    evaluadoEnTexto: string | null;
    eventoNombre: string;
    dependenciaNombre: string;
  }[];
  dependenciasAsignadas: {
    id: string;
    fechaInicioTexto: string;
    fechaFinTexto: string | null;
    motivoCambio: string | null;
    dependenciaNombre: string;
    periodoCodigo: string | null;
    activa: boolean;
  }[];
  seguimientos: {
    id: string;
    tipo: string;
    nota: string;
    fechaTexto: string;
  }[];
  hitos: HitoBecario[] | null;
  hitosError: string | null;
};

async function consultarHitosBecario(becarioId: string): Promise<HitoBecario[]> {
  const becario = await db.becario.findUnique({
    where: { id: becarioId },
    select: {
      id: true, creadoEn: true,
      llamados: {
        select: { id: true, creadoEn: true, motivo: true, anuladoEn: true, motivoAnulacion: true },
      },
      actas: {
        select: { id: true, numeroCiclo: true, creadoEn: true, emitidaEn: true, firmadaEn: true, revocadaEn: true, anuladaEn: true, motivoRevocacion: true },
      },
      proyectosMiembro: {
        select: { id: true, fechaVinculacion: true, fechaDesvinculacion: true, rol: true, proyecto: { select: { nombre: true } } },
      },
      dependenciasAsignadas: {
        select: { id: true, fechaInicio: true, fechaFin: true, motivoCambio: true, dependencia: { select: { nombre: true } } },
      },
    },
  });
  if (!becario) throw new Error('Becario no encontrado.');
  const hitos: Array<Omit<HitoBecario, 'fecha'> & { fecha: Date }> = [
    { id: 'registro:' + becario.id, tipo: 'REGISTRO', fecha: becario.creadoEn, titulo: 'Registro en plataforma', detalle: 'Alta del becario.' },
  ];
  for (const l of becario.llamados) {
    hitos.push({ id: 'llamado:' + l.id, tipo: 'LLAMADO', fecha: l.creadoEn, titulo: 'Llamado de atención', detalle: l.motivo });
    if (l.anuladoEn) hitos.push({ id: 'llamado-anulado:' + l.id, tipo: 'LLAMADO', fecha: l.anuladoEn, titulo: 'Llamado anulado', detalle: l.motivoAnulacion ?? l.motivo });
  }
  for (const a of becario.actas) {
    hitos.push({ id: 'acta:' + a.id, tipo: 'ACTA', fecha: a.emitidaEn ?? a.creadoEn, titulo: a.emitidaEn ? 'Acta emitida' : 'Acta creada', detalle: 'Ciclo ' + a.numeroCiclo });
    if (a.firmadaEn) hitos.push({ id: 'acta-firmada:' + a.id, tipo: 'ACTA', fecha: a.firmadaEn, titulo: 'Acta firmada', detalle: 'Ciclo ' + a.numeroCiclo });
    if (a.revocadaEn) hitos.push({ id: 'acta-revocada:' + a.id, tipo: 'ACTA', fecha: a.revocadaEn, titulo: 'Acta revocada', detalle: a.motivoRevocacion ?? 'Ciclo ' + a.numeroCiclo });
    else if (a.anuladaEn) hitos.push({ id: 'acta-anulada:' + a.id, tipo: 'ACTA', fecha: a.anuladaEn, titulo: 'Acta anulada', detalle: 'Ciclo ' + a.numeroCiclo });
  }
  for (const p of becario.proyectosMiembro) {
    hitos.push({ id: 'proyecto:' + p.id, tipo: 'PROYECTO', fecha: p.fechaVinculacion, titulo: 'Vinculación a proyecto', detalle: p.proyecto.nombre + ' · ' + p.rol });
    if (p.fechaDesvinculacion) hitos.push({ id: 'proyecto-fin:' + p.id, tipo: 'PROYECTO', fecha: p.fechaDesvinculacion, titulo: 'Salida de proyecto', detalle: p.proyecto.nombre });
  }
  for (const d of becario.dependenciasAsignadas) {
    hitos.push({ id: 'dependencia:' + d.id, tipo: 'DEPENDENCIA', fecha: d.fechaInicio, titulo: 'Asignación de dependencia', detalle: d.dependencia.nombre });
    if (d.fechaFin) hitos.push({ id: 'dependencia-fin:' + d.id, tipo: 'DEPENDENCIA', fecha: d.fechaFin, titulo: 'Fin de asignación', detalle: d.motivoCambio ?? d.dependencia.nombre });
  }
  return hitos.sort((a, b) => b.fecha.getTime() - a.fecha.getTime() || a.id.localeCompare(b.id))
    .slice(0, 100).map(h => ({ ...h, fecha: fechaYmdBogota(h.fecha) }));
}

export async function obtenerHitosBecario(becarioId: string): Promise<HitoBecario[]> {
  await requireModule('crm');
  return consultarHitosBecario(becarioId);
}

export async function obtenerFichaBecario(
  becarioId: string,
): Promise<{ ok: true; data: FichaBecarioData } | { ok: false; error: string }> {
  await requireModule('crm');

  const hitosPromise = consultarHitosBecario(becarioId)
    .then((hitos) => ({ hitos, hitosError: null as string | null }))
    .catch(() => ({
      hitos: null as HitoBecario[] | null,
      hitosError: 'No se pudieron cargar los hitos del becario.',
    }));

  try {
    const periodoActivo = await obtenerPeriodoActivoOpcional();
    const [becario, resumen, resultadoHitos] = await Promise.all([
      db.becario.findUnique({
        where: { id: becarioId },
        select: {
          id: true,
          documento: true,
          promocion: true,
          programa: true,
          semestre: true,
          municipio: true,
          nivelIngles: true,
          telefono: true,
          horasRequeridas: true,
          servicioPeriodoLectivo: true,
          usuario: {
            select: {
              nombre: true,
              email: true,
              activo: true,
              motivoDesactivacion: true,
              desactivadoEn: true,
            },
          },
          seguimientos: {
            orderBy: { fecha: 'desc' },
            take: 100,
            select: { id: true, tipo: true, nota: true, fecha: true },
          },
          dependenciasAsignadas: {
            orderBy: [{ fechaInicio: 'desc' }, { creadoEn: 'desc' }],
            take: 50,
            select: {
              id: true,
              fechaInicio: true,
              fechaFin: true,
              motivoCambio: true,
              dependencia: { select: { nombre: true } },
              periodo: { select: { codigo: true } },
            },
          },
          solicitudesStaff: {
            where: { calificacion: { not: null } },
            orderBy: { evaluadoEn: 'desc' },
            take: 50,
            select: {
              id: true,
              calificacion: true,
              observacion: true,
              evaluadoEn: true,
              solicitud: {
                select: {
                  nombreEvento: true,
                  dependencia: { select: { nombre: true } },
                },
              },
            },
          },
        },
      }),
      resumenHoras(becarioId, periodoActivo?.id ?? null).catch(() => null),
      hitosPromise,
    ]);

    if (!becario || !resumen) {
      return { ok: false, error: 'Becario no encontrado.' };
    }

    const evaluaciones = becario.solicitudesStaff.filter(
      (e): e is typeof e & { calificacion: number } => e.calificacion !== null,
    );
    const promedioStaff =
      evaluaciones.length > 0
        ? (
            evaluaciones.reduce((acc, e) => acc + e.calificacion, 0) /
            evaluaciones.length
          ).toFixed(1)
        : null;

    return {
      ok: true,
      data: {
        id: becario.id,
        documento: becario.documento,
        promocion: becario.promocion,
        programa: becario.programa,
        semestre: becario.semestre,
        municipio: becario.municipio,
        nivelIngles: becario.nivelIngles,
        telefono: becario.telefono,
        horasRequeridas: becario.horasRequeridas,
        servicioPeriodoLectivo: becario.servicioPeriodoLectivo,
        usuario: {
          nombre: becario.usuario.nombre,
          email: becario.usuario.email ?? '',
          activo: becario.usuario.activo,
          motivoDesactivacion: becario.usuario.motivoDesactivacion,
          desactivadoEnIso: becario.usuario.desactivadoEn
            ? becario.usuario.desactivadoEn.toISOString()
            : null,
          desactivadoEnTexto: becario.usuario.desactivadoEn
            ? fechaCortaBogota(becario.usuario.desactivadoEn)
            : null,
        },
        resumen: {
          horasRegistro: resumen.horasRegistro,
          cantidadStaff: resumen.cantidadStaff,
          total: resumen.total,
          requeridas: resumen.requeridas,
          porcentaje: resumen.porcentaje,
        },
        promedioStaff,
        solicitudesStaff: evaluaciones.map((ev) => ({
          id: ev.id,
          calificacion: ev.calificacion,
          observacion: ev.observacion,
          evaluadoEnTexto: ev.evaluadoEn ? fechaCortaBogota(ev.evaluadoEn) : null,
          eventoNombre: ev.solicitud.nombreEvento,
          dependenciaNombre: ev.solicitud.dependencia.nombre,
        })),
        dependenciasAsignadas: becario.dependenciasAsignadas.map((a) => ({
          id: a.id,
          fechaInicioTexto: fechaYmdBogota(a.fechaInicio),
          fechaFinTexto: a.fechaFin ? fechaYmdBogota(a.fechaFin) : null,
          motivoCambio: a.motivoCambio,
          dependenciaNombre: a.dependencia.nombre,
          periodoCodigo: a.periodo?.codigo ?? null,
          activa: !a.fechaFin,
        })),
        seguimientos: becario.seguimientos.map((s) => ({
          id: s.id,
          tipo: s.tipo,
          nota: s.nota,
          fechaTexto: fechaCortaBogota(s.fecha),
        })),
        hitos: resultadoHitos.hitos,
        hitosError: resultadoHitos.hitosError,
      },
    };
  } catch {
    return { ok: false, error: 'No se pudo cargar la ficha del becario.' };
  }
}

import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import {
  GuardarDependenciaRequestSchema,
  MAX_PASSWORD_BYTES,
  MIN_PASSWORD_LENGTH,
  PatchDependenciaRequestSchema,
  TrasladarBecarioDependenciaRequestSchema,
  utf8ByteLength,
  type DependenciaItem,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import { fechaYmdBogota, hoyBogotaYmd, parseFechaBogota } from '@/lib/fechas';
import {
  revocarSesionesMovilesUsuario,
  revocarSesionesMovilesUsuarios,
} from '@/lib/mobile-auth';
import { obtenerPeriodoActivoOpcional } from '@/lib/periodo';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';

const CLAVE_INICIAL_DEPENDENCIA = 'dependencia2026';

export async function listarDependenciasService(
  actor: ActorContext,
): Promise<ServiceResult<DependenciaItem[]>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A consulta las dependencias.');
  }

  const dependencias = await db.dependencia.findMany({
    orderBy: [{ activa: 'desc' }, { nombre: 'asc' }],
    include: {
      becarios: {
        where: { fechaFin: null },
        orderBy: { becario: { usuario: { nombre: 'asc' } } },
        select: {
          fechaInicio: true,
          becario: {
            select: {
              id: true,
              documento: true,
              usuario: { select: { nombre: true } },
            },
          },
        },
      },
    },
  });

  return ok(
    dependencias.map((d) => ({
      id: d.id,
      nombre: d.nombre,
      responsable: d.responsable,
      email: d.email,
      activa: d.activa,
      esInstitucional: d.esInstitucional,
      tieneUsuario: Boolean(d.usuarioId),
      becariosAsignadosCount: d.becarios.length,
      becariosAsignados: d.becarios.map((a) => ({
        becarioId: a.becario.id,
        nombre: a.becario.usuario.nombre,
        documento: a.becario.documento,
        fechaInicioIso: fechaYmdBogota(a.fechaInicio),
      })),
    })),
  );
}

export async function guardarDependenciaService(
  actor: ActorContext,
  id: string | null,
  input: unknown,
): Promise<ServiceResult<{ id?: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona dependencias.');
  }

  const parsed = GuardarDependenciaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      'Revisa el nombre, el responsable y el correo.',
    );
  }

  const { nombre, responsable, email, esInstitucional } = parsed.data;
  let claveInicial: string | null = id ? null : CLAVE_INICIAL_DEPENDENCIA;
  let depId = id ?? undefined;

  try {
    await db.$transaction(async (tx) => {
      const anterior = id
        ? await tx.dependencia.findUniqueOrThrow({ where: { id } })
        : null;
      if (id && !anterior?.usuarioId) {
        claveInicial = CLAVE_INICIAL_DEPENDENCIA;
      }
      const usuario = anterior?.usuarioId
        ? await tx.usuario.update({
            where: { id: anterior.usuarioId, rol: 'DEPENDENCIA' },
            data: { nombre },
          })
        : await tx.usuario.create({
            data: {
              nombre,
              rol: 'DEPENDENCIA',
              passwordHash: await bcrypt.hash(CLAVE_INICIAL_DEPENDENCIA, 10),
              debeCambiarClave: true,
            },
          });
      const data = { nombre, responsable, email, esInstitucional, usuarioId: usuario.id };
      if (id) {
        await tx.dependencia.update({ where: { id }, data });
      } else {
        const creada = await tx.dependencia.create({ data });
        depId = creada?.id;
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      const target = Array.isArray(e.meta?.target) ? (e.meta.target as string[]) : [];
      if (target.includes('email')) {
        const existente = await db.dependencia.findUnique({
          where: { email },
          select: { nombre: true, activa: true },
        });
        return fail(
          'CONFLICT',
          existente
            ? `El correo ${email} ya está asignado a "${existente.nombre}"${existente.activa ? '' : ' (dependencia inactiva)'}.`
            : `El correo ${email} ya está en uso.`,
        );
      }
      return fail('CONFLICT', 'El nombre de la dependencia ya está en uso.');
    }
    throw e;
  }

  invalidarEstadoUsuarios();
  return ok({
    id: depId,
    mensaje: claveInicial
      ? `Dependencia creada. Acceso con el correo registrado y clave inicial: ${claveInicial}.`
      : 'Perfil actualizado.',
  });
}

export async function cambiarClaveDependenciaService(
  actor: ActorContext,
  id: string | null,
  passwordRaw: unknown,
): Promise<ServiceResult<{ count: number; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A cambia contraseñas de dependencias.');
  }
  const claveLimpia = typeof passwordRaw === 'string' ? passwordRaw.trim() : '';
  if (
    claveLimpia.length < MIN_PASSWORD_LENGTH ||
    utf8ByteLength(claveLimpia) > MAX_PASSWORD_BYTES
  ) {
    return fail(
      'VALIDATION_ERROR',
      'La contraseña debe tener entre 8 caracteres y 72 bytes.',
    );
  }

  const passwordHash = await bcrypt.hash(claveLimpia, 10);
  const where = {
    rol: 'DEPENDENCIA' as const,
    dependencia: { is: id === null ? {} : { id } },
  };
  const result = await db.$transaction(async (tx) => {
    const usuarios = await tx.usuario.findMany({ where, select: { id: true } });
    const upd = await tx.usuario.updateMany({
      where,
      data: { passwordHash, debeCambiarClave: true, tokenVersion: { increment: 1 } },
    });
    await revocarSesionesMovilesUsuarios(
      tx,
      usuarios.map((u) => u.id),
    );
    return upd;
  });

  invalidarEstadoUsuarios();
  return ok({
    count: result.count,
    mensaje: `Contraseña actualizada en ${result.count} perfil(es).`,
  });
}

export async function alternarActivaDependenciaService(
  actor: ActorContext,
  id: string,
  desactivar: boolean,
  motivo?: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A activa o desactiva dependencias.');
  }
  const motivoLimpio = motivo?.trim() ?? '';
  if (desactivar && motivoLimpio.length < 3) {
    return fail(
      'VALIDATION_ERROR',
      'Explica el motivo de la desactivación (mínimo 3 caracteres).',
    );
  }

  await db.$transaction(async (tx) => {
    const dep = await tx.dependencia.findFirst({
      where: { id, usuarioId: { not: null } },
      select: { id: true, usuarioId: true },
    });
    if (!dep || !dep.usuarioId) return;

    await tx.dependencia.update({
      where: { id: dep.id },
      data: { activa: !desactivar },
    });
    await tx.usuario.update({
      where: { id: dep.usuarioId },
      data: desactivar
        ? {
            activo: false,
            motivoDesactivacion: motivoLimpio,
            desactivadoEn: new Date(),
            tokenVersion: { increment: 1 },
          }
        : {
            activo: true,
            motivoDesactivacion: null,
            desactivadoEn: null,
          },
    });
    if (desactivar) {
      await revocarSesionesMovilesUsuario(tx, dep.usuarioId);
    }
  });

  invalidarEstadoUsuarios();
  return ok({
    ok: true,
    mensaje: desactivar ? 'Dependencia desactivada.' : 'Dependencia reactivada.',
  });
}

export async function patchDependenciaService(
  actor: ActorContext,
  id: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  const parsed = PatchDependenciaRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }
  const data = parsed.data;
  if (data.accion === 'ALTERNAR_ACTIVA') {
    return alternarActivaDependenciaService(actor, id, data.desactivar, data.motivo);
  }
  if (data.accion === 'CAMBIAR_CLAVE') {
    const res = await cambiarClaveDependenciaService(actor, id, data.password);
    if (!res.ok) return res;
    return ok({ ok: true, mensaje: res.data.mensaje });
  }
  const res = await guardarDependenciaService(actor, id, data);
  if (!res.ok) return res;
  return ok({ ok: true, mensaje: res.data.mensaje });
}

export async function eliminarPerfilDependenciaService(
  actor: ActorContext,
  id: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A elimina perfiles de dependencias.');
  }
  await db.$transaction(async (tx) => {
    const d = await tx.dependencia.findUnique({
      where: { id },
      include: { _count: { select: { registros: true, solicitudesStaff: true } } },
    });
    if (!d) return;
    if (d._count.registros > 0 || d._count.solicitudesStaff > 0) {
      await tx.dependencia.update({
        where: { id },
        data: { activa: false, usuarioId: null, email: null },
      });
    } else {
      await tx.dependencia.delete({ where: { id } });
    }
    if (d.usuarioId) {
      await tx.usuario.delete({ where: { id: d.usuarioId, rol: 'DEPENDENCIA' } });
    }
  });
  invalidarEstadoUsuarios();
  return ok({ ok: true, mensaje: 'Perfil de dependencia eliminado.' });
}

export async function trasladarBecarioDependenciaService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A asigna o traslada becarios.');
  }
  const parsed = TrasladarBecarioDependenciaRequestSchema.safeParse(input);
  if (!parsed.success) {
    const raw = (input ?? {}) as Record<string, unknown>;
    if (!String(raw.becarioId ?? '').trim() || !String(raw.dependenciaId ?? '').trim()) {
      return fail(
        'VALIDATION_ERROR',
        'Selecciona un becario y una dependencia válidos.',
      );
    }
    return fail(
      'VALIDATION_ERROR',
      'La fecha efectiva no es válida (usa YYYY-MM-DD).',
    );
  }

  const becarioId = parsed.data.becarioId;
  const dependenciaId = parsed.data.dependenciaId;
  const fechaYmd = parsed.data.fechaEfectiva;
  const motivoCambio = parsed.data.motivoCambio?.trim() || null;

  const hoyYmd = hoyBogotaYmd();
  if (fechaYmd > hoyYmd) {
    return fail(
      'VALIDATION_ERROR',
      'No se permiten traslados con fecha futura; usa una fecha pasada o de hoy.',
    );
  }

  const fechaEfectiva = parseFechaBogota(fechaYmd);
  if (Number.isNaN(fechaEfectiva.getTime())) {
    return fail(
      'VALIDATION_ERROR',
      'La fecha efectiva no corresponde a una fecha calendario real.',
    );
  }

  const periodoIdFinal =
    parsed.data.periodoId !== undefined
      ? parsed.data.periodoId
      : (await obtenerPeriodoActivoOpcional())?.id ?? null;

  try {
    const resultado = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`asignacion_dep\0${becarioId}`}, 0))`;

      const activa = await tx.asignacionDependencia.findFirst({
        where: { becarioId, fechaFin: null },
        orderBy: { creadoEn: 'desc' },
      });

      if (activa) {
        if (activa.dependenciaId === dependenciaId) {
          return fail(
            'CONFLICT',
            'El becario ya está asignado a esa dependencia de Servicio Social.',
          );
        }
        const inicioActivaYmd = fechaYmdBogota(activa.fechaInicio);
        if (fechaYmd < inicioActivaYmd) {
          return fail(
            'VALIDATION_ERROR',
            `La fecha efectiva (${fechaYmd}) no puede ser anterior al inicio actual (${inicioActivaYmd}).`,
          );
        }
      }

      const hitoPosterior = await tx.asignacionDependencia.findFirst({
        where: {
          becarioId,
          fechaFin: { not: null, gt: fechaEfectiva },
        },
        select: { id: true, fechaFin: true },
      });
      if (hitoPosterior) {
        return fail(
          'CONFLICT',
          'La fecha efectiva se solapa con un historial cerrado posterior.',
        );
      }

      if (activa) {
        const fechaFinCierre =
          fechaEfectiva < activa.fechaInicio ? activa.fechaInicio : fechaEfectiva;
        const cerrado = await tx.asignacionDependencia.updateMany({
          where: { id: activa.id, fechaFin: null },
          data: {
            fechaFin: fechaFinCierre,
            motivoCambio: motivoCambio ?? activa.motivoCambio ?? 'Traslado de dependencia',
          },
        });
        if (cerrado.count !== 1) {
          return fail(
            'CONFLICT',
            'La asignación activa cambió concurrentemente. Intenta de nuevo.',
          );
        }
      }

      const fechaInicioNueva =
        activa && fechaEfectiva < activa.fechaInicio ? activa.fechaInicio : fechaEfectiva;

      await tx.asignacionDependencia.create({
        data: {
          dependenciaId,
          becarioId,
          periodoId: periodoIdFinal,
          fechaInicio: fechaInicioNueva,
          fechaFin: null,
          motivoCambio,
        },
      });

      return ok({
        ok: true as const,
        mensaje: activa
          ? 'Becario trasladado correctamente. El hito anterior quedó cerrado.'
          : 'Becario asignado correctamente a la dependencia.',
      });
    });

    return resultado;
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return fail(
        'CONFLICT',
        'Conflicto concurrente: el becario ya posee una dependencia activa.',
      );
    }
    throw error;
  }
}

export async function quitarBecarioDependenciaService(
  actor: ActorContext,
  dependenciaId: string,
  becarioId: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona asignaciones.');
  }
  if (!dependenciaId || !becarioId) {
    return fail('VALIDATION_ERROR', 'Dependencia o becario inválido.');
  }

  const hoyNorm = parseFechaBogota(hoyBogotaYmd()) ?? new Date();
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`asignacion_dep\0${becarioId}`}, 0))`;
    const activas = await tx.asignacionDependencia.findMany({
      where: { dependenciaId, becarioId, fechaFin: null },
      select: { id: true, fechaInicio: true },
    });
    for (const a of activas) {
      const fechaFinCierre = hoyNorm < a.fechaInicio ? a.fechaInicio : hoyNorm;
      await tx.asignacionDependencia.updateMany({
        where: { id: a.id, fechaFin: null },
        data: { fechaFin: fechaFinCierre },
      });
    }
  });

  return ok({ ok: true, mensaje: 'Asignación cerrada correctamente.' });
}

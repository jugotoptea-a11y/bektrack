import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import {
  ActualizarHorasRequeridasRequestSchema,
  ActualizarServicioPeriodoRequestSchema,
  AgregarSeguimientoRequestSchema,
  CrearBecarioRequestSchema,
  EditarBecarioRequestSchema,
  type BecarioCrmItem,
  type FichaBecarioContract,
  type HitoBecarioContract,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import { fechaYmdBogota } from '@/lib/fechas';
import { revocarSesionesMovilesUsuario } from '@/lib/mobile-auth';
import { obtenerPeriodoActivoOpcional } from '@/lib/periodo';
import { eliminarObjetoR2 } from '@/lib/r2';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { resumenHoras, resumenHorasListado } from '@/modules/horas/queries';

function fechaCortaBogota(fecha: Date): string {
  return fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' });
}

export async function listarBecariosCrmService(
  actor: ActorContext,
  opciones?: { q?: string; soloActivos?: boolean },
): Promise<ServiceResult<BecarioCrmItem[]>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A accede al CRM de becarios.');
  }

  const periodoActivo = await obtenerPeriodoActivoOpcional();
  const [becarios, resumenes] = await Promise.all([
    db.becario.findMany({
      where: opciones?.soloActivos ? { usuario: { activo: true } } : undefined,
      orderBy: { usuario: { nombre: 'asc' } },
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
        usuario: { select: { nombre: true, email: true, activo: true } },
        dependenciasAsignadas: {
          where: { fechaFin: null },
          take: 1,
          select: { dependencia: { select: { nombre: true } } },
        },
      },
    }),
    resumenHorasListado(undefined, periodoActivo?.id ?? null),
  ]);

  const mapaResumen = new Map(resumenes.map((r) => [r.becario.id, r]));
  const qNorm = opciones?.q?.trim().toLowerCase() ?? '';

  const filas: BecarioCrmItem[] = becarios
    .map((b) => {
      const res = mapaResumen.get(b.id);
      return {
        id: b.id,
        documento: b.documento,
        nombre: b.usuario.nombre,
        email: b.usuario.email,
        activo: b.usuario.activo,
        promocion: b.promocion ?? res?.becario.promocion ?? '—',
        programa: b.programa,
        semestre: b.semestre,
        municipio: b.municipio,
        nivelIngles: b.nivelIngles,
        telefono: b.telefono,
        horasRequeridas: b.horasRequeridas,
        servicioPeriodoLectivo: b.servicioPeriodoLectivo,
        dependenciaActiva: b.dependenciasAsignadas[0]?.dependencia.nombre ?? null,
        horasRegistradas: res?.horasRegistro ?? 0,
        porcentajeHoras: res?.porcentaje ?? 0,
      };
    })
    .filter((f) => {
      if (!qNorm) return true;
      return (
        f.nombre.toLowerCase().includes(qNorm) ||
        f.documento.toLowerCase().includes(qNorm) ||
        f.programa.toLowerCase().includes(qNorm) ||
        (f.email ?? '').toLowerCase().includes(qNorm) ||
        (f.dependenciaActiva ?? '').toLowerCase().includes(qNorm)
      );
    });

  return ok(filas);
}

export async function crearBecarioService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ id?: string; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A crea becarios.');
  }

  const raw = (input ?? {}) as Record<string, unknown>;
  const parsed = CrearBecarioRequestSchema.safeParse({
    ...raw,
    semestre:
      raw.semestre === '' || raw.semestre === null || raw.semestre === undefined
        ? null
        : raw.semestre,
  });
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos del becario.',
    );
  }

  const { nombre, email, promocion, municipio, nivelIngles, telefono, ...ficha } =
    parsed.data;

  const existe = await db.usuario.findUnique({ where: { email } });
  if (existe) return fail('CONFLICT', 'Ya existe un usuario con ese correo.');

  const passwordHash = await bcrypt.hash(ficha.documento, 10);
  let createdId: string | undefined;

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
      const bec = await tx.becario.create({
        data: {
          documento: ficha.documento,
          programa: ficha.programa,
          semestre: ficha.semestre ?? null,
          horasRequeridas: ficha.horasRequeridas,
          promocion: promocion || null,
          municipio: municipio || null,
          nivelIngles: nivelIngles || null,
          telefono: telefono || null,
          usuarioId: usuario.id,
        },
      });
      createdId = bec?.id;
      if (municipio) {
        await tx.student.updateMany({
          where: { id: ficha.documento },
          data: { municipio },
        });
      }
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return fail('CONFLICT', 'El correo o el documento ya están registrados.');
    }
    throw e;
  }

  return ok({ id: createdId, mensaje: 'Becario creado.' });
}

export async function editarBecarioService(
  actor: ActorContext,
  becarioId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A edita becarios.');
  }

  const raw = (input ?? {}) as Record<string, unknown>;
  const parsed = EditarBecarioRequestSchema.safeParse({
    ...raw,
    semestre:
      raw.semestre === '' || raw.semestre === null || raw.semestre === undefined
        ? null
        : raw.semestre,
  });
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos del becario.',
    );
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
  } = parsed.data;

  const actual = await db.becario.findUnique({
    where: { id: becarioId },
    select: { id: true, usuarioId: true, documento: true },
  });
  if (!actual) return fail('NOT_FOUND', 'El becario no existe.');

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
          documento: ficha.documento,
          programa: ficha.programa,
          semestre: ficha.semestre ?? null,
          horasRequeridas: ficha.horasRequeridas,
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
      return fail(
        'CONFLICT',
        'No se puede cambiar el documento porque este becario ya tiene un horario vinculado.',
      );
    }
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return fail('CONFLICT', 'El correo o el documento ya pertenecen a otro usuario.');
    }
    throw e;
  }

  invalidarEstadoUsuarios();
  return ok({ ok: true, mensaje: 'Datos del becario actualizados.' });
}

export async function cambiarEstadoBecarioService(
  actor: ActorContext,
  becarioId: string,
  activo: boolean,
  motivo?: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A cambia el estado de becarios.');
  }
  const motivoLimpio = motivo?.trim() ?? '';
  if (!activo && motivoLimpio.length < 3) {
    return fail(
      'VALIDATION_ERROR',
      'Explica el motivo de la desactivación (mínimo 3 caracteres).',
    );
  }

  const becario = await db.becario.findUnique({
    where: { id: becarioId },
    select: { id: true, usuarioId: true },
  });
  if (!becario) return fail('NOT_FOUND', 'Becario no encontrado.');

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
  return ok({
    ok: true,
    mensaje: activo ? 'Becario reactivado.' : 'Becario desactivado.',
  });
}

export async function eliminarBecarioService(
  actor: ActorContext,
  becarioId: string,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A elimina becarios.');
  }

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
      return fail(
        'CONFLICT',
        'No se puede eliminar definitivamente porque el becario tiene archivos de proyectos o tareas asociadas. Desactívalo en su lugar.',
      );
    }
    throw e;
  }

  if (!encontrado) return fail('NOT_FOUND', 'Becario no encontrado.');

  if (clavesR2.length > 0) {
    await Promise.allSettled(clavesR2.map((key) => eliminarObjetoR2(key)));
  }

  invalidarEstadoUsuarios();
  return ok({ ok: true, mensaje: 'Becario eliminado definitivamente.' });
}

export async function actualizarHorasRequeridasService(
  actor: ActorContext,
  becarioId: string,
  horasRequeridas: unknown,
): Promise<ServiceResult<{ ok: true }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A modifica la meta de horas.');
  }
  const parsed = ActualizarHorasRequeridasRequestSchema.safeParse({ horasRequeridas });
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Valor inválido (1-1000).');

  await db.becario.update({
    where: { id: becarioId },
    data: { horasRequeridas: parsed.data.horasRequeridas },
  });
  return ok({ ok: true });
}

export async function actualizarServicioPeriodoService(
  actor: ActorContext,
  becarioId: string,
  estado: unknown,
): Promise<ServiceResult<{ ok: true }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A actualiza el estado lectivo.');
  }
  const parsed = ActualizarServicioPeriodoRequestSchema.safeParse({ estado });
  if (!parsed.success) return fail('VALIDATION_ERROR', 'Estado lectivo inválido.');

  await db.becario.update({
    where: { id: becarioId },
    data: { servicioPeriodoLectivo: parsed.data.estado },
  });
  return ok({ ok: true });
}

export async function agregarSeguimientoService(
  actor: ActorContext,
  becarioId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A registra seguimientos.');
  }
  const parsed = AgregarSeguimientoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      'Revisa el tipo y escribe una nota de al menos 3 caracteres.',
    );
  }

  const { tipo, nota } = parsed.data;
  const hace10s = new Date(Date.now() - 10_000);

  const creado = await db.$transaction(async (tx) => {
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${becarioId}\0${tipo}\0${nota}`}, 0))`;
    const duplicado = await tx.seguimiento.findFirst({
      where: { becarioId, tipo, nota, fecha: { gte: hace10s } },
      select: { id: true },
    });
    if (duplicado) return false;
    await tx.seguimiento.create({ data: { becarioId, tipo, nota } });
    return true;
  });

  if (!creado) {
    return fail(
      'CONFLICT',
      'Este seguimiento ya fue registrado hace unos segundos.',
    );
  }

  return ok({ ok: true, mensaje: 'Seguimiento guardado correctamente.' });
}

export async function consultarHitosBecario(
  becarioId: string,
): Promise<HitoBecarioContract[]> {
  const becario = await db.becario.findUnique({
    where: { id: becarioId },
    select: {
      id: true,
      creadoEn: true,
      llamados: {
        select: {
          id: true,
          creadoEn: true,
          motivo: true,
          anuladoEn: true,
          motivoAnulacion: true,
        },
      },
      actas: {
        select: {
          id: true,
          numeroCiclo: true,
          creadoEn: true,
          emitidaEn: true,
          firmadaEn: true,
          revocadaEn: true,
          anuladaEn: true,
          motivoRevocacion: true,
        },
      },
      proyectosMiembro: {
        select: {
          id: true,
          fechaVinculacion: true,
          fechaDesvinculacion: true,
          rol: true,
          proyecto: { select: { nombre: true } },
        },
      },
      dependenciasAsignadas: {
        select: {
          id: true,
          fechaInicio: true,
          fechaFin: true,
          motivoCambio: true,
          dependencia: { select: { nombre: true } },
        },
      },
    },
  });
  if (!becario) throw new Error('Becario no encontrado.');

  const hitos: Array<Omit<HitoBecarioContract, 'fecha'> & { fecha: Date }> = [
    {
      id: 'registro:' + becario.id,
      tipo: 'REGISTRO',
      fecha: becario.creadoEn,
      titulo: 'Registro en plataforma',
      detalle: 'Alta del becario.',
    },
  ];
  for (const l of becario.llamados) {
    hitos.push({
      id: 'llamado:' + l.id,
      tipo: 'LLAMADO',
      fecha: l.creadoEn,
      titulo: 'Llamado de atención',
      detalle: l.motivo,
    });
    if (l.anuladoEn) {
      hitos.push({
        id: 'llamado-anulado:' + l.id,
        tipo: 'LLAMADO',
        fecha: l.anuladoEn,
        titulo: 'Llamado anulado',
        detalle: l.motivoAnulacion ?? l.motivo,
      });
    }
  }
  for (const a of becario.actas) {
    hitos.push({
      id: 'acta:' + a.id,
      tipo: 'ACTA',
      fecha: a.emitidaEn ?? a.creadoEn,
      titulo: a.emitidaEn ? 'Acta emitida' : 'Acta creada',
      detalle: 'Ciclo ' + a.numeroCiclo,
    });
    if (a.firmadaEn) {
      hitos.push({
        id: 'acta-firmada:' + a.id,
        tipo: 'ACTA',
        fecha: a.firmadaEn,
        titulo: 'Acta firmada',
        detalle: 'Ciclo ' + a.numeroCiclo,
      });
    }
    if (a.revocadaEn) {
      hitos.push({
        id: 'acta-revocada:' + a.id,
        tipo: 'ACTA',
        fecha: a.revocadaEn,
        titulo: 'Acta revocada',
        detalle: a.motivoRevocacion ?? 'Ciclo ' + a.numeroCiclo,
      });
    } else if (a.anuladaEn) {
      hitos.push({
        id: 'acta-anulada:' + a.id,
        tipo: 'ACTA',
        fecha: a.anuladaEn,
        titulo: 'Acta anulada',
        detalle: 'Ciclo ' + a.numeroCiclo,
      });
    }
  }
  for (const p of becario.proyectosMiembro) {
    hitos.push({
      id: 'proyecto:' + p.id,
      tipo: 'PROYECTO',
      fecha: p.fechaVinculacion,
      titulo: 'Vinculación a proyecto',
      detalle: p.proyecto.nombre + ' · ' + p.rol,
    });
    if (p.fechaDesvinculacion) {
      hitos.push({
        id: 'proyecto-fin:' + p.id,
        tipo: 'PROYECTO',
        fecha: p.fechaDesvinculacion,
        titulo: 'Salida de proyecto',
        detalle: p.proyecto.nombre,
      });
    }
  }
  for (const d of becario.dependenciasAsignadas) {
    hitos.push({
      id: 'dependencia:' + d.id,
      tipo: 'DEPENDENCIA',
      fecha: d.fechaInicio,
      titulo: 'Asignación de dependencia',
      detalle: d.dependencia.nombre,
    });
    if (d.fechaFin) {
      hitos.push({
        id: 'dependencia-fin:' + d.id,
        tipo: 'DEPENDENCIA',
        fecha: d.fechaFin,
        titulo: 'Fin de asignación',
        detalle: d.motivoCambio ?? d.dependencia.nombre,
      });
    }
  }

  return hitos
    .sort((a, b) => b.fecha.getTime() - a.fecha.getTime() || a.id.localeCompare(b.id))
    .slice(0, 100)
    .map((h) => ({ ...h, fecha: fechaYmdBogota(h.fecha) }));
}

export async function obtenerFichaBecarioService(
  actor: ActorContext,
  becarioId: string,
): Promise<ServiceResult<FichaBecarioContract>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A consulta fichas del CRM.');
  }

  const hitosPromise = consultarHitosBecario(becarioId)
    .then((hitos) => ({ hitos, hitosError: null as string | null }))
    .catch(() => ({
      hitos: null as HitoBecarioContract[] | null,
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
      return fail('NOT_FOUND', 'Becario no encontrado.');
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

    return ok({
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
    });
  } catch {
    return fail('INTERNAL_ERROR', 'No se pudo cargar la ficha del becario.');
  }
}

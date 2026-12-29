import { Prisma } from '@prisma/client';
import {
  ActualizarPeriodoRequestSchema,
  CrearPeriodoRequestSchema,
  type PeriodoAcademicoItem,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';

export async function listarPeriodosAdminService(
  actor: ActorContext,
): Promise<ServiceResult<PeriodoAcademicoItem[]>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona los periodos académicos.');
  }
  const periodos = await db.periodoAcademico.findMany({
    orderBy: [{ activo: 'desc' }, { codigo: 'desc' }],
  });
  return ok(
    periodos.map((p) => ({
      id: p.id,
      codigo: p.codigo,
      nombre: p.nombre,
      activo: p.activo,
      visibleAdmin: p.visibleAdmin,
      visibleBecario: p.visibleBecario,
      visibleDependencia: p.visibleDependencia,
      creadoEnIso: p.creadoEn.toISOString(),
    })),
  );
}

export async function crearPeriodoAcademicoService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona los periodos académicos.');
  }
  const parsed = CrearPeriodoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos del periodo.',
    );
  }

  try {
    await db.$transaction(async (tx) => {
      if (parsed.data.activarAhora) {
        await tx.periodoAcademico.updateMany({
          where: { activo: true },
          data: { activo: false },
        });
      }
      await tx.periodoAcademico.create({
        data: {
          codigo: parsed.data.codigo,
          nombre: parsed.data.nombre,
          activo: parsed.data.activarAhora,
          visibleAdmin: true,
          visibleBecario: true,
          visibleDependencia: true,
        },
      });
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return fail('CONFLICT', `El periodo ${parsed.data.codigo} ya existe.`);
    }
    throw e;
  }

  return ok({ ok: true, mensaje: `Periodo ${parsed.data.codigo} creado.` });
}

export async function actualizarPeriodoAcademicoService(
  actor: ActorContext,
  periodoId: string,
  input: unknown,
): Promise<ServiceResult<{ ok: true; mensaje: string }>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A gestiona los periodos académicos.');
  }
  const parsed = ActualizarPeriodoRequestSchema.safeParse(input);
  if (!parsed.success) {
    return fail('VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Datos inválidos.');
  }

  if (parsed.data.accion === 'ACTIVAR') {
    await db.$transaction([
      db.periodoAcademico.updateMany({
        where: { activo: true },
        data: { activo: false },
      }),
      db.periodoAcademico.update({
        where: { id: periodoId },
        data: { activo: true, visibleAdmin: true },
      }),
    ]);
    return ok({ ok: true, mensaje: 'Periodo activado.' });
  }

  await db.periodoAcademico.update({
    where: { id: periodoId },
    data: { [parsed.data.campo]: parsed.data.valor },
  });
  return ok({ ok: true, mensaje: 'Visibilidad del periodo actualizada.' });
}

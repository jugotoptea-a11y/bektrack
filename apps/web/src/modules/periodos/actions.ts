'use server';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';

const RUTAS_PERIODO = [
  '/dashboard',
  '/dashboard/periodos',
  '/dashboard/disciplina',
  '/dashboard/eventos',
  '/dashboard/conteo-horas',
  '/dashboard/registro-horas',
  '/dashboard/solicitudes-staff',
  '/dashboard/apoyos-staff',
  '/dashboard/proyectos',
  '/dashboard/crm',
  '/dashboard/metricas',
] as const;

function revalidarModulosPeriodo() {
  for (const ruta of RUTAS_PERIODO) {
    revalidatePath(ruta);
  }
}

async function soloAdminPeriodos() {
  const usuario = await requireModule('periodos');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A gestiona los periodos académicos.');
  }
  return usuario;
}

const PeriodoSchema = z.object({
  codigo: z
    .string()
    .trim()
    .regex(/^\d{4}-[12]$/, 'Usa formato YYYY-1 o YYYY-2 (ej. 2026-2, 2027-1).'),
  nombre: z.string().trim().min(3, 'Escribe un nombre descriptivo.').max(120),
  activarAhora: z.boolean().default(false),
});

export async function crearPeriodoAcademico(
  _prev: { ok: boolean; mensaje: string } | undefined,
  formData: FormData,
): Promise<{ ok: boolean; mensaje: string }> {
  await soloAdminPeriodos();
  const parsed = PeriodoSchema.safeParse({
    codigo: formData.get('codigo') ?? '',
    nombre: formData.get('nombre') ?? '',
    activarAhora: formData.get('activarAhora') === 'on',
  });
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? 'Revisa los datos del periodo.',
    };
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
      return { ok: false, mensaje: `El periodo ${parsed.data.codigo} ya existe.` };
    }
    throw e;
  }

  revalidarModulosPeriodo();
  return { ok: true, mensaje: `Periodo ${parsed.data.codigo} creado.` };
}

export async function activarPeriodoAcademico(periodoId: string) {
  await soloAdminPeriodos();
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
  revalidarModulosPeriodo();
}

export async function actualizarVisibilidadPeriodo(
  periodoId: string,
  campo: 'visibleAdmin' | 'visibleBecario' | 'visibleDependencia',
  valor: boolean,
) {
  await soloAdminPeriodos();
  await db.periodoAcademico.update({
    where: { id: periodoId },
    data: { [campo]: valor },
  });
  revalidarModulosPeriodo();
}

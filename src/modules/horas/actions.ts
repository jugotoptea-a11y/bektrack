'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { enviarNotificacionesExpo } from '@/lib/expo-push';
import { requireModule } from '@/lib/guards';
import { obtenerPeriodoActivo } from '@/lib/periodo';

function parseFechaBogota(v: string): Date {
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T12:00:00-05:00`);
  return new Date(v);
}

function finDeHoyBogota(): Date {
  const hoy = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
  return new Date(`${hoy}T23:59:59-05:00`);
}

const RegistroSchema = z.object({
  documento: z.string().min(5),
  dependenciaId: z.string().optional(),
  fecha: z
    .string()
    .trim()
    .min(1, 'Selecciona una fecha.')
    .transform(parseFechaBogota)
    .refine((f) => !Number.isNaN(f.getTime()), 'Fecha inválida.')
    .refine((f) => f <= finDeHoyBogota(), 'La fecha no puede ser futura.'),
  horas: z.coerce
    .number()
    .finite('Ingresa un número válido de horas.')
    .positive('Ingresa una cantidad de horas mayor a 0.')
    .max(500, 'El valor máximo por registro es 500 horas.'),
  actividad: z.string().trim().min(5, 'Describe brevemente la actividad realizada.'),
  diasSemana: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
  responsable: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((v) => v || null),
  calificacion: z
    .union([z.string(), z.number(), z.undefined()])
    .transform((v) => {
      if (v === undefined || v === '') return null;
      const n = Number(v);
      return Number.isInteger(n) ? n : Number.NaN;
    })
    .refine(
      (n) => n === null || (Number.isInteger(n) && n >= 1 && n <= 5),
      'La calificación debe ser un entero entre 1 y 5.',
    ),
  comentario: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
});

export async function registrarHoras(
  _prev: string | undefined,
  formData: FormData,
) {
  const usuario = await requireModule('registroHoras');
  if (usuario.rol === 'BECARIO') {
    throw new Error('Los becarios no pueden registrar horas sociales.');
  }

  const datos = RegistroSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) {
    return (
      datos.error.issues[0]?.message ??
      'Revisa los datos: fecha no futura, horas entre 0.1 y 500, y actividad descrita.'
    );
  }

  // La dependencia solo puede registrar a su nombre; Directiva OP-A elige la dependencia.
  const dependencia = await db.dependencia.findFirst({
    where:
      usuario.rol === 'DEPENDENCIA'
        ? { usuarioId: usuario.id, activa: true }
        : { id: datos.data.dependenciaId, activa: true },
  });
  if (!dependencia) return 'Dependencia no encontrada o inactiva.';

  const becario = await db.becario.findUnique({
    where: { documento: datos.data.documento },
    select: {
      id: true,
      usuario: { select: { expoPushToken: true } },
    },
  });
  if (!becario) return 'No existe un becario con ese documento.';

  if (usuario.rol === 'DEPENDENCIA') {
    const asignado = await db.asignacionDependencia.findUnique({
      where: {
        dependenciaId_becarioId: {
          dependenciaId: dependencia.id,
          becarioId: becario.id,
        },
      },
      select: { id: true },
    });
    if (!asignado) {
      return 'Solo puedes registrar horas a los becarios asignados a tu dependencia.';
    }
  }

  // Solo la dependencia solicitante (o Directiva OP-A si la dependencia es propia de OP-A) puede calificar/comentar.
  const puedeValorar =
    usuario.rol === 'DEPENDENCIA' ||
    (usuario.rol === 'ADMIN' && dependencia.esInstitucional);
  if (
    !puedeValorar &&
    (datos.data.calificacion !== null || datos.data.comentario !== null)
  ) {
    return 'Solo la dependencia dueña (o Directiva OP-A en sus asignaciones propias) puede calificar o comentar el servicio social.';
  }

  const periodoActivo = await obtenerPeriodoActivo();

  // Las horas de servicio social se registran directamente como vigentes (sin flujo de aprobación)
  await db.registroHoras.create({
    data: {
      becarioId: becario.id,
      dependenciaId: dependencia.id,
      periodoId: periodoActivo.id,
      fecha: datos.data.fecha,
      horas: datos.data.horas,
      actividad: datos.data.actividad,
      diasSemana: datos.data.diasSemana,
      responsable: datos.data.responsable ?? dependencia.responsable,
      calificacion: puedeValorar ? datos.data.calificacion : null,
      comentario: puedeValorar ? datos.data.comentario : null,
      estado: 'APROBADO',
    },
  });
  if (becario.usuario.expoPushToken) {
    void enviarNotificacionesExpo([
      {
        to: becario.usuario.expoPushToken,
        title: 'Nuevas horas sociales registradas',
        body: `${dependencia.nombre} registró ${datos.data.horas} h en tu historial.`,
        data: { tipo: 'registro_horas' },
      },
    ]);
  }

  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/conteo-horas');
  revalidatePath('/dashboard/crm');
  revalidatePath('/dashboard');
  return 'Horas registradas correctamente.';
}

export async function eliminarRegistroHoras(id: string) {
  const usuario = await requireModule('registroHoras');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo Directiva OP-A puede eliminar registros de horas');
  }
  await db.registroHoras.deleteMany({ where: { id } });
  revalidatePath('/dashboard/registro-horas');
  revalidatePath('/dashboard/conteo-horas');
  revalidatePath('/dashboard/crm');
}

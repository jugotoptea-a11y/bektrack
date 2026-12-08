'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { enviarNotificacionesExpo } from '@/lib/expo-push';
import { requireModule } from '@/lib/guards';

const RegistroSchema = z.object({
  documento: z.string().min(5),
  dependenciaId: z.string().optional(),
  fecha: z.coerce
    .date()
    .refine((f) => f <= new Date(), 'La fecha no puede ser futura'),
  horas: z.coerce
    .number()
    .positive('Ingresa una cantidad de horas mayor a 0.')
    .max(999.9, 'El valor máximo por registro es 999.9 horas.'),
  actividad: z.string().trim().min(5, 'Describe brevemente la actividad realizada.'),
});

export async function registrarHoras(
  _prev: string | undefined,
  formData: FormData,
) {
  const usuario = await requireModule('registroHoras');
  const datos = RegistroSchema.safeParse(Object.fromEntries(formData));
  if (!datos.success) {
    return (
      datos.error.issues[0]?.message ??
      'Revisa los datos: fecha no futura, horas mayores a 0 y actividad descrita.'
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

  // Las horas de servicio social se registran directamente como vigentes (sin flujo de aprobación)
  await db.registroHoras.create({
    data: {
      becarioId: becario.id,
      dependenciaId: dependencia.id,
      fecha: datos.data.fecha,
      horas: datos.data.horas,
      actividad: datos.data.actividad,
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

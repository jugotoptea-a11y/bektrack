'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { firmarToken } from './token';
import { procesarEscaneoQr, type RespuestaEscaneo } from './procesar-escaneo';

export type { RespuestaEscaneo };

const ruta = '/dashboard/eventos';

async function soloAdmin() {
  const usuario = await requireModule('eventos');
  if (usuario.rol !== 'ADMIN') {
    throw new Error('Solo el administrador gestiona eventos y asistencia');
  }
  return usuario;
}

const EventoUnificadoSchema = z.object({
  nombre: z.string().trim().min(3, 'Escribe un nombre de al menos 3 caracteres.').max(140),
  fecha: z
    .string()
    .trim()
    .min(1, 'Selecciona una fecha.')
    .transform((v) => {
      // Interpreta fechas YYYY-MM-DD en zona horaria America/Bogota (UTC-5)
      if (/^\d{4}-\d{2}-\d{2}$/.test(v)) return new Date(`${v}T12:00:00-05:00`);
      return new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}-05:00`);
    })
    .refine((d) => !Number.isNaN(d.getTime()), 'Fecha inválida.'),
  horaInicio: z.string().trim().max(20).optional().default(''),
  lugar: z.string().trim().min(2, 'Indica la ubicación del evento.').max(160),
  notas: z
    .string()
    .trim()
    .max(500)
    .optional()
    .transform((v) => v || null),
});

export async function crearEventoUnificado(_prev: string | undefined, form: FormData) {
  await soloAdmin();
  const datos = EventoUnificadoSchema.safeParse({
    nombre: form.get('nombre') ?? '',
    fecha: form.get('fecha') ?? '',
    horaInicio: form.get('horaInicio') ?? '',
    lugar: form.get('lugar') ?? '',
    notas: form.get('notas') ?? '',
  });
  if (!datos.success) {
    return datos.error.issues[0]?.message ?? 'Revisa los datos del evento.';
  }
  await db.evento.create({
    data: {
      nombre: datos.data.nombre,
      fecha: datos.data.fecha,
      horaInicio: datos.data.horaInicio,
      lugar: datos.data.lugar,
      notas: datos.data.notas,
    },
  });
  revalidatePath(ruta);
  return 'Evento creado con espacio de asistencia QR habilitado.';
}

export async function eliminarEvento(id: string) {
  await soloAdmin();
  await db.evento.deleteMany({ where: { id } });
  revalidatePath(ruta);
}

/** El becario pide un QR nuevo cada pocos segundos; el token vence en 60 s. */
export async function obtenerTokenQr() {
  const usuario = await requireModule('eventos');
  const becario = await db.becario.findUnique({
    where: { usuarioId: usuario.id },
    select: { id: true },
  });
  if (!becario) throw new Error('Tu usuario no tiene ficha de becario.');
  return firmarToken(becario.id);
}

export async function registrarEscaneo(entrada: {
  eventoId: string;
  token: string;
  tipo: 'INICIO' | 'FIN';
}): Promise<RespuestaEscaneo> {
  await soloAdmin();
  const resultado = await procesarEscaneoQr(entrada);
  if (resultado.estado === 'ok') {
    revalidatePath(`${ruta}/${entrada.eventoId}`);
  }
  return resultado;
}

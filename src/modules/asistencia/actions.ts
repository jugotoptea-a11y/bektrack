'use server';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { firmarToken } from './token';
import { procesarEscaneoQr, type RespuestaEscaneo } from './procesar-escaneo';

export type { RespuestaEscaneo };

const ruta = '/dashboard/asistencia';

async function soloAdmin() {
  const usuario = await requireModule('asistencia');
  if (usuario.rol !== 'ADMIN') throw new Error('Solo el administrador gestiona la asistencia');
  return usuario;
}

const ReunionSchema = z.object({
  nombre: z.string().trim().min(3).max(120),
  fecha: z
    .string()
    .optional()
    .transform((v) => {
      if (!v) return new Date();
      // Los inputs datetime-local llegan sin zona horaria; se interpretan en America/Bogota (UTC-5)
      return new Date(/[zZ]|[+-]\d{2}:\d{2}$/.test(v) ? v : `${v}-05:00`);
    })
    .refine((d) => !Number.isNaN(d.getTime()), 'Fecha inválida'),
});

export async function crearReunion(_prev: string | undefined, form: FormData) {
  await soloAdmin();
  const datos = ReunionSchema.safeParse({
    nombre: form.get('nombre') ?? '',
    fecha: form.get('fecha') || undefined,
  });
  if (!datos.success) return 'Escribe un nombre de al menos 3 caracteres.';
  await db.reunion.create({ data: datos.data });
  revalidatePath(ruta);
  return 'Reunión creada.';
}

export async function eliminarReunion(id: string) {
  await soloAdmin();
  await db.reunion.deleteMany({ where: { id } });
  revalidatePath(ruta);
}

/** El becario pide un QR nuevo cada pocos segundos; el token vence en 60 s. */
export async function obtenerTokenQr() {
  const usuario = await requireModule('asistencia');
  const becario = await db.becario.findUnique({
    where: { usuarioId: usuario.id },
    select: { id: true },
  });
  if (!becario) throw new Error('Tu usuario no tiene ficha de becario.');
  return firmarToken(becario.id);
}

export async function registrarEscaneo(entrada: {
  reunionId: string;
  token: string;
  tipo: 'INICIO' | 'FIN';
}): Promise<RespuestaEscaneo> {
  await soloAdmin();
  const resultado = await procesarEscaneoQr(entrada);
  if (resultado.estado === 'ok') {
    revalidatePath(`${ruta}/${entrada.reunionId}`);
  }
  return resultado;
}

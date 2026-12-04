import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '@/lib/db';
import { verificarToken } from './token';

export type RespuestaEscaneo =
  | { estado: 'ok'; nombre: string; documento: string }
  | { estado: 'duplicado' | 'error'; mensaje: string };

export const EscaneoSchema = z.object({
  reunionId: z.string().min(1),
  token: z.string().min(1).max(300),
  tipo: z.enum(['INICIO', 'FIN']),
});

/**
 * Regla de negocio pura compartida entre los Server Actions web y `/api/mobile/asistencia/escanear`.
 */
export async function procesarEscaneoQr(entrada: {
  reunionId: string;
  token: string;
  tipo: 'INICIO' | 'FIN';
}): Promise<RespuestaEscaneo> {
  const datos = EscaneoSchema.safeParse(entrada);
  if (!datos.success) return { estado: 'error', mensaje: 'Datos de escaneo inválidos.' };
  const { reunionId, token, tipo } = datos.data;

  const verificado = verificarToken(token);
  if (!verificado.ok) {
    const mensajes = {
      formato: 'El código no es un QR de BECATRACK.',
      firma: 'El código no es válido.',
      vencido: 'El código venció. Pide al becario que muestre el QR actualizado.',
    } as const;
    return { estado: 'error', mensaje: mensajes[verificado.motivo] };
  }

  const [reunion, becario] = await Promise.all([
    db.reunion.findUnique({ where: { id: reunionId }, select: { id: true } }),
    db.becario.findFirst({
      where: { id: verificado.becarioId, usuario: { activo: true } },
      select: {
        id: true,
        documento: true,
        usuario: { select: { nombre: true } },
        escaneos: { where: { reunionId }, select: { tipo: true } },
      },
    }),
  ]);
  if (!reunion) return { estado: 'error', mensaje: 'La reunión no existe.' };
  if (!becario) return { estado: 'error', mensaje: 'Becario no encontrado o inactivo.' };

  const nombre = becario.usuario.nombre;
  if (tipo === 'FIN' && !becario.escaneos.some((e) => e.tipo === 'INICIO')) {
    return { estado: 'error', mensaje: `${nombre} no tiene registro de INICIO.` };
  }

  try {
    await db.escaneo.create({ data: { reunionId, becarioId: becario.id, tipo } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { estado: 'duplicado', mensaje: `${nombre} ya tiene ${tipo} en esta reunión.` };
    }
    throw e;
  }

  return { estado: 'ok', nombre, documento: becario.documento };
}

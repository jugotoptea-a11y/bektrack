import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { db } from '@/lib/db';
import { ejecutarPostRespuesta } from '@/lib/post-response';
import { emitirEventoPusher } from '@/lib/pusher';
import { verificarToken } from './token';

export type RespuestaEscaneo =
  | { estado: 'ok'; nombre: string; documento: string }
  | { estado: 'duplicado' | 'error'; mensaje: string };

export const EscaneoSchema = z
  .object({
    eventoId: z.string().min(1).optional(),
    reunionId: z.string().min(1).optional(),
    token: z.string().min(1).max(300),
    tipo: z.enum(['INICIO', 'FIN']),
  })
  .refine((d) => Boolean(d.eventoId || d.reunionId), {
    message: 'Debes indicar el evento.',
  })
  .transform((d) => ({
    eventoId: (d.eventoId ?? d.reunionId)!,
    token: d.token,
    tipo: d.tipo,
  }));

/**
 * Regla de negocio pura compartida entre los Server Actions web y `/api/v1/asistencia/escanear`.
 */
export async function procesarEscaneoQr(entrada: {
  eventoId?: string;
  reunionId?: string;
  token: string;
  tipo: 'INICIO' | 'FIN';
}): Promise<RespuestaEscaneo> {
  const datos = EscaneoSchema.safeParse(entrada);
  if (!datos.success) return { estado: 'error', mensaje: 'Datos de escaneo inválidos.' };
  const { eventoId, token, tipo } = datos.data;

  const verificado = verificarToken(token);
  if (!verificado.ok) {
    const mensajes = {
      formato: 'El código no es un QR de BECATRACK.',
      firma: 'El código no es válido.',
      vencido: 'El código venció. Pide al becario que muestre el QR actualizado.',
      no_vigente:
        'Este código QR aún no está vigente. Verifica la hora del dispositivo o espera unos segundos.',
    } as const;
    return { estado: 'error', mensaje: mensajes[verificado.motivo] };
  }

  const [evento, becario] = await Promise.all([
    db.evento.findUnique({ where: { id: eventoId }, select: { id: true, estado: true } }),
    db.becario.findFirst({
      where: { id: verificado.becarioId, usuario: { activo: true } },
      select: {
        id: true,
        documento: true,
        usuario: { select: { nombre: true } },
        escaneos: { where: { eventoId }, select: { tipo: true } },
      },
    }),
  ]);
  if (!evento) return { estado: 'error', mensaje: 'El evento no existe.' };
  if (evento.estado !== 'ACTIVA') {
    return { estado: 'error', mensaje: 'El evento está cancelado.' };
  }
  if (!becario) return { estado: 'error', mensaje: 'Becario no encontrado o inactivo.' };

  const nombre = becario.usuario.nombre;
  if (tipo === 'FIN' && !becario.escaneos.some((e) => e.tipo === 'INICIO')) {
    return { estado: 'error', mensaje: `${nombre} no tiene registro de INICIO.` };
  }

  try {
    await db.escaneo.create({ data: { eventoId, becarioId: becario.id, tipo } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return { estado: 'duplicado', mensaje: `${nombre} ya tiene ${tipo} en este evento.` };
    }
    throw e;
  }

  ejecutarPostRespuesta(() =>
    emitirEventoPusher(`private-evento-${eventoId}`, 'escaneo-registrado', { tipo }),
  );

  return { estado: 'ok', nombre, documento: becario.documento };
}

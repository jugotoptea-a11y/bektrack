import { revalidatePath } from 'next/cache';
import { NextResponse } from 'next/server';
import { requireMobileUser } from '@/lib/mobile-auth';
import {
  EscaneoSchema,
  procesarEscaneoQr,
} from '@/modules/asistencia/procesar-escaneo';

/**
 * Registra el escaneo QR (INICIO / FIN) desde la cámara nativa de Expo.
 * Exclusivo para rol ADMIN, reutilizando la misma lógica de negocio de la web.
 * Acepta `eventoId` (preferido) o `reunionId` por compatibilidad.
 */
export async function POST(request: Request) {
  const authResult = await requireMobileUser(request);
  if (!authResult.ok) return authResult.response;

  if (authResult.user.rol !== 'ADMIN') {
    return NextResponse.json(
      { error: 'Solo el administrador puede escanear asistencia.' },
      { status: 403 },
    );
  }

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const parsed = EscaneoSchema.safeParse(cuerpo);
  if (!parsed.success) {
    return NextResponse.json(
      { estado: 'error', mensaje: 'Datos de escaneo inválidos.' },
      { status: 400 },
    );
  }

  const resultado = await procesarEscaneoQr(parsed.data);
  if (resultado.estado === 'ok') {
    revalidatePath(`/dashboard/eventos/${parsed.data.eventoId}`);
    return NextResponse.json(resultado, { status: 201 });
  }
  if (resultado.estado === 'duplicado') {
    return NextResponse.json(resultado, { status: 409 });
  }
  return NextResponse.json(resultado, { status: 400 });
}

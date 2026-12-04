import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireMobileUser } from '@/lib/mobile-auth';
import {
  firmarToken,
  RENOVACION_TOKEN_MS,
  VIGENCIA_TOKEN_MS,
} from '@/modules/asistencia/token';

/**
 * Permite que el becario obtenga su token QR efímero (60s) desde la app móvil Expo.
 */
export async function GET(request: Request) {
  const authResult = await requireMobileUser(request);
  if (!authResult.ok) return authResult.response;

  const { user } = authResult;
  if (user.rol !== 'BECARIO') {
    return NextResponse.json(
      { error: 'Solo los becarios pueden generar su código QR de asistencia.' },
      { status: 403 },
    );
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: user.id },
    select: { id: true, documento: true },
  });
  if (!becario) {
    return NextResponse.json(
      { error: 'Tu usuario no tiene ficha de becario.' },
      { status: 404 },
    );
  }

  const token = firmarToken(becario.id);
  return NextResponse.json({
    token,
    vigenciaMs: VIGENCIA_TOKEN_MS,
    renovacionMs: RENOVACION_TOKEN_MS,
    becarioId: becario.id,
    documento: becario.documento,
  });
}

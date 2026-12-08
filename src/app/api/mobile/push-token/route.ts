import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { requireMobileUser } from '@/lib/mobile-auth';

const PushTokenSchema = z.object({
  expoPushToken: z
    .string()
    .trim()
    .refine(
      (v) => v === '' || /^(Exponent|Expo)PushToken\[[^\]]+\]$/.test(v),
      'Token de Expo Push inválido.',
    ),
});

/**
 * Registra o limpia el token gratuito de Expo Push Service para el usuario autenticado.
 */
export async function POST(request: Request) {
  const authResult = await requireMobileUser(request);
  if (!authResult.ok) return authResult.response;

  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const parsed = PushTokenSchema.safeParse(cuerpo);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Token inválido.' },
      { status: 400 },
    );
  }

  const token = parsed.data.expoPushToken || null;
  await db.usuario.update({
    where: { id: authResult.user.id },
    data: { expoPushToken: token },
  });

  return NextResponse.json({ ok: true, expoPushToken: token });
}

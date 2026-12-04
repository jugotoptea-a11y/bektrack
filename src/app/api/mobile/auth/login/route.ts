import { NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { verificarAcceso } from '@/lib/acceso';
import { firmarTokenMovil, MOBILE_JWT_TTL_SEGUNDOS } from '@/lib/mobile-auth';

const LoginMovilSchema = z.object({
  email: z.string().trim().min(1),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  let cuerpo: unknown;
  try {
    cuerpo = await request.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo JSON inválido.' }, { status: 400 });
  }

  const parsed = LoginMovilSchema.safeParse(cuerpo);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'Debes enviar correo y contraseña.' },
      { status: 400 },
    );
  }

  const usuario = await verificarAcceso(db, parsed.data.email, parsed.data.password);
  if (!usuario) {
    return NextResponse.json(
      { error: 'Correo o contraseña incorrectos.' },
      { status: 401 },
    );
  }

  const payload = {
    id: usuario.id,
    rol: usuario.rol,
    email: usuario.email,
    name: usuario.name,
  };
  const token = firmarTokenMovil(payload);

  return NextResponse.json({
    token,
    expiresIn: MOBILE_JWT_TTL_SEGUNDOS,
    user: payload,
  });
}

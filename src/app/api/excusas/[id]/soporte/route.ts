import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import { obtenerObjetoR2 } from '@/lib/r2';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await auth();
  const usuario = session?.user;
  if (!usuario) {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  // Revalida el estado activo (evita la ventana del JWT de 8 h / caché de 60 s).
  const estado = await obtenerEstadoUsuario(usuario.id);
  if (!estado.activo) {
    return NextResponse.json({ error: 'Tu cuenta está inactiva.' }, { status: 403 });
  }

  const { id } = await params;
  const excusa = await db.excusa.findUnique({
    where: { id },
    select: {
      soporteNombre: true,
      soporteMime: true,
      soporteStorageKey: true,
      becario: { select: { usuarioId: true } },
    },
  });

  if (!excusa) {
    return NextResponse.json({ error: 'Excusa no encontrada' }, { status: 404 });
  }

  const autorizado =
    usuario.rol === 'ADMIN' ||
    (usuario.rol === 'BECARIO' && excusa.becario.usuarioId === usuario.id);

  if (!autorizado) {
    return NextResponse.json({ error: 'Acceso denegado' }, { status: 403 });
  }

  try {
    const { body } = await obtenerObjetoR2(excusa.soporteStorageKey);
    const nombreSeguro = excusa.soporteNombre
      .replace(/[^\w.\-\s]/g, '_')
      .replace(/["\r\n]/g, '');
    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': excusa.soporteMime,
        'Content-Disposition': `inline; filename="${nombreSeguro}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'No se pudo recuperar el soporte desde almacenamiento.' },
      { status: 502 },
    );
  }
}

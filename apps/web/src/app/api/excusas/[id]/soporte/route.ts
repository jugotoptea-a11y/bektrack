import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { obtenerObjetoR2, sanitizarNombreArchivo } from '@/lib/r2';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(['ADMIN', 'BECARIO']);
  if (!authRes.ok) return authRes.response;
  const { usuario } = authRes;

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
    return NextResponse.json(
      { error: 'Excusa no encontrada' },
      { status: 404, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  const autorizado =
    usuario.rol === 'ADMIN' ||
    (usuario.rol === 'BECARIO' && excusa.becario.usuarioId === usuario.id);

  if (!autorizado) {
    return NextResponse.json(
      { error: 'Acceso denegado' },
      { status: 403, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  try {
    const { body } = await obtenerObjetoR2(excusa.soporteStorageKey);
    const nombreSeguro = sanitizarNombreArchivo(excusa.soporteNombre) || 'soporte';
    return new NextResponse(body, {
      status: 200,
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'Content-Type': excusa.soporteMime,
        'Content-Disposition': `attachment; filename="${nombreSeguro}"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'No se pudo recuperar el soporte desde almacenamiento.' },
      { status: 502, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }
}

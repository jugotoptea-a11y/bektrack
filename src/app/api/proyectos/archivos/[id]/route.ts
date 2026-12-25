import { NextResponse } from 'next/server';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import { obtenerObjetoR2 } from '@/lib/r2';
import { requireProjectRole } from '@/modules/proyectos/auth';

function nombreArchivoSeguro(nombre: string): string {
  return nombre
    .replace(/[^\w.\-\s]/g, '_')
    .replace(/["\r\n]/g, '')
    .slice(0, 200);
}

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
  const archivo = await db.proyectoArchivo.findUnique({
    where: { id },
    select: {
      proyectoId: true,
      nombre: true,
      mime: true,
      storageKey: true,
      urlExterna: true,
    },
  });
  if (!archivo) {
    return NextResponse.json({ error: 'Archivo no encontrado' }, { status: 404 });
  }
  if (!archivo.storageKey) {
    // Registros que solo tienen `urlExterna` no se descargan desde R2.
    return NextResponse.json({ error: 'Este registro es un enlace externo' }, { status: 400 });
  }

  const authz = await requireProjectRole(usuario.id, archivo.proyectoId, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!authz.ok) {
    return NextResponse.json(
      { error: authz.motivo === 'not_found' ? 'Proyecto no encontrado' : 'Acceso denegado' },
      { status: authz.motivo === 'not_found' ? 404 : 403 },
    );
  }

  try {
    const { body } = await obtenerObjetoR2(archivo.storageKey);
    return new NextResponse(body, {
      status: 200,
      headers: {
        'Content-Type': archivo.mime || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${nombreArchivoSeguro(archivo.nombre)}"`,
        'X-Content-Type-Options': 'nosniff',
        'Cache-Control': 'private, no-store',
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'No se pudo recuperar el archivo desde almacenamiento.' },
      { status: 502 },
    );
  }
}

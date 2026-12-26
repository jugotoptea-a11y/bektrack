import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { obtenerObjetoR2, sanitizarNombreArchivo } from '@/lib/r2';
import { requireProjectRole } from '@/modules/proyectos/auth';

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const authRes = await requireApiUser(['ADMIN', 'BECARIO']);
  if (!authRes.ok) return authRes.response;
  const { usuario } = authRes;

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
    return NextResponse.json(
      { error: 'Archivo no encontrado' },
      { status: 404, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }
  if (!archivo.storageKey) {
    // Registros que solo tienen `urlExterna` no se descargan desde R2.
    return NextResponse.json(
      { error: 'Este registro es un enlace externo' },
      { status: 400, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  const authz = await requireProjectRole(usuario.id, archivo.proyectoId, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!authz.ok) {
    return NextResponse.json(
      { error: authz.motivo === 'not_found' ? 'Proyecto no encontrado' : 'Acceso denegado' },
      { status: authz.motivo === 'not_found' ? 404 : 403, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  try {
    const { body } = await obtenerObjetoR2(archivo.storageKey);
    const nombreSeguro = sanitizarNombreArchivo(archivo.nombre) || 'archivo';
    return new NextResponse(body, {
      status: 200,
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'Content-Type': archivo.mime || 'application/octet-stream',
        'Content-Disposition': `attachment; filename="${nombreSeguro}"`,
      },
    });
  } catch {
    return NextResponse.json(
      { error: 'No se pudo recuperar el archivo desde almacenamiento.' },
      { status: 502, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }
}

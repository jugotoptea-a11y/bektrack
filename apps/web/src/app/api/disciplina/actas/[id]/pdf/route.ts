import { NextResponse } from 'next/server';
import { requireApiUser, CABECERAS_DESCARGA_PRIVADA } from '@/lib/api-guards';
import { db } from '@/lib/db';
import { obtenerObjetoR2 } from '@/lib/r2';
import { asegurarExtensionPdf } from '@/modules/disciplina/reglas';

export const runtime = 'nodejs';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await requireApiUser(['ADMIN', 'BECARIO']);
  if (!auth.ok) return auth.response;

  const { id } = await params;
  const acta = await db.actaCompromiso.findUnique({
    where: { id },
    include: {
      periodo: { select: { visibleBecario: true } },
      becario: { include: { usuario: { select: { id: true, nombre: true } } } },
    },
  });

  if (!acta) {
    return NextResponse.json(
      { error: 'Acta no encontrada.' },
      { status: 404, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  if (
    auth.usuario.rol === 'BECARIO' &&
    (acta.becario.usuario.id !== auth.usuario.id ||
      !acta.periodo.visibleBecario ||
      !acta.visibleBecario ||
      acta.revocadaEn !== null ||
      acta.estado === 'ANULADA' ||
      !acta.archivoStorageKey)
  ) {
    return NextResponse.json(
      { error: 'No autorizado.' },
      { status: 403, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  if (!acta.archivoStorageKey) {
    return NextResponse.json(
      { error: 'El acta aún no tiene un archivo PDF cargado.' },
      { status: 409, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  try {
    const { body } = await obtenerObjetoR2(acta.archivoStorageKey);
    const modo = new URL(request.url).searchParams.get('modo');
    const disposicion = modo === 'ver' ? 'inline' : 'attachment';
    const nombre = asegurarExtensionPdf(
      acta.archivoNombre,
      `acta-${acta.becario.usuario.nombre}-${acta.numeroCiclo}`,
    );

    return new Response(body, {
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'Content-Type': 'application/pdf',
        'Content-Security-Policy': "frame-ancestors 'none'",
        'Content-Disposition': `${disposicion}; filename="${nombre}"`,
      },
    });
  } catch (error) {
    console.error('[actas/pdf] Error al obtener PDF desde R2:', error);
    return NextResponse.json(
      { error: 'No se pudo obtener el PDF del acta desde almacenamiento.' },
      { status: 502, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }
}

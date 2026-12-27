import { NextResponse } from 'next/server';
import { requireApiUser, CABECERAS_DESCARGA_PRIVADA } from '@/lib/api-guards';
import { db } from '@/lib/db';
import { sanitizarNombreArchivo } from '@/lib/r2';
import { generarActaPdf } from '@/modules/disciplina/acta-pdf';

export const runtime = 'nodejs';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await requireApiUser(['ADMIN', 'BECARIO']);
  if (!auth.ok) return auth.response;
  const { id } = await params;
  const acta = await db.actaCompromiso.findUnique({
    where: { id },
    include: { becario: { include: { usuario: { select: { id: true, nombre: true } } } } },
  });
  if (!acta) return NextResponse.json({ error: 'Acta no encontrada.' }, { status: 404, headers: CABECERAS_DESCARGA_PRIVADA });
  if (auth.usuario.rol === 'BECARIO' &&
    (acta.becario.usuario.id !== auth.usuario.id || !acta.fechaGeneracion || acta.revocadaEn)) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 403, headers: CABECERAS_DESCARGA_PRIVADA });
  }
  if (!acta.textoResueltoSnapshot) {
    return NextResponse.json({ error: 'El acta aún no tiene una emisión.' }, { status: 409, headers: CABECERAS_DESCARGA_PRIVADA });
  }
  const nombreActa = acta.nombreSnapshot ?? acta.becario.usuario.nombre;
  const pdf = await generarActaPdf(acta.textoResueltoSnapshot, nombreActa);
  const nombre = sanitizarNombreArchivo(`acta-${nombreActa}-${acta.numeroCiclo}.pdf`);
  return new Response(new Uint8Array(pdf), {
    headers: { ...CABECERAS_DESCARGA_PRIVADA, 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${nombre}"` },
  });
}

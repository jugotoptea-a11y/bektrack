import { NextResponse } from 'next/server';
import { requireApiUser, CABECERAS_DESCARGA_PRIVADA } from '@/lib/api-guards';
import { db } from '@/lib/db';
import { parseFechaBogota } from '@/lib/fechas';
import { obtenerDatosActa, SolicitudActaSchema } from '@/modules/disciplina/plantillas';
import { generarActaPdf } from '@/modules/disciplina/acta-pdf';

export const runtime = 'nodejs';

function origenPermitido(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') === 'same-origin';
  try {
    const url = new URL(origin);
    if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol)) return false;
    const host = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim() ||
      request.headers.get('host');
    const protocolo = request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
      new URL(request.url).protocol.replace(':', '');
    const configurados = [process.env.AUTH_URL, process.env.NEXTAUTH_URL]
      .filter((v): v is string => !!v)
      .map(v => { try { return new URL(v).origin; } catch { return ''; } });
    return (!!host && url.host === host && url.protocol === protocolo + ':') || configurados.includes(url.origin);
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  const auth = await requireApiUser(['ADMIN']);
  if (!auth.ok) return auth.response;
  if (!origenPermitido(request)) {
    return NextResponse.json({ error: 'Origen no autorizado.' }, { status: 403, headers: CABECERAS_DESCARGA_PRIVADA });
  }
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 20000) throw new Error('Solicitud demasiado extensa.');
    const cuerpo = await request.text();
    if (cuerpo.length > 20000) throw new Error('Solicitud demasiado extensa.');
    const parsed = SolicitudActaSchema.safeParse(JSON.parse(cuerpo));
    if (!parsed.success) throw new Error('Datos de vista previa inválidos.');
    const fecha = parseFechaBogota(parsed.data.fechaGeneracion);
    if (Number.isNaN(fecha.getTime())) throw new Error('Fecha inválida.');
    const { texto, nombre } = await obtenerDatosActa(db, parsed.data, fecha);
    const pdf = await generarActaPdf(texto, nombre);
    return new Response(new Uint8Array(pdf), {
      headers: { ...CABECERAS_DESCARGA_PRIVADA, 'Content-Type': 'application/pdf', 'Content-Disposition': 'inline' },
    });
  } catch {
    return NextResponse.json({ error: 'No se pudo generar la vista previa. Revisa los datos y el tamaño del texto.' }, {
      status: 400, headers: CABECERAS_DESCARGA_PRIVADA,
    });
  }
}

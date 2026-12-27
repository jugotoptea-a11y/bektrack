import { NextResponse } from 'next/server';
import { requireApiUser, CABECERAS_DESCARGA_PRIVADA } from '@/lib/api-guards';
import { db } from '@/lib/db';
import { parseFechaBogota } from '@/lib/fechas';
import {
  ActaPdfValidacionError,
  obtenerDatosActa,
  SolicitudActaSchema,
} from '@/modules/disciplina/plantillas';
import { generarActaPdf } from '@/modules/disciplina/acta-pdf';

export const runtime = 'nodejs';

const MAX_BYTES_PREVIEW = 20_000;

class PayloadTooLargeError extends Error {
  constructor() {
    super('Solicitud demasiado extensa.');
    this.name = 'PayloadTooLargeError';
  }
}

function origenPermitido(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return request.headers.get('sec-fetch-site') === 'same-origin';
  try {
    const url = new URL(origin);
    if (url.origin !== origin || !['http:', 'https:'].includes(url.protocol)) return false;

    const configurados = [process.env.AUTH_URL, process.env.NEXTAUTH_URL]
      .filter((v): v is string => !!v)
      .map((v) => {
        try {
          return new URL(v).origin;
        } catch {
          return '';
        }
      })
      .filter(Boolean);
    if (configurados.includes(url.origin)) return true;

    if (process.env.AUTH_TRUST_HOST === 'true') {
      const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim();
      const forwardedProto =
        request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ||
        new URL(request.url).protocol.replace(':', '');
      if (forwardedHost && url.host === forwardedHost && url.protocol === `${forwardedProto}:`) {
        return true;
      }
    }

    if (process.env.NODE_ENV !== 'production') {
      const host = request.headers.get('host')?.trim();
      const protocolo = new URL(request.url).protocol;
      if (host && url.host === host && url.protocol === protocolo) {
        return true;
      }
    }

    return false;
  } catch {
    return false;
  }
}

async function leerCuerpoLimitado(request: Request, maxBytes: number): Promise<string> {
  const contentLengthHeader = request.headers.get('content-length');
  if (contentLengthHeader !== null) {
    const trimmed = contentLengthHeader.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new ActaPdfValidacionError('Encabezado Content-Length inválido.');
    }
    if (Number(trimmed) > maxBytes) {
      throw new PayloadTooLargeError();
    }
  }

  if (!request.body) return '';
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    if (!value) continue;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new PayloadTooLargeError();
    }
    chunks.push(value);
  }

  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
}

export async function POST(request: Request) {
  const auth = await requireApiUser(['ADMIN']);
  if (!auth.ok) return auth.response;
  if (!origenPermitido(request)) {
    return NextResponse.json(
      { error: 'Origen no autorizado.' },
      { status: 403, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }

  try {
    const cuerpo = await leerCuerpoLimitado(request, MAX_BYTES_PREVIEW);
    const json = JSON.parse(cuerpo);
    const parsed = SolicitudActaSchema.safeParse(json);
    if (!parsed.success) {
      throw new ActaPdfValidacionError('Datos de vista previa inválidos.');
    }
    const fecha = parseFechaBogota(parsed.data.fechaGeneracion);
    if (Number.isNaN(fecha.getTime())) {
      throw new ActaPdfValidacionError('Fecha inválida.');
    }
    const { texto, nombre } = await obtenerDatosActa(db, parsed.data, fecha);
    const pdf = await generarActaPdf(texto, nombre, { vistaPrevia: true });
    return new Response(new Uint8Array(pdf), {
      headers: {
        ...CABECERAS_DESCARGA_PRIVADA,
        'Content-Type': 'application/pdf',
        'Content-Disposition': 'inline',
      },
    });
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return NextResponse.json(
        { error: error.message },
        { status: 413, headers: CABECERAS_DESCARGA_PRIVADA },
      );
    }
    if (error instanceof SyntaxError || error instanceof TypeError || error instanceof ActaPdfValidacionError) {
      return NextResponse.json(
        {
          error:
            error instanceof ActaPdfValidacionError
              ? error.message
              : 'Datos de vista previa inválidos.',
        },
        { status: 400, headers: CABECERAS_DESCARGA_PRIVADA },
      );
    }
    console.error('[actas/preview] Error interno al generar vista previa:', error);
    return NextResponse.json(
      { error: 'Error interno al generar la vista previa.' },
      { status: 500, headers: CABECERAS_DESCARGA_PRIVADA },
    );
  }
}

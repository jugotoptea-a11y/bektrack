import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, degrees, rgb, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { obtenerObjetoR2 } from '@/lib/r2';
import { FIRMANTE_ACTA } from './acta-config';
import {
  ActaPdfValidacionError,
  errorTextoResuelto,
  normalizarSaltosLinea,
  sanitizarValorActa,
} from './plantillas';

export { ActaPdfValidacionError };

const ancho = 612;
const alto = 792;
const margen = 48;

interface RecursosActa {
  regular: Buffer;
  bold: Buffer;
  banner: Buffer;
  pie: Buffer;
}

let recursosCache: Promise<RecursosActa> | null = null;
let firmaCache: Promise<Buffer> | null = null;

async function recurso(...partes: string[]) {
  return readFile(path.join(process.cwd(), 'src', 'assets', ...partes));
}

function obtenerRecursosBase(): Promise<RecursosActa> {
  if (!recursosCache) {
    recursosCache = Promise.all([
      recurso('fonts', 'RedHatDisplay-Regular.ttf'),
      recurso('fonts', 'RedHatDisplay-Bold.ttf'),
      recurso('acta', 'banner-cuc.png'),
      recurso('acta', 'pie-cuc.png'),
    ])
      .then(([regular, bold, banner, pie]) => ({ regular, bold, banner, pie }))
      .catch((error) => {
        recursosCache = null;
        throw error;
      });
  }
  return recursosCache;
}

function obtenerFirmaBuffer(): Promise<Buffer> {
  if (!firmaCache) {
    const keyR2 = process.env.ACTA_FIRMA_R2_KEY?.trim();
    const promesa = keyR2
      ? obtenerObjetoR2(keyR2).then(({ body }) => Buffer.from(body))
      : process.env.NODE_ENV !== 'production'
        ? recurso('acta', 'firma-directora.png')
        : Promise.reject(
            new Error('ACTA_FIRMA_R2_KEY no está configurada en producción.'),
          );
    firmaCache = promesa.catch((error) => {
      firmaCache = null;
      throw error;
    });
  }
  return firmaCache;
}

function partirTokenPorCaracteres(
  token: string,
  fuente: PDFFont,
  tam: number,
  anchoMax: number,
): string[] {
  const partes: string[] = [];
  let actual = '';
  for (const ch of token) {
    const candidata = actual + ch;
    if (actual && fuente.widthOfTextAtSize(candidata, tam) > anchoMax) {
      partes.push(actual);
      actual = ch;
    } else {
      actual = candidata;
    }
  }
  if (actual) partes.push(actual);
  return partes;
}

function envolver(
  texto: string,
  fuente: PDFFont,
  tam: number,
  anchoMax: number,
  opciones: { permitirCorte: true },
): string[];
function envolver(
  texto: string,
  fuente: PDFFont,
  tam: number,
  anchoMax: number,
  opciones?: { permitirCorte?: false },
): string[] | null;
function envolver(
  texto: string,
  fuente: PDFFont,
  tam: number,
  anchoMax: number,
  opciones?: { permitirCorte?: boolean },
): string[] | null {
  const permitirCorte = opciones?.permitirCorte ?? false;
  const lineas: string[] = [];
  for (const parrafo of texto.replace(/\t/g, ' ').split('\n')) {
    let linea = '';
    for (const palabra of parrafo.trim().split(/\s+/).filter(Boolean)) {
      if (fuente.widthOfTextAtSize(palabra, tam) > anchoMax) {
        if (!permitirCorte) return null;
        if (linea) {
          lineas.push(linea);
          linea = '';
        }
        const trozos = partirTokenPorCaracteres(palabra, fuente, tam, anchoMax);
        for (let i = 0; i < trozos.length - 1; i++) lineas.push(trozos[i]);
        linea = trozos[trozos.length - 1] ?? '';
        continue;
      }
      const candidata = linea ? `${linea} ${palabra}` : palabra;
      if (linea && fuente.widthOfTextAtSize(candidata, tam) > anchoMax) {
        lineas.push(linea);
        linea = palabra;
      } else {
        linea = candidata;
      }
    }
    lineas.push(linea);
  }
  return lineas;
}

function esErrorDeGlifo(error: unknown): boolean {
  const msg = error instanceof Error ? error.message.toLowerCase() : '';
  return (
    msg.includes('glyph') ||
    msg.includes('cannot encode') ||
    msg.includes('unsupported') ||
    msg.includes('unicode') ||
    msg.includes('code point') ||
    msg.includes('winansi')
  );
}

export async function generarActaPdf(
  texto: string,
  nombre: string,
  opciones?: { vistaPrevia?: boolean },
): Promise<Uint8Array> {
  const textoNorm = normalizarSaltosLinea(texto);
  const errorTexto = errorTextoResuelto(textoNorm);
  if (errorTexto) throw new ActaPdfValidacionError(errorTexto);
  const nombreLimpio = sanitizarValorActa(nombre);
  const vistaPrevia = opciones?.vistaPrevia === true;

  const { regular, bold, banner, pie } = await obtenerRecursosBase();
  const firma = vistaPrevia ? null : await obtenerFirmaBuffer();

  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const fuente = await pdf.embedFont(regular, { subset: true });
  const negrita = await pdf.embedFont(bold, { subset: true });
  const [cabecera, inferior] = await Promise.all([
    pdf.embedPng(banner),
    pdf.embedPng(pie),
  ]);
  const firmaImagen = firma ? await pdf.embedPng(firma) : null;

  const page = pdf.addPage([ancho, alto]);
  const dibujarImagen = (
    imagen: typeof cabecera,
    x: number,
    y: number,
    w: number,
    h: number,
  ) => {
    const escala = Math.min(w / imagen.width, h / imagen.height);
    page.drawImage(imagen, { x, y, width: imagen.width * escala, height: imagen.height * escala });
  };
  dibujarImagen(cabecera, 0, 732, ancho, 60);
  dibujarImagen(inferior, 0, 0, ancho, 48);

  try {
    let tam = 11;
    let lineas: string[] | null = null;
    for (; tam >= 9; tam -= 0.5) {
      const resultado =
        tam === 9
          ? envolver(textoNorm, fuente, tam, ancho - margen * 2, { permitirCorte: true })
          : envolver(textoNorm, fuente, tam, ancho - margen * 2);
      if (resultado && resultado.length * tam * 1.25 <= 530) {
        lineas = resultado;
        break;
      }
    }
    if (!lineas) {
      throw new ActaPdfValidacionError('El contenido del acta debe caber en una página.');
    }

    let y = 710;
    for (const linea of lineas) {
      if (linea) {
        page.drawText(linea, { x: margen, y, size: tam, font: fuente, color: rgb(0.12, 0.12, 0.12) });
      }
      y -= tam * 1.25;
    }

    if (vistaPrevia) {
      page.drawText('VISTA PREVIA — SIN VALIDEZ', {
        x: 115,
        y: 265,
        size: 32,
        font: negrita,
        color: rgb(0.64, 0.09, 0.1),
        opacity: 0.16,
        rotate: degrees(35),
      });
    } else if (firmaImagen) {
      dibujarImagen(firmaImagen, margen, 111, 160, 42);
    }

    page.drawText(FIRMANTE_ACTA.nombre, { x: margen, y: 99, size: 10, font: negrita });
    page.drawText(FIRMANTE_ACTA.cargo, { x: margen, y: 86, size: 9, font: fuente });

    let tamNombre = 9;
    let nombreCorto = envolver(nombreLimpio, negrita, tamNombre, 220, { permitirCorte: true });
    if (nombreCorto.length > 2) {
      tamNombre = 7.5;
      nombreCorto = envolver(nombreLimpio, negrita, tamNombre, 220, { permitirCorte: true });
    }
    page.drawLine({ start: { x: 340, y: 112 }, end: { x: 560, y: 112 }, thickness: 0.6 });
    const saltoLineaNombre = tamNombre + 2;
    nombreCorto.forEach((linea, i) => {
      page.drawText(linea, { x: 340, y: 99 - i * saltoLineaNombre, size: tamNombre, font: negrita });
    });
    const yPieFirma = Math.min(73, 99 - nombreCorto.length * saltoLineaNombre - 2);
    page.drawText('Becario(a) del Programa de Becas', { x: 340, y: yPieFirma, size: 8, font: fuente });
  } catch (error) {
    if (error instanceof ActaPdfValidacionError) throw error;
    if (esErrorDeGlifo(error)) {
      throw new ActaPdfValidacionError('El texto contiene símbolos no soportados por la fuente del acta.');
    }
    throw error;
  }

  return pdf.save();
}

export async function verificarCabeEnUnaPagina(texto: string, nombre: string): Promise<void> {
  await generarActaPdf(texto, nombre, { vistaPrevia: true });
}

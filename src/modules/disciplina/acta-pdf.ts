import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { PDFDocument, rgb, type PDFFont } from 'pdf-lib';
import fontkit from '@pdf-lib/fontkit';
import { FIRMANTE_ACTA } from './acta-config';
import { validarTextoResuelto } from './plantillas';

const ancho = 612;
const alto = 792;
const margen = 48;

async function recurso(...partes: string[]) {
  return readFile(path.join(process.cwd(), 'src', 'assets', ...partes));
}

function envolver(texto: string, fuente: PDFFont, tam: number, anchoMax: number): string[] {
  const lineas: string[] = [];
  for (const parrafo of texto.replace(/\t/g, ' ').split('\n')) {
    let linea = '';
    for (const palabra of parrafo.trim().split(/\s+/).filter(Boolean)) {
      if (fuente.widthOfTextAtSize(palabra, tam) > anchoMax) {
        throw new Error('Una palabra supera el ancho disponible.');
      }
      const candidata = linea ? `${linea} ${palabra}` : palabra;
      if (linea && fuente.widthOfTextAtSize(candidata, tam) > anchoMax) {
        lineas.push(linea);
        linea = palabra;
      } else linea = candidata;
    }
    lineas.push(linea);
  }
  return lineas;
}

export async function generarActaPdf(texto: string, nombre: string): Promise<Uint8Array> {
  if (!validarTextoResuelto(texto)) throw new Error('El texto del acta es inválido.');
  const pdf = await PDFDocument.create();
  pdf.registerFontkit(fontkit);
  const [regular, bold, banner, pie, firma] = await Promise.all([
    recurso('fonts', 'RedHatDisplay-Regular.ttf'),
    recurso('fonts', 'RedHatDisplay-Bold.ttf'),
    recurso('acta', 'banner-cuc.png'),
    recurso('acta', 'pie-cuc.png'),
    recurso('acta', 'firma-directora.png'),
  ]);
  const fuente = await pdf.embedFont(regular, { subset: true });
  const negrita = await pdf.embedFont(bold, { subset: true });
  const [cabecera, inferior, firmaImagen] = await Promise.all([
    pdf.embedPng(banner), pdf.embedPng(pie), pdf.embedPng(firma),
  ]);
  const page = pdf.addPage([ancho, alto]);
  const dibujarImagen = (
    imagen: typeof cabecera, x: number, y: number, w: number, h: number,
  ) => {
    const escala = Math.min(w / imagen.width, h / imagen.height);
    page.drawImage(imagen, { x, y, width: imagen.width * escala, height: imagen.height * escala });
  };
  dibujarImagen(cabecera, 0, 732, ancho, 60);
  dibujarImagen(inferior, 0, 0, ancho, 48);
  let tam = 11;
  let lineas: string[] = [];
  for (; tam >= 9; tam -= 0.5) {
    lineas = envolver(texto, fuente, tam, ancho - margen * 2);
    if (lineas.length * tam * 1.25 <= 530) break;
  }
  if (tam < 9) throw new Error('El contenido del acta debe caber en una página.');
  let y = 710;
  for (const linea of lineas) {
    if (linea) page.drawText(linea, { x: margen, y, size: tam, font: fuente, color: rgb(0.12, 0.12, 0.12) });
    y -= tam * 1.25;
  }
  dibujarImagen(firmaImagen, margen, 111, 160, 42);
  page.drawText(FIRMANTE_ACTA.nombre, { x: margen, y: 99, size: 10, font: negrita });
  page.drawText(FIRMANTE_ACTA.cargo, { x: margen, y: 86, size: 9, font: fuente });
  const nombreCorto = envolver(nombre, negrita, 9, 230);
  page.drawLine({ start: { x: 340, y: 112 }, end: { x: 560, y: 112 }, thickness: 0.6 });
  nombreCorto.slice(0, 2).forEach((linea, i) => {
    page.drawText(linea, { x: 340, y: 99 - i * 11, size: 9, font: negrita });
  });
  page.drawText('Becario(a) del Programa de Becas', { x: 340, y: 73, size: 8, font: fuente });
  return pdf.save();
}

export async function verificarCabeEnUnaPagina(texto: string, nombre: string): Promise<void> {
  await generarActaPdf(texto, nombre);
}

/** Evita interpretar texto no confiable como una fórmula al abrir una hoja. */
export function textoExcelSeguro(valor: string): string {
  return /^[\s]*[=+\-@]/.test(valor) || /^[\t\r\n]/.test(valor) ? `'${valor}` : valor;
}

export const CABECERAS_DESCARGA_PRIVADA = {
  'X-Content-Type-Options': 'nosniff',
  'Cache-Control': 'private, no-store',
};

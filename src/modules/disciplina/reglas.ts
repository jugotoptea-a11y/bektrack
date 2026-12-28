import crypto from 'node:crypto';
import type { Prisma } from '@prisma/client';
import { sanitizarNombreArchivo } from '@/lib/r2';

/**
 * Cláusula canónica que identifica actas activas que consumen y bloquean sus llamados vinculados:
 * toda acta no anulada ni revocada que esté FIRMADA (v12/v13) o emitida con PDF cargado en R2.
 */
export const WHERE_ACTA_EMITIDA_ACTIVA = {
  estado: { not: 'ANULADA' },
  revocadaEn: null,
  OR: [
    { estado: 'FIRMADA' },
    { emitidaEn: { not: null }, archivoStorageKey: { not: null } },
  ],
} satisfies Prisma.ActaCompromisoWhereInput;

/**
 * Token opaco anti-TOCTOU para firma del becario sin exponer `archivoStorageKey`.
 * Cambia si Directiva reemplaza el PDF o actualiza el registro del acta.
 */
export function calcularVersionActa(acta: {
  archivoStorageKey: string | null;
  actualizadoEn: Date;
}): string {
  return crypto
    .createHash('sha256')
    .update(`${acta.archivoStorageKey ?? ''}:${acta.actualizadoEn.toISOString()}`)
    .digest('hex')
    .slice(0, 24);
}

/**
 * Sanitiza el nombre de un archivo PDF, evita extensiones `.pdf` duplicadas
 * y garantiza una única extensión `.pdf` dentro de `maxLen`.
 */
export function asegurarExtensionPdf(
  nombre: string | null | undefined,
  fallbackBase: string,
  maxLen = 120,
): string {
  const quitarPdf = (valor: string) =>
    valor.replace(/(?:\.pdf)+$/gi, '').replace(/[.]+$/g, '').trim();

  const maxBase = Math.max(1, maxLen - 4);
  const candidato = quitarPdf(sanitizarNombreArchivo(nombre ?? '', maxLen));
  const baseFallback =
    quitarPdf(sanitizarNombreArchivo(fallbackBase, maxLen)) || 'acta';
  const baseFinal = (candidato || baseFallback).slice(0, maxBase).trim() || 'acta';
  return `${baseFinal}.pdf`;
}

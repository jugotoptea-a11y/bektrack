import * as FileSystem from 'expo-file-system/legacy';
import { SaveFormat, manipulateAsync } from 'expo-image-manipulator';

export const MAX_UPLOAD_BYTES = 3 * 1024 * 1024;
const MAX_IMAGE_WIDTH = 1600;

export interface PreparedLocalFile {
  uri: string;
  name: string;
  mime: string;
  size: number;
}

function isImageMime(mime: string, name: string): boolean {
  const lower = mime.toLowerCase();
  if (lower.startsWith('image/')) return true;
  return /\.(jpe?g|png|webp|heic|heif)$/i.test(name);
}

function ensureJpegFilename(name: string): string {
  const base = name.replace(/\.[^.]+$/, '').trim() || 'soporte';
  return `${base}.jpg`;
}

async function readFileSize(uri: string, fallbackSize?: number | null): Promise<number> {
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (info.exists && typeof info.size === 'number' && info.size > 0) {
      return info.size;
    }
  } catch {
    // Usar fallback si el proveedor URI no expone tamaño directo.
  }
  return fallbackSize ?? 0;
}

/**
 * Normaliza y comprime imágenes (incluyendo HEIC/HEIF de iOS) a JPEG <= 1600 px
 * respetando el tope institucional de 3 MB de Cloudflare R2 (SDD §10.3).
 * Archivos no-imagen (PDF, OOXML) se validan sin transformación.
 */
export async function prepareFileForUpload(input: {
  uri: string;
  name: string;
  mime?: string | null;
  size?: number | null;
}): Promise<PreparedLocalFile> {
  const rawMime = input.mime?.trim() || 'application/octet-stream';
  const rawName = input.name.trim() || 'archivo';

  if (!isImageMime(rawMime, rawName)) {
    const size = await readFileSize(input.uri, input.size);
    if (size <= 0) {
      throw new Error('No se pudo determinar el tamaño del archivo seleccionado.');
    }
    if (size > MAX_UPLOAD_BYTES) {
      throw new Error('El archivo supera el límite máximo permitido de 3 MB.');
    }
    return {
      uri: input.uri,
      name: rawName,
      mime: rawMime,
      size,
    };
  }

  const qualities = [0.82, 0.68, 0.52];
  let best: PreparedLocalFile | null = null;

  for (const compress of qualities) {
    const result = await manipulateAsync(
      input.uri,
      [{ resize: { width: MAX_IMAGE_WIDTH } }],
      {
        compress,
        format: SaveFormat.JPEG,
      },
    );
    const size = await readFileSize(result.uri, null);
    best = {
      uri: result.uri,
      name: ensureJpegFilename(rawName),
      mime: 'image/jpeg',
      size,
    };
    if (size > 0 && size <= MAX_UPLOAD_BYTES) {
      return best;
    }
  }

  if (!best || best.size <= 0 || best.size > MAX_UPLOAD_BYTES) {
    throw new Error(
      'La imagen sigue superando 3 MB tras la compresión. Intenta con una captura más ligera.',
    );
  }

  return best;
}

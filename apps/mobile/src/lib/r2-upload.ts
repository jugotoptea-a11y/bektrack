import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import type { TipoArchivoPrivado, UploadIntentResponse } from '@becatrack/contracts';
import { apiV1 } from './api-client';
import { captureMobileError } from './crash-reporting';
import { type PreparedLocalFile, prepareFileForUpload } from './media-compress';

const DEFAULT_R2_UPLOAD_TIMEOUT_MS = 60_000;

export async function pickAndPrepareDocument(options: {
  types: string[];
}): Promise<PreparedLocalFile | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: options.types,
    copyToCacheDirectory: true,
    multiple: false,
  });

  if (result.canceled || !result.assets?.[0]) {
    return null;
  }

  const asset = result.assets[0];
  return prepareFileForUpload({
    uri: asset.uri,
    name: asset.name,
    mime: asset.mimeType,
    size: asset.size,
  });
}

/**
 * Sube un archivo binario directamente a Cloudflare R2 usando la URL prefirmada
 * entregada por `/upload-intent` (0 egress / 0 proxy en Vercel) con timeout cancelable.
 */
export async function uploadToPresignedR2(
  intent: UploadIntentResponse,
  file: PreparedLocalFile,
  timeoutMs = DEFAULT_R2_UPLOAD_TIMEOUT_MS,
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': file.mime,
    ...intent.headers,
  };

  const task = FileSystem.createUploadTask(intent.uploadUrl, file.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers,
  });

  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    void task.cancelAsync();
  }, timeoutMs);

  try {
    const response = await task.uploadAsync();
    if (timedOut) {
      throw new Error(
        'La carga del archivo tardó demasiado. Verifica tu conexión e intenta nuevamente.',
      );
    }
    if (!response) {
      throw new Error('La carga del archivo fue cancelada antes de completarse.');
    }
    if (response.status < 200 || response.status >= 300) {
      throw new Error(
        `No se pudo cargar el archivo en almacenamiento privado (HTTP ${response.status}).`,
      );
    }
  } catch (err) {
    captureMobileError(err, {
      area: 'r2-upload',
      extra: { mime: file.mime, size: file.size, timedOut },
    });
    if (timedOut) {
      throw new Error(
        'La carga del archivo tardó demasiado. Verifica tu conexión e intenta nuevamente.',
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Solicita URL prefirmada efímera (60 s) y abre el archivo privado de forma segura.
 */
export async function openPrivateR2File(
  tipo: TipoArchivoPrivado,
  id: string,
  modo: 'ver' | 'descargar' = 'ver',
): Promise<void> {
  const res = await apiV1.archivoUrlDescarga(tipo, id, { modo });
  await WebBrowser.openBrowserAsync(res.data.url);
}

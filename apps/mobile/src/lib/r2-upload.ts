import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as WebBrowser from 'expo-web-browser';
import type { TipoArchivoPrivado, UploadIntentResponse } from '@becatrack/contracts';
import { apiV1 } from './api-client';
import { type PreparedLocalFile, prepareFileForUpload } from './media-compress';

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
 * entregada por `/upload-intent` (0 egress / 0 proxy en Vercel).
 */
export async function uploadToPresignedR2(
  intent: UploadIntentResponse,
  file: PreparedLocalFile,
): Promise<void> {
  const headers: Record<string, string> = {
    'Content-Type': file.mime,
    ...intent.headers,
  };

  const response = await FileSystem.uploadAsync(intent.uploadUrl, file.uri, {
    httpMethod: 'PUT',
    uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
    headers,
  });

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `No se pudo cargar el archivo en almacenamiento privado (HTTP ${response.status}).`,
    );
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

import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { getApiBaseUrl, getAppVersion, refreshAccessToken } from './api-client';
import { getCachedSession } from './auth-store';

const XLSX_MIME =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function sanitizeLocalFilename(name: string): string {
  const clean = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9._-]/g, '_');
  return clean.endsWith('.xlsx') ? clean : `${clean || 'reporte'}.xlsx`;
}

/**
 * Descarga un binario `.xlsx` autenticado desde `/api/v1/exportar/*`
 * al caché local y abre el Share Sheet nativo (`expo-sharing`).
 */
export async function downloadAndShareExcel(params: {
  path: string;
  filename: string;
  dialogTitle?: string;
}): Promise<void> {
  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    throw new Error('No hay almacenamiento temporal disponible en este dispositivo.');
  }

  const fullUrl = `${getApiBaseUrl()}${params.path.startsWith('/') ? params.path : `/${params.path}`}`;
  const targetUri = `${cacheDir}${Date.now()}-${sanitizeLocalFilename(params.filename)}`;

  async function runDownload(accessToken: string | null) {
    return FileSystem.downloadAsync(fullUrl, targetUri, {
      headers: {
        'X-App-Version': getAppVersion(),
        ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
      },
    });
  }

  let result = await runDownload(getCachedSession()?.accessToken ?? null);
  if (result.status === 401) {
    const refreshed = await refreshAccessToken();
    if (refreshed) {
      result = await runDownload(refreshed);
    }
  }

  if (result.status < 200 || result.status >= 300) {
    await FileSystem.deleteAsync(targetUri, { idempotent: true }).catch(() => undefined);
    throw new Error(`No se pudo exportar el archivo (HTTP ${result.status}).`);
  }

  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('La función de compartir archivos no está disponible en este dispositivo.');
  }

  await Sharing.shareAsync(result.uri, {
    mimeType: XLSX_MIME,
    dialogTitle: params.dialogTitle ?? 'Compartir reporte Excel',
    UTI: 'org.openxmlformats.spreadsheetml.sheet',
  });
}

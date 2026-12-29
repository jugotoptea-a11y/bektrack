import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { apiV1, getAppVersion } from './api-client';

const KEY_PUSH_TOKEN = 'becatrack.push_token';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldPlaySound: true,
    shouldSetBadge: false,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

let lastRegisteredToken: string | null = null;

export function isRunningInExpoGo(): boolean {
  return Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
}

export function getLastRegisteredPushToken(): string | null {
  return lastRegisteredToken;
}

/**
 * Recupera el token push registrado incluso tras un reinicio en frío de la app
 * para garantizar el desregistro en teléfonos compartidos (D12.7).
 */
export async function loadStoredPushToken(): Promise<string | null> {
  if (lastRegisteredToken) return lastRegisteredToken;
  try {
    const stored = await SecureStore.getItemAsync(KEY_PUSH_TOKEN);
    if (stored) {
      lastRegisteredToken = stored;
      return stored;
    }
  } catch {
    // Si SecureStore no está disponible, continuamos sin bloquear.
  }
  return null;
}

/**
 * Registra el token push remoto (FCM v1 / APNs vía Expo Push Service).
 * En Expo Go omite el registro remoto para evitar errores esperados de SDK 54;
 * se prueba en EAS Development Build / Preview / Production.
 */
export async function registerPushDeviceIfSupported(): Promise<string | null> {
  if (isRunningInExpoGo()) {
    return null;
  }

  try {
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Notificaciones BecaTrack',
        importance: Notifications.AndroidImportance.DEFAULT,
      });
    }

    const existing = await Notifications.getPermissionsAsync();
    let finalStatus = existing.status;

    if (finalStatus !== 'granted') {
      const requested = await Notifications.requestPermissionsAsync();
      finalStatus = requested.status;
    }

    if (finalStatus !== 'granted') {
      return null;
    }

    const projectId =
      Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (!projectId) {
      return null;
    }

    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
    const token = tokenResponse.data;
    if (!token) return null;

    // `deviceId` es opcional en el contrato y se omite para no añadir dependencias extra.
    await apiV1.registerPushDevice({
      token,
      proveedor: 'EXPO',
      plataforma: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
      appVersion: getAppVersion(),
    });

    lastRegisteredToken = token;
    try {
      await SecureStore.setItemAsync(KEY_PUSH_TOKEN, token);
    } catch {
      // Mantiene el token en memoria si falla la persistencia local.
    }
    return token;
  } catch {
    return null;
  }
}

export async function unregisterCurrentPushDevice(): Promise<string | null> {
  const token = await loadStoredPushToken();
  lastRegisteredToken = null;
  try {
    await SecureStore.deleteItemAsync(KEY_PUSH_TOKEN);
  } catch {
    // Ignorar fallo de limpieza local.
  }
  if (!token) return null;

  try {
    await apiV1.unregisterPushDevice(token);
  } catch {
    // El logout backend también puede limpiar el token si fue enviado.
  }
  return token;
}

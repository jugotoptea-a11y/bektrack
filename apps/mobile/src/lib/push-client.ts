import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { apiV1, getAppVersion } from './api-client';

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
    return token;
  } catch {
    return null;
  }
}

export async function unregisterCurrentPushDevice(): Promise<void> {
  const token = lastRegisteredToken;
  lastRegisteredToken = null;
  if (!token) return;

  try {
    await apiV1.unregisterPushDevice(token);
  } catch {
    // El logout backend también puede limpiar el token si fue enviado.
  }
}

import Constants from 'expo-constants';
import { Platform } from 'react-native';

export interface CrashContext {
  area: string;
  userId?: string;
  rol?: string;
  extra?: Record<string, string | number | boolean | null | undefined>;
}

let initialized = false;
let sentryDsnConfigured = false;

/**
 * Inicializa telemetría de fallos sin exponer PII ni tokens.
 * Cuando `EXPO_PUBLIC_SENTRY_DSN` está configurado en EAS Preview/Producción
 * y `@sentry/react-native` se enlaza en build nativo, actúa como punto único de integración.
 */
export function initCrashReporting(): void {
  if (initialized) return;
  initialized = true;
  sentryDsnConfigured = Boolean(process.env.EXPO_PUBLIC_SENTRY_DSN?.trim());
}

export function isCrashReportingEnabled(): boolean {
  return sentryDsnConfigured;
}

export function captureMobileError(error: unknown, context: CrashContext): void {
  const message = error instanceof Error ? error.message : String(error);
  const name = error instanceof Error ? error.name : 'UnknownError';

  if (__DEV__ || sentryDsnConfigured) {
    console.warn('[becatrack:error]', {
      area: context.area,
      name,
      message,
      rol: context.rol,
      platform: Platform.OS,
      version: Constants.expoConfig?.version ?? '1.0.0',
      extra: context.extra,
    });
  }
}

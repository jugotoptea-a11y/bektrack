import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useQuery } from '@tanstack/react-query';
import { ETIQUETA_ROL } from '@becatrack/contracts';
import {
  ApiClientError,
  apiV1,
  getApiBaseUrl,
  getAppVersion,
} from '../../src/lib/api-client';
import {
  type StoredSession,
  clearSession,
  getCachedSession,
  subscribeSession,
} from '../../src/lib/auth-store';
import { getHomeRouteForRole } from '../../src/lib/deep-links';
import {
  getLastRegisteredPushToken,
  isRunningInExpoGo,
  unregisterCurrentPushDevice,
} from '../../src/lib/push-client';
import { clearQueryCache } from '../../src/lib/query-client';
import { colors, radius, spacing, typography } from '../../src/theme/tokens';

export default function CuentaScreen() {
  const router = useRouter();
  const [session, setSession] = useState<StoredSession | null>(() => getCachedSession());
  const [statusMessage, setStatusMessage] = useState<{
    type: 'ok' | 'error';
    text: string;
  } | null>(null);
  const [testingPush, setTestingPush] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => subscribeSession(setSession), []);

  const meQuery = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: async () => (await apiV1.me()).data,
    enabled: !!session,
  });

  const user = meQuery.data?.user ?? session?.user ?? null;
  const periodo = meQuery.data?.periodoActivo ?? null;

  async function handleTestPush() {
    setStatusMessage(null);
    setTestingPush(true);
    try {
      const response = await apiV1.testPush({
        titulo: 'Prueba BecaTrack',
        cuerpo: 'Notificación de prueba enviada desde Mi cuenta.',
      });
      setStatusMessage({
        type: response.data.ok ? 'ok' : 'error',
        text: response.data.mensaje,
      });
    } catch (err) {
      setStatusMessage({
        type: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo enviar la notificación de prueba.',
      });
    } finally {
      setTestingPush(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    const pushToken = getLastRegisteredPushToken() ?? undefined;
    try {
      await unregisterCurrentPushDevice();
      await apiV1.logout({
        refreshToken: session?.refreshToken,
        pushToken,
      });
    } catch {
      // Cerramos la sesión local incluso si la red falla.
    }
    await clearSession();
    clearQueryCache();
    router.replace('/login');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.card}>
          <Text style={styles.name}>{user?.name ?? 'Usuario'}</Text>
          <Text style={styles.email}>{user?.email ?? 'Sin correo registrado'}</Text>
          {user ? (
            <View style={styles.roleBadge}>
              <Text style={styles.roleText}>{ETIQUETA_ROL[user.rol]}</Text>
            </View>
          ) : null}

          <View style={styles.divider} />

          <View style={styles.row}>
            <Text style={styles.rowLabel}>Periodo activo</Text>
            <Text style={styles.rowValue}>
              {periodo ? `${periodo.codigo} · ${periodo.nombre}` : 'Sin periodo activo'}
            </Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Versión de la app</Text>
            <Text style={styles.rowValue}>{getAppVersion()}</Text>
          </View>
          <View style={styles.row}>
            <Text style={styles.rowLabel}>Notificaciones push</Text>
            <Text style={styles.rowValue}>
              {isRunningInExpoGo() ? 'Requiere EAS Dev Build' : 'Activas según permiso'}
            </Text>
          </View>
        </View>

        {statusMessage ? (
          <View
            style={[
              styles.statusBox,
              statusMessage.type === 'ok' ? styles.statusOk : styles.statusError,
            ]}
            accessibilityRole="alert"
          >
            <Text
              style={
                statusMessage.type === 'ok' ? styles.statusOkText : styles.statusErrorText
              }
            >
              {statusMessage.text}
            </Text>
          </View>
        ) : null}

        {user ? (
          <Pressable
            onPress={() => router.replace(getHomeRouteForRole(user.rol) as never)}
            disabled={loggingOut}
            accessibilityRole="button"
            style={styles.secondaryButton}
          >
            <Text style={styles.secondaryButtonText}>Ir a mi inicio</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={handleTestPush}
          disabled={testingPush || loggingOut}
          accessibilityRole="button"
          style={styles.secondaryButton}
        >
          {testingPush ? (
            <ActivityIndicator color={colors.auburn} />
          ) : (
            <Text style={styles.secondaryButtonText}>Probar notificación push</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => router.push('/cambiar-clave')}
          disabled={loggingOut}
          accessibilityRole="button"
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>Cambiar contraseña</Text>
        </Pressable>

        <Pressable
          onPress={() => void WebBrowser.openBrowserAsync(`${getApiBaseUrl()}/privacidad`)}
          disabled={loggingOut}
          accessibilityRole="button"
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>Política de privacidad</Text>
        </Pressable>

        <Pressable
          onPress={() => void WebBrowser.openBrowserAsync(`${getApiBaseUrl()}/soporte`)}
          disabled={loggingOut}
          accessibilityRole="button"
          style={styles.secondaryButton}
        >
          <Text style={styles.secondaryButtonText}>Soporte institucional y cuenta</Text>
        </Pressable>

        <Pressable
          onPress={handleLogout}
          disabled={loggingOut}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.logoutButton,
            pressed && !loggingOut ? styles.logoutPressed : null,
          ]}
        >
          {loggingOut ? (
            <ActivityIndicator color={colors.white} />
          ) : (
            <Text style={styles.logoutText}>Cerrar sesión</Text>
          )}
        </Pressable>

        <Text style={styles.footerNotice}>
          Cuenta institucional administrada por Directiva OP-A CUC.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.xl,
    gap: spacing.md,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  name: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.xl,
  },
  email: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  roleBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.auburnSoft,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginTop: spacing.xs,
  },
  roleText: {
    color: colors.auburn,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  divider: {
    height: 1,
    backgroundColor: colors.borderLight,
    marginVertical: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  rowLabel: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
  rowValue: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.sm,
    flexShrink: 1,
    textAlign: 'right',
  },
  statusBox: {
    borderRadius: radius.md,
    padding: spacing.md,
  },
  statusOk: {
    backgroundColor: colors.forestSoft,
  },
  statusError: {
    backgroundColor: colors.auburnSoft,
  },
  statusOkText: {
    color: colors.successText,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
  statusErrorText: {
    color: colors.dangerText,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
  secondaryButton: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  secondaryButtonText: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  logoutButton: {
    backgroundColor: colors.auburn,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.xs,
  },
  logoutPressed: {
    backgroundColor: colors.auburnDark,
  },
  logoutText: {
    color: colors.white,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  footerNotice: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
    textAlign: 'center',
    marginTop: spacing.md,
  },
});

import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  useFonts,
  RedHatDisplay_400Regular,
  RedHatDisplay_500Medium,
  RedHatDisplay_600SemiBold,
  RedHatDisplay_700Bold,
  RedHatDisplay_800ExtraBold,
} from '@expo-google-fonts/red-hat-display';
import {
  type StoredSession,
  getCachedSession,
  loadSession,
  subscribeSession,
} from '../src/lib/auth-store';
import { apiV1, configureApiClient, getAppVersion } from '../src/lib/api-client';
import { initCrashReporting } from '../src/lib/crash-reporting';
import {
  getHomeRouteForRole,
  subscribeNotificationDeepLinks,
} from '../src/lib/deep-links';
import { queryClient } from '../src/lib/query-client';
import { registerPushDeviceIfSupported } from '../src/lib/push-client';
import { colors, radius, spacing, typography } from '../src/theme/tokens';

function compareSemver(a: string, b: string): number {
  const parse = (v: string): [number, number, number] | null => {
    const m = /^(\d+)\.(\d+)\.(\d+)/.exec(v.trim());
    return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
  };
  const pa = parse(a);
  const pb = parse(b);
  if (!pa || !pb) return 0;
  for (let i = 0; i < 3; i++) {
    if (pa[i] !== pb[i]) return pa[i] < pb[i] ? -1 : 1;
  }
  return 0;
}

function AuthGate() {
  const router = useRouter();
  const segments = useSegments();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<StoredSession | null>(null);
  const [updateRequired, setUpdateRequired] = useState(false);
  const [maintenanceMode, setMaintenanceMode] = useState(false);
  const [maintenanceNotice, setMaintenanceNotice] = useState<string | null>(null);
  const [checkingPolicy, setCheckingPolicy] = useState(false);

  const checkClientPolicy = useCallback(async () => {
    setCheckingPolicy(true);
    try {
      const { data: policy } = await apiV1.clientPolicy();
      const currentVersion = getAppVersion();
      if (policy.maintenanceMode) {
        setMaintenanceMode(true);
        setMaintenanceNotice(policy.notice ?? null);
        return;
      }
      setMaintenanceMode(false);
      setMaintenanceNotice(null);

      const mustUpdate =
        compareSemver(currentVersion, policy.minAppVersion) < 0 ||
        (policy.forceUpdate &&
          compareSemver(currentVersion, policy.latestAppVersion) < 0);
      if (mustUpdate) {
        setUpdateRequired(true);
      }
    } catch {
      // Si no hay red al iniciar, no bloqueamos con pantalla de mantenimiento.
    } finally {
      setCheckingPolicy(false);
    }
  }, []);

  useEffect(() => {
    initCrashReporting();

    const unsubscribeSession = subscribeSession((next) => {
      setSession(next);
    });

    const unsubscribeLinks = subscribeNotificationDeepLinks(
      () => getCachedSession()?.user.rol ?? null,
      (route) => {
        router.push(route as never);
      },
    );

    configureApiClient({
      onUnauthorized: () => {
        router.replace('/login');
      },
      onPasswordChangeRequired: () => {
        router.replace('/cambiar-clave');
      },
      onAppUpdateRequired: () => {
        setUpdateRequired(true);
        router.replace('/actualizacion-requerida');
      },
    });

    void Promise.all([loadSession(), checkClientPolicy()]).then(([loaded]) => {
      setSession(loaded);
      setReady(true);
    });

    return () => {
      unsubscribeSession();
      unsubscribeLinks();
    };
  }, [router, checkClientPolicy]);

  useEffect(() => {
    if (!ready || maintenanceMode) return;

    const segmentList: readonly string[] = segments;
    const currentRoute = segmentList[0];
    const subRoute = segmentList[1];

    if (updateRequired) {
      if (currentRoute !== 'actualizacion-requerida') {
        router.replace('/actualizacion-requerida');
      }
      return;
    }

    if (!session) {
      if (currentRoute !== 'login' && currentRoute !== 'actualizacion-requerida') {
        router.replace('/login');
      }
      return;
    }

    if (session.user.debeCambiarClave) {
      if (currentRoute !== 'cambiar-clave') {
        router.replace('/cambiar-clave');
      }
      return;
    }

    const homeRoute = getHomeRouteForRole(session.user.rol);
    const expectedGroup =
      session.user.rol === 'ADMIN'
        ? '(admin)'
        : session.user.rol === 'DEPENDENCIA'
          ? '(dependencia)'
          : '(becario)';

    if (
      currentRoute === 'login' ||
      currentRoute === 'cambiar-clave' ||
      !currentRoute ||
      currentRoute === 'index'
    ) {
      router.replace(homeRoute as never);
      return;
    }

    if (
      currentRoute === '(app)' &&
      subRoute &&
      subRoute !== 'cuenta' &&
      subRoute !== expectedGroup
    ) {
      router.replace(homeRoute as never);
    }
  }, [ready, session, segments, updateRequired, maintenanceMode, router]);

  useEffect(() => {
    if (!ready || !session || session.user.debeCambiarClave || updateRequired || maintenanceMode) {
      return;
    }
    void registerPushDeviceIfSupported();
  }, [ready, session, updateRequired, maintenanceMode]);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.auburn} />
      </View>
    );
  }

  if (maintenanceMode) {
    return (
      <SafeAreaView style={styles.maintenanceSafe}>
        <View style={styles.maintenanceContainer}>
          <View style={styles.maintenanceCard}>
            <View style={styles.maintenanceBadge}>
              <Text style={styles.maintenanceBadgeText}>MANTENIMIENTO</Text>
            </View>
            <Text style={styles.maintenanceTitle}>BecaTrack en mantenimiento</Text>
            <Text style={styles.maintenanceBody}>
              {maintenanceNotice ??
                'Estamos realizando mejoras programadas en la plataforma. Intenta nuevamente en unos minutos.'}
            </Text>
            <Pressable
              onPress={() => void checkClientPolicy()}
              disabled={checkingPolicy}
              accessibilityRole="button"
              style={styles.maintenanceButton}
            >
              {checkingPolicy ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.maintenanceButtonText}>Reintentar</Text>
              )}
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="cambiar-clave" />
      <Stack.Screen name="actualizacion-requerida" />
      <Stack.Screen name="(app)" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    RedHatDisplay_400Regular,
    RedHatDisplay_500Medium,
    RedHatDisplay_600SemiBold,
    RedHatDisplay_700Bold,
    RedHatDisplay_800ExtraBold,
  });

  if (!fontsLoaded && !fontError) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.auburn} />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <AuthGate />
    </QueryClientProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
  },
  maintenanceSafe: {
    flex: 1,
    backgroundColor: colors.background,
  },
  maintenanceContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  maintenanceCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.xxl,
    gap: spacing.md,
  },
  maintenanceBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.goldSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  maintenanceBadgeText: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  maintenanceTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.xl,
  },
  maintenanceBody: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.base,
    lineHeight: 22,
  },
  maintenanceButton: {
    backgroundColor: colors.auburn,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  maintenanceButtonText: {
    color: colors.white,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
});

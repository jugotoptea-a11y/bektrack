import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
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
  loadSession,
  subscribeSession,
} from '../src/lib/auth-store';
import { configureApiClient } from '../src/lib/api-client';
import { queryClient } from '../src/lib/query-client';
import { registerPushDeviceIfSupported } from '../src/lib/push-client';
import { colors } from '../src/theme/tokens';

function AuthGate() {
  const router = useRouter();
  const segments = useSegments();
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState<StoredSession | null>(null);
  const [updateRequired, setUpdateRequired] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeSession((next) => {
      setSession(next);
    });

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

    void loadSession().then((loaded) => {
      setSession(loaded);
      setReady(true);
    });

    return unsubscribe;
  }, [router]);

  useEffect(() => {
    if (!ready) return;

    const currentRoute = segments[0];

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

    if (currentRoute === 'login' || !currentRoute) {
      router.replace('/(app)/cuenta');
    }
  }, [ready, session, segments, updateRequired, router]);

  useEffect(() => {
    if (!ready || !session || session.user.debeCambiarClave || updateRequired) return;
    void registerPushDeviceIfSupported();
  }, [ready, session, updateRequired]);

  if (!ready) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={colors.auburn} />
      </View>
    );
  }

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: colors.background },
      }}
    >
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
});

import { useQuery } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { apiV1, getAppVersion } from '../src/lib/api-client';
import { colors, radius, spacing, typography } from '../src/theme/tokens';

/**
 * Pantalla mostrada ante `426 APP_UPDATE_REQUIRED`.
 * Consulta `GET /api/v1/meta/client-policy`, exento de chequeo de versión.
 */
export default function ActualizacionRequeridaScreen() {
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['client-policy'],
    queryFn: async () => (await apiV1.clientPolicy()).data,
  });

  const storeUrl =
    Platform.OS === 'ios' ? data?.storeUrls.ios : data?.storeUrls.android;

  async function handleOpenStore() {
    if (!storeUrl) return;
    await WebBrowser.openBrowserAsync(storeUrl);
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.container}>
        <View style={styles.card}>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>ACTUALIZACIÓN REQUERIDA</Text>
          </View>
          <Text style={styles.title}>Actualiza BecaTrack para continuar</Text>
          <Text style={styles.body}>
            Tu versión instalada ({getAppVersion()}) ya no es compatible con el servidor.
          </Text>

          {isLoading ? (
            <ActivityIndicator color={colors.auburn} style={styles.loader} />
          ) : isError ? (
            <Text style={styles.muted}>
              No se pudo consultar la política de versiones en este momento.
            </Text>
          ) : data ? (
            <View style={styles.meta}>
              <Text style={styles.metaText}>Versión mínima: {data.minAppVersion}</Text>
              <Text style={styles.metaText}>Última versión: {data.latestAppVersion}</Text>
              {data.notice ? <Text style={styles.notice}>{data.notice}</Text> : null}
            </View>
          ) : null}

          {storeUrl ? (
            <Pressable
              onPress={handleOpenStore}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.button,
                pressed ? styles.buttonPressed : null,
              ]}
            >
              <Text style={styles.buttonText}>Abrir tienda</Text>
            </Pressable>
          ) : (
            <Pressable
              onPress={() => void refetch()}
              accessibilityRole="button"
              style={styles.button}
            >
              <Text style={styles.buttonText}>Reintentar verificación</Text>
            </Pressable>
          )}
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    flex: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.xxl,
    gap: spacing.md,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.auburnSoft,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  badgeText: {
    color: colors.auburn,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.xl,
  },
  body: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.base,
    lineHeight: 22,
  },
  loader: {
    marginVertical: spacing.sm,
  },
  meta: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  metaText: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
  notice: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
    marginTop: spacing.xs,
  },
  muted: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  button: {
    backgroundColor: colors.auburn,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  buttonPressed: {
    backgroundColor: colors.auburnDark,
  },
  buttonText: {
    color: colors.white,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
});

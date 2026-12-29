import { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { ChangePasswordRequestSchema } from '@becatrack/contracts';
import { AppIcon } from '../src/components/icons';
import { ApiClientError, apiV1 } from '../src/lib/api-client';
import {
  type StoredSession,
  clearSession,
  getCachedSession,
  saveSessionFromAuth,
  subscribeSession,
} from '../src/lib/auth-store';
import { getHomeRouteForRole } from '../src/lib/deep-links';
import {
  loadStoredPushToken,
  registerPushDeviceIfSupported,
  unregisterCurrentPushDevice,
} from '../src/lib/push-client';
import { clearQueryCache } from '../src/lib/query-client';
import { colors, radius, spacing, typography } from '../src/theme/tokens';

/**
 * Pantalla de bloqueo duro cuando `debeCambiarClave === true` (SDD §10.3).
 * Solo permite actualizar la contraseña o cerrar sesión.
 */
export default function CambiarClaveScreen() {
  const router = useRouter();
  const [session, setSession] = useState<StoredSession | null>(() => getCachedSession());
  const isForced = session?.user.debeCambiarClave === true;
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [confirmar, setConfirmar] = useState('');
  const [showActual, setShowActual] = useState(false);
  const [showNueva, setShowNueva] = useState(false);
  const [showConfirmar, setShowConfirmar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => subscribeSession(setSession), []);

  async function handleSubmit() {
    setError(null);
    const parsed = ChangePasswordRequestSchema.safeParse({ actual, nueva, confirmar });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa los campos.');
      return;
    }

    setSubmitting(true);
    const hadPushToken = await loadStoredPushToken();
    try {
      // SDD §10.3: desregistrar antes de cambiar clave para evitar 401 tras incrementar `tokenVersion`.
      if (hadPushToken) {
        await unregisterCurrentPushDevice();
      }
      const response = await apiV1.changePassword(parsed.data);
      if (response.data.session) {
        await saveSessionFromAuth(response.data.session);
        if (hadPushToken) {
          void registerPushDeviceIfSupported();
        }
        router.replace(getHomeRouteForRole(response.data.session.user.rol) as never);
      } else {
        await clearSession();
        clearQueryCache();
        router.replace('/login');
      }
    } catch (err) {
      if (hadPushToken) {
        void registerPushDeviceIfSupported();
      }
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('No se pudo actualizar tu contraseña. Intenta nuevamente.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    const current = getCachedSession();
    const pushToken = (await loadStoredPushToken()) ?? undefined;
    try {
      await unregisterCurrentPushDevice();
      await apiV1.logout({ refreshToken: current?.refreshToken, pushToken });
    } catch {
      // Cerramos la sesión local de todos modos.
    }
    await clearSession();
    clearQueryCache();
    router.replace('/login');
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.card}>
            <View style={styles.notice}>
              <Text style={styles.noticeTitle}>
                {isForced ? 'Cambio de contraseña obligatorio' : 'Cambiar contraseña'}
              </Text>
              <Text style={styles.noticeText}>
                {isForced
                  ? 'Por seguridad, debes reemplazar tu contraseña inicial antes de acceder a los módulos de BecaTrack.'
                  : 'Usa una contraseña distinta de al menos 8 caracteres para proteger tu cuenta.'}
              </Text>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Contraseña actual</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  value={actual}
                  onChangeText={setActual}
                  secureTextEntry={!showActual}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  editable={!submitting}
                  placeholder="Contraseña actual o inicial"
                  placeholderTextColor={colors.subtle}
                  style={styles.passwordInput}
                />
                <Pressable
                  onPress={() => setShowActual((prev) => !prev)}
                  disabled={submitting}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={showActual ? 'Ocultar contraseña actual' : 'Mostrar contraseña actual'}
                  style={styles.toggleButton}
                >
                  <AppIcon
                    name={showActual ? 'eye-off' : 'eye'}
                    color={colors.muted}
                    size={20}
                  />
                </Pressable>
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Nueva contraseña</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  value={nueva}
                  onChangeText={setNueva}
                  secureTextEntry={!showNueva}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  editable={!submitting}
                  placeholder="Mínimo 8 caracteres"
                  placeholderTextColor={colors.subtle}
                  style={styles.passwordInput}
                />
                <Pressable
                  onPress={() => setShowNueva((prev) => !prev)}
                  disabled={submitting}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={showNueva ? 'Ocultar nueva contraseña' : 'Mostrar nueva contraseña'}
                  style={styles.toggleButton}
                >
                  <AppIcon
                    name={showNueva ? 'eye-off' : 'eye'}
                    color={colors.muted}
                    size={20}
                  />
                </Pressable>
              </View>
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Confirmar nueva contraseña</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  value={confirmar}
                  onChangeText={setConfirmar}
                  secureTextEntry={!showConfirmar}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  editable={!submitting}
                  placeholder="Repite la nueva contraseña"
                  placeholderTextColor={colors.subtle}
                  onSubmitEditing={handleSubmit}
                  style={styles.passwordInput}
                />
                <Pressable
                  onPress={() => setShowConfirmar((prev) => !prev)}
                  disabled={submitting}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showConfirmar ? 'Ocultar confirmación de contraseña' : 'Mostrar confirmación de contraseña'
                  }
                  style={styles.toggleButton}
                >
                  <AppIcon
                    name={showConfirmar ? 'eye-off' : 'eye'}
                    color={colors.muted}
                    size={20}
                  />
                </Pressable>
              </View>
            </View>

            {error ? (
              <View style={styles.errorBox} accessibilityRole="alert">
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}

            <Pressable
              onPress={handleSubmit}
              disabled={submitting}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.primaryButton,
                pressed && !submitting ? styles.primaryPressed : null,
                submitting ? styles.disabled : null,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.primaryText}>Guardar nueva contraseña</Text>
              )}
            </Pressable>

            <Pressable
              onPress={isForced ? handleLogout : () => router.replace('/(app)/cuenta')}
              disabled={submitting}
              accessibilityRole="button"
              style={styles.secondaryButton}
            >
              <Text style={styles.secondaryText}>
                {isForced ? 'Cerrar sesión' : 'Cancelar'}
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.xxl,
    gap: spacing.lg,
  },
  notice: {
    backgroundColor: colors.goldSoft,
    borderColor: colors.satinGold,
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  noticeTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  noticeText: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
    lineHeight: 20,
  },
  field: {
    gap: spacing.xs,
  },
  label: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.sm,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.base,
    color: colors.foreground,
    backgroundColor: colors.white,
  },
  passwordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.white,
    paddingRight: spacing.sm,
  },
  passwordInput: {
    flex: 1,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.base,
    color: colors.foreground,
  },
  toggleButton: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorBox: {
    backgroundColor: colors.auburnSoft,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.dangerText,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
  primaryButton: {
    backgroundColor: colors.auburn,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  primaryPressed: {
    backgroundColor: colors.auburnDark,
  },
  disabled: {
    opacity: 0.72,
  },
  primaryText: {
    color: colors.white,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  secondaryButton: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
  },
  secondaryText: {
    color: colors.muted,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.sm,
  },
});

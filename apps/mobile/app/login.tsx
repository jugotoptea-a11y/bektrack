import { useState } from 'react';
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
import { LoginRequestSchema } from '@becatrack/contracts';
import { AppIcon } from '../src/components/icons';
import { ApiClientError, apiV1, getAppVersion } from '../src/lib/api-client';
import { saveSessionFromAuth } from '../src/lib/auth-store';
import { getHomeRouteForRole } from '../src/lib/deep-links';
import { colors, radius, spacing, typography } from '../src/theme/tokens';

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit() {
    setError(null);

    const parsed = LoginRequestSchema.safeParse({
      email,
      password,
      plataforma: Platform.OS === 'ios' ? 'IOS' : 'ANDROID',
      appVersion: getAppVersion(),
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Revisa tus credenciales.');
      return;
    }

    setSubmitting(true);
    try {
      const response = await apiV1.login(parsed.data);
      const session = await saveSessionFromAuth(response.data);

      if (session.user.debeCambiarClave) {
        router.replace('/cambiar-clave');
      } else {
        router.replace(getHomeRouteForRole(session.user.rol) as never);
      }
    } catch (err) {
      if (err instanceof ApiClientError) {
        setError(err.message);
      } else {
        setError('No se pudo iniciar sesión. Intenta nuevamente.');
      }
    } finally {
      setSubmitting(false);
    }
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
          <View style={styles.header}>
            <View style={styles.badge}>
              <Text style={styles.badgeText}>OPCIÓN ATLÁNTICO · CUC</Text>
            </View>
            <Text style={styles.title}>BecaTrack</Text>
            <Text style={styles.subtitle}>
              Ingresa con tu usuario o correo institucional para continuar.
            </Text>
          </View>

          <View style={styles.card}>
            <View style={styles.field}>
              <Text style={styles.label}>Usuario o correo institucional</Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="correo@cuc.edu.co"
                placeholderTextColor={colors.subtle}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="username"
                editable={!submitting}
                accessibilityLabel="Usuario o correo institucional"
                style={styles.input}
              />
            </View>

            <View style={styles.field}>
              <Text style={styles.label}>Contraseña</Text>
              <View style={styles.passwordRow}>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Tu contraseña"
                  placeholderTextColor={colors.subtle}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  textContentType="password"
                  editable={!submitting}
                  accessibilityLabel="Contraseña"
                  onSubmitEditing={handleSubmit}
                  style={styles.passwordInput}
                />
                <Pressable
                  onPress={() => setShowPassword((prev) => !prev)}
                  disabled={submitting}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  style={styles.toggleButton}
                >
                  <AppIcon
                    name={showPassword ? 'eye-off' : 'eye'}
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
              accessibilityLabel="Iniciar sesión"
              style={({ pressed }) => [
                styles.button,
                pressed && !submitting ? styles.buttonPressed : null,
                submitting ? styles.buttonDisabled : null,
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={colors.white} />
              ) : (
                <Text style={styles.buttonText}>Iniciar sesión</Text>
              )}
            </Pressable>
          </View>

          <Text style={styles.footerNote}>
            Cuenta institucional administrada por Directiva OP-A CUC.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.auburn,
  },
  flex: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: spacing.xxl,
  },
  header: {
    marginBottom: spacing.xxl,
  },
  badge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(252, 209, 22, 0.16)',
    borderColor: 'rgba(252, 209, 22, 0.45)',
    borderWidth: 1,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  badgeText: {
    color: colors.gold,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
    letterSpacing: 0.6,
  },
  title: {
    color: colors.white,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: 36,
    letterSpacing: -0.5,
  },
  subtitle: {
    color: 'rgba(255, 255, 255, 0.88)',
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.base,
    marginTop: spacing.xs,
    lineHeight: 22,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.xxl,
    gap: spacing.lg,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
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
    borderColor: 'rgba(163, 22, 26, 0.25)',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  errorText: {
    color: colors.dangerText,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
  button: {
    backgroundColor: colors.auburn,
    borderRadius: radius.md,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: spacing.xs,
  },
  buttonPressed: {
    backgroundColor: colors.auburnDark,
  },
  buttonDisabled: {
    opacity: 0.72,
  },
  buttonText: {
    color: colors.white,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  footerNote: {
    color: 'rgba(255, 255, 255, 0.78)',
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
});

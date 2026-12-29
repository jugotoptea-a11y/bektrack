import { Stack } from 'expo-router';
import { colors, typography } from '../../src/theme/tokens';

/**
 * Shell autenticado por rol (`(becario)`, `(dependencia)`, `(admin)`) + `cuenta`.
 */
export default function AppLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.auburn },
        headerTintColor: colors.white,
        headerTitleStyle: {
          fontFamily: typography.fontFamily.bold,
        },
        contentStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="(becario)" options={{ headerShown: false }} />
      <Stack.Screen name="(dependencia)" options={{ headerShown: false }} />
      <Stack.Screen name="(admin)" options={{ headerShown: false }} />
      <Stack.Screen name="cuenta" options={{ title: 'Mi cuenta' }} />
    </Stack>
  );
}

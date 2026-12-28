import { Stack } from 'expo-router';
import { colors, typography } from '../../src/theme/tokens';

/**
 * Shell autenticado base (Fase 8).
 * En Fases 9–11 se añadirán aquí los grupos por rol: `(becario)`, `(dependencia)` y `(admin)`.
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
      <Stack.Screen name="cuenta" options={{ title: 'Mi cuenta' }} />
    </Stack>
  );
}

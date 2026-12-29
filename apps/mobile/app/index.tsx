import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { colors } from '../src/theme/tokens';

/**
 * Ruta raíz (`/`). `AuthGate` en `_layout.tsx` redirige automáticamente
 * según el estado de sesión (`/login`, `/cambiar-clave` o `/(app)/cuenta`).
 */
export default function IndexScreen() {
  return (
    <View style={styles.loading}>
      <ActivityIndicator size="large" color={colors.auburn} />
    </View>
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

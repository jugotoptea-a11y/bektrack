import { Pressable, StyleSheet, Text } from 'react-native';
import { Tabs, useRouter } from 'expo-router';
import { AppIcon } from '../../../src/components/icons';
import { colors, radius, spacing, typography } from '../../../src/theme/tokens';

function AccountHeaderButton() {
  const router = useRouter();
  return (
    <Pressable
      onPress={() => router.push('/(app)/cuenta')}
      accessibilityRole="button"
      accessibilityLabel="Abrir Mi cuenta"
      style={styles.accountBtn}
    >
      <AppIcon name="user" color={colors.white} size={18} />
      <Text style={styles.accountText}>Cuenta</Text>
    </Pressable>
  );
}

export default function AdminLayout() {
  return (
    <Tabs
      screenOptions={{
        headerStyle: { backgroundColor: colors.auburn },
        headerTintColor: colors.white,
        headerTitleStyle: { fontFamily: typography.fontFamily.bold },
        headerRight: () => <AccountHeaderButton />,
        tabBarActiveTintColor: colors.auburn,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.borderLight,
        },
        tabBarLabelStyle: {
          fontFamily: typography.fontFamily.semiBold,
          fontSize: 11,
        },
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: 'Inicio',
          tabBarIcon: ({ color, size }) => <AppIcon name="home" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="escanear/index"
        options={{
          title: 'Escáner',
          tabBarIcon: ({ color, size }) => <AppIcon name="qr" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="staff/index"
        options={{
          title: 'Staff',
          tabBarIcon: ({ color, size }) => <AppIcon name="staff" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="eventos/index"
        options={{
          title: 'Eventos',
          tabBarIcon: ({ color, size }) => (
            <AppIcon name="calendar" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="mas"
        options={{
          title: 'Más',
          tabBarIcon: ({ color, size }) => <AppIcon name="grid" color={color} size={size} />,
        }}
      />

      {/* Pantallas secundarias y de detalle (ocultas en la barra de pestañas) */}
      <Tabs.Screen
        name="escanear/[eventoId]"
        options={{ href: null, title: 'Escáner QR en vivo' }}
      />
      <Tabs.Screen
        name="staff/[id]"
        options={{ href: null, title: 'Solicitud Staff' }}
      />
      <Tabs.Screen
        name="horas/index"
        options={{ href: null, title: 'Horas sociales' }}
      />
      <Tabs.Screen
        name="eventos/[id]"
        options={{ href: null, title: 'Detalle de evento' }}
      />
      <Tabs.Screen
        name="disciplina/index"
        options={{ href: null, title: 'Excusas y Disciplina' }}
      />
      <Tabs.Screen
        name="proyectos/index"
        options={{ href: null, title: 'Proyectos' }}
      />
      <Tabs.Screen
        name="proyectos/[id]"
        options={{ href: null, title: 'Ficha de proyecto' }}
      />
      <Tabs.Screen
        name="crm/index"
        options={{ href: null, title: 'CRM de becarios' }}
      />
      <Tabs.Screen
        name="crm/[id]"
        options={{ href: null, title: 'Ficha de becario' }}
      />
      <Tabs.Screen
        name="dependencias/index"
        options={{ href: null, title: 'Dependencias' }}
      />
      <Tabs.Screen
        name="periodos/index"
        options={{ href: null, title: 'Periodos académicos' }}
      />
      <Tabs.Screen
        name="tareas/index"
        options={{ href: null, title: 'Tareas pendientes' }}
      />
      <Tabs.Screen
        name="metricas/index"
        options={{ href: null, title: 'Métricas' }}
      />
      <Tabs.Screen
        name="horario/index"
        options={{ href: null, title: 'Disponibilidad Horario' }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  accountBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginRight: spacing.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  accountText: {
    color: colors.white,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
});

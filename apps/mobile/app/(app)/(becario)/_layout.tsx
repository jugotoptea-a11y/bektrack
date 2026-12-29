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

export default function BecarioLayout() {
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
          fontSize: 10,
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
        name="calendario"
        options={{
          title: 'Calendario',
          tabBarIcon: ({ color, size }) => (
            <AppIcon name="calendar" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="apoyos-staff"
        options={{
          title: 'Staff',
          tabBarIcon: ({ color, size }) => <AppIcon name="staff" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="horas"
        options={{
          title: 'Horas',
          tabBarIcon: ({ color, size }) => <AppIcon name="clock" color={color} size={size} />,
        }}
      />
      <Tabs.Screen
        name="disciplina"
        options={{
          title: 'Disciplina',
          tabBarIcon: ({ color, size }) => (
            <AppIcon name="shield" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="proyectos/index"
        options={{
          title: 'Proyectos',
          tabBarIcon: ({ color, size }) => (
            <AppIcon name="folder" color={color} size={size} />
          ),
        }}
      />
      <Tabs.Screen
        name="proyectos/[id]"
        options={{
          href: null,
          title: 'Proyecto',
        }}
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

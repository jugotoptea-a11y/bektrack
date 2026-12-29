import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { AppIcon, type TabIconName } from '../../../src/components/icons';
import { Card, ScreenScroll, SectionTitle } from '../../../src/components/ui';
import { colors, radius, spacing, typography } from '../../../src/theme/tokens';

interface MenuItem {
  title: string;
  subtitle: string;
  route: string;
  icon: TabIconName;
}

const SECTIONS: Array<{ label: string; items: MenuItem[] }> = [
  {
    label: 'Seguimiento',
    items: [
      {
        title: 'Métricas',
        subtitle: 'Indicadores globales del periodo académico',
        route: '/(app)/(admin)/metricas',
        icon: 'chart',
      },
      {
        title: 'CRM de becarios',
        subtitle: 'Directorio, fichas completas, seguimientos e hitos',
        route: '/(app)/(admin)/crm',
        icon: 'users',
      },
      {
        title: 'Horas sociales',
        subtitle: 'Conteo global por becario y registros directos',
        route: '/(app)/(admin)/horas',
        icon: 'clock',
      },
      {
        title: 'Proyectos',
        subtitle: 'Gestión, etapas, evidencias, tareas y carga',
        route: '/(app)/(admin)/proyectos',
        icon: 'folder',
      },
    ],
  },
  {
    label: 'Operación',
    items: [
      {
        title: 'Excusas y Disciplina',
        subtitle: 'Revisión de excusas, llamados, actas PDF y Excel',
        route: '/(app)/(admin)/disciplina',
        icon: 'shield',
      },
      {
        title: 'Disponibilidad Horario',
        subtitle: 'Consulta de becarios libres por día y franja',
        route: '/(app)/(admin)/horario',
        icon: 'schedule',
      },
      {
        title: 'Tareas pendientes',
        subtitle: 'Tablero semáforo interno de Directiva OP-A',
        route: '/(app)/(admin)/tareas',
        icon: 'check',
      },
    ],
  },
  {
    label: 'Administración',
    items: [
      {
        title: 'Dependencias',
        subtitle: 'Perfiles, claves y traslados de servicio social',
        route: '/(app)/(admin)/dependencias',
        icon: 'building',
      },
      {
        title: 'Periodos académicos',
        subtitle: 'Periodo activo y visibilidad por rol',
        route: '/(app)/(admin)/periodos',
        icon: 'calendar',
      },
      {
        title: 'Mi cuenta',
        subtitle: 'Contraseña, pruebas push, privacidad y soporte',
        route: '/(app)/cuenta',
        icon: 'user',
      },
    ],
  },
];

export default function AdminMasScreen() {
  const router = useRouter();

  return (
    <ScreenScroll>
      <SectionTitle
        title="Módulos administrativos"
        subtitle="Paridad móvil de Directiva OP-A · CUC"
      />

      {SECTIONS.map((sec) => (
        <Card key={sec.label}>
          <Text style={styles.sectionLabel}>{sec.label}</Text>
          {sec.items.map((item) => (
            <Pressable
              key={item.route}
              onPress={() => router.push(item.route as never)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.row, pressed ? styles.rowPressed : null]}
            >
              <View style={styles.iconBox}>
                <AppIcon name={item.icon} color={colors.auburn} size={20} />
              </View>
              <View style={styles.rowText}>
                <Text style={styles.title}>{item.title}</Text>
                <Text style={styles.subtitle}>{item.subtitle}</Text>
              </View>
              <Text style={styles.chevron}>›</Text>
            </Pressable>
          ))}
        </Card>
      ))}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    color: colors.auburn,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.xs,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.md,
    paddingBottom: spacing.xs,
  },
  rowPressed: {
    opacity: 0.75,
  },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.auburnSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  subtitle: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  chevron: {
    color: colors.subtle,
    fontFamily: typography.fontFamily.bold,
    fontSize: 22,
  },
});

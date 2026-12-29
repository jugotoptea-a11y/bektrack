import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  type TextInputProps,
  View,
  type ViewStyle,
  useWindowDimensions,
} from 'react-native';
import type { PeriodoVisibleItem } from '@becatrack/contracts';
import { colors, radius, spacing, typography } from '../theme/tokens';

export function ScreenScroll({
  children,
  refreshing,
  onRefresh,
  contentStyle,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  contentStyle?: ViewStyle;
}) {
  const { width } = useWindowDimensions();
  const isTablet = width >= 768;

  return (
    <ScrollView
      style={styles.screen}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={[
        styles.content,
        isTablet ? styles.contentTablet : null,
        contentStyle,
      ]}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={Boolean(refreshing)}
            onRefresh={onRefresh}
            tintColor={colors.auburn}
            colors={[colors.auburn]}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  style,
}: {
  children: ReactNode;
  style?: ViewStyle;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionTitle({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.sectionHeader}>
      <View style={styles.sectionHeaderText}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {subtitle ? <Text style={styles.sectionSubtitle}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export type BadgeTone = 'neutral' | 'auburn' | 'green' | 'gold' | 'muted';

export function Badge({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: BadgeTone;
}) {
  const bg =
    tone === 'auburn'
      ? colors.auburnSoft
      : tone === 'green'
        ? colors.forestSoft
        : tone === 'gold'
          ? colors.goldSoft
          : tone === 'muted'
            ? colors.background
            : '#f0f0f0';
  const textColor =
    tone === 'auburn'
      ? colors.auburn
      : tone === 'green'
        ? colors.successText
        : tone === 'gold'
          ? colors.foreground
          : colors.muted;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: textColor }]}>{label}</Text>
    </View>
  );
}

export function ActionButton({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  compact = false,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  loading?: boolean;
  disabled?: boolean;
  compact?: boolean;
  style?: ViewStyle;
}) {
  const isDisabled = disabled || loading;
  const bgStyle =
    variant === 'primary'
      ? styles.btnPrimary
      : variant === 'danger'
        ? styles.btnDanger
        : variant === 'ghost'
          ? styles.btnGhost
          : styles.btnSecondary;
  const txtStyle =
    variant === 'primary' || variant === 'danger'
      ? styles.btnTextLight
      : variant === 'ghost'
        ? styles.btnTextAuburn
        : styles.btnTextDark;

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.btnBase,
        compact ? styles.btnCompact : null,
        bgStyle,
        pressed && !isDisabled ? styles.btnPressed : null,
        isDisabled ? styles.btnDisabled : null,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === 'primary' || variant === 'danger' ? colors.white : colors.auburn}
        />
      ) : (
        <Text style={[styles.btnText, compact ? styles.btnTextCompact : null, txtStyle]}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

export function Field({
  label,
  helper,
  ...inputProps
}: TextInputProps & { label: string; helper?: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.subtle}
        {...inputProps}
        style={[
          styles.input,
          inputProps.multiline ? styles.inputMultiline : null,
          inputProps.style,
        ]}
      />
      {helper ? <Text style={styles.fieldHelper}>{helper}</Text> : null}
    </View>
  );
}

export function StatusBanner({
  tone,
  message,
}: {
  tone: 'ok' | 'error' | 'info' | 'warning';
  message: string;
}) {
  const bg =
    tone === 'ok'
      ? colors.forestSoft
      : tone === 'error'
        ? colors.auburnSoft
        : tone === 'warning'
          ? colors.goldSoft
          : colors.background;
  const color =
    tone === 'ok'
      ? colors.successText
      : tone === 'error'
        ? colors.dangerText
        : colors.foreground;

  return (
    <View style={[styles.banner, { backgroundColor: bg }]} accessibilityRole="alert">
      <Text selectable style={[styles.bannerText, { color }]}>
        {message}
      </Text>
    </View>
  );
}

export function ProgressBar({ percentage }: { percentage: number }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
  return (
    <View style={styles.progressTrack} accessibilityRole="progressbar">
      <View
        style={[
          styles.progressFill,
          {
            width: `${clamped}%`,
            backgroundColor: clamped >= 100 ? colors.forestGreen : colors.auburn,
          },
        ]}
      />
    </View>
  );
}

export function KpiGrid({
  items,
}: {
  items: Array<{ label: string; value: string | number; accent?: 'auburn' | 'green' | 'gold' }>;
}) {
  const { width } = useWindowDimensions();
  const cols = width >= 768 ? 4 : 2;
  const itemWidth = cols === 4 ? '23.5%' : '48%';

  return (
    <View style={styles.kpiGrid}>
      {items.map((item) => (
        <View key={item.label} style={[styles.kpiCard, { width: itemWidth }]}>
          <Text style={styles.kpiLabel}>{item.label}</Text>
          <Text
            style={[
              styles.kpiValue,
              item.accent === 'auburn'
                ? { color: colors.auburn }
                : item.accent === 'green'
                  ? { color: colors.forestGreen }
                  : null,
            ]}
          >
            {item.value}
          </Text>
        </View>
      ))}
    </View>
  );
}

export function FilterChips<T extends string>({
  options,
  value,
  onChange,
}: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chipsRow}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            accessibilityRole="button"
            style={[styles.chip, active ? styles.chipActive : null]}
          >
            <Text style={[styles.chipText, active ? styles.chipTextActive : null]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function PeriodPicker({
  periodos,
  selectedCode,
  onSelect,
}: {
  periodos: PeriodoVisibleItem[];
  selectedCode?: string;
  onSelect: (codigo: string) => void;
}) {
  if (periodos.length === 0) return null;
  const current = selectedCode ?? periodos.find((p) => p.activo)?.codigo ?? periodos[0]?.codigo ?? '';

  return (
    <FilterChips
      value={current}
      onChange={onSelect}
      options={periodos.map((p) => ({
        value: p.codigo,
        label: p.activo ? `${p.codigo} · Activo` : p.codigo,
      }))}
    />
  );
}

export function LoadingState({ message = 'Cargando información...' }: { message?: string }) {
  return (
    <View style={styles.stateBox}>
      <ActivityIndicator size="large" color={colors.auburn} />
      <Text style={styles.stateText}>{message}</Text>
    </View>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.stateBox}>
      <Text selectable style={styles.errorText}>
        {message}
      </Text>
      {onRetry ? (
        <ActionButton label="Reintentar" onPress={onRetry} variant="secondary" compact />
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <View style={styles.emptyBox}>
      <Text style={styles.emptyTitle}>{title}</Text>
      {description ? <Text style={styles.emptyDesc}>{description}</Text> : null}
    </View>
  );
}

export function RowItem({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.rowItem}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text selectable style={styles.rowValue}>
        {value}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },
  content: {
    padding: spacing.lg,
    gap: spacing.md,
    paddingBottom: spacing.xxxl,
  },
  contentTablet: {
    maxWidth: 960,
    width: '100%',
    alignSelf: 'center',
    padding: spacing.xxl,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
  },
  sectionHeaderText: {
    flex: 1,
    gap: 2,
  },
  sectionTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.lg,
  },
  sectionSubtitle: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  badgeText: {
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  btnBase: {
    borderRadius: radius.md,
    paddingVertical: 13,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: {
    paddingVertical: 8,
    paddingHorizontal: spacing.md,
    borderRadius: radius.sm,
  },
  btnPrimary: {
    backgroundColor: colors.auburn,
  },
  btnDanger: {
    backgroundColor: colors.auburnDark,
  },
  btnSecondary: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  btnGhost: {
    backgroundColor: colors.auburnSoft,
  },
  btnPressed: {
    opacity: 0.85,
  },
  btnDisabled: {
    opacity: 0.55,
  },
  btnText: {
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
  },
  btnTextCompact: {
    fontSize: typography.size.xs,
  },
  btnTextLight: {
    color: colors.white,
  },
  btnTextDark: {
    color: colors.foreground,
  },
  btnTextAuburn: {
    color: colors.auburn,
  },
  field: {
    gap: spacing.xs,
  },
  fieldLabel: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.sm,
  },
  fieldHelper: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  inputMultiline: {
    minHeight: 84,
    textAlignVertical: 'top',
  },
  banner: {
    borderRadius: radius.md,
    padding: spacing.md,
  },
  bannerText: {
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
    lineHeight: 20,
  },
  progressTrack: {
    height: 10,
    borderRadius: radius.full,
    backgroundColor: colors.borderLight,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radius.full,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  kpiCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.md,
    gap: 4,
  },
  kpiLabel: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
  },
  kpiValue: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.xl,
    fontVariant: ['tabular-nums'],
  },
  chipsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingVertical: 2,
  },
  chip: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
  },
  chipActive: {
    backgroundColor: colors.auburn,
    borderColor: colors.auburn,
  },
  chipText: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  chipTextActive: {
    color: colors.white,
  },
  stateBox: {
    padding: spacing.xxl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  stateText: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
  errorText: {
    color: colors.dangerText,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
    textAlign: 'center',
  },
  emptyBox: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  emptyTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
    textAlign: 'center',
  },
  emptyDesc: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
    textAlign: 'center',
  },
  rowItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.md,
    paddingVertical: 3,
  },
  rowLabel: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
  },
  rowValue: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
    flexShrink: 1,
    textAlign: 'right',
  },
});

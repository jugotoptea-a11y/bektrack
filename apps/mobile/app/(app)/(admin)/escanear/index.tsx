import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate, formatTimeRange } from '../../../../src/lib/dates';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PeriodPicker,
  RowItem,
  ScreenScroll,
  SectionTitle,
} from '../../../../src/components/ui';
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminEscanearIndexScreen() {
  const router = useRouter();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);

  const query = useQuery({
    queryKey: ['admin', 'eventos', 'activos', periodo],
    queryFn: async () => (await apiV1.eventosActivos(periodo)).data,
  });

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Escáner QR de asistencia"
        subtitle="Selecciona una reunión activa para abrir la cámara de registro en vivo"
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando reuniones activas..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar los eventos activos.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.eventos.length === 0 ? (
        <EmptyState
          title="Sin reuniones activas"
          description="Crea una reunión en la pestaña Eventos para habilitar el escáner QR."
        />
      ) : (
        query.data.eventos.map((ev) => (
          <Pressable
            key={ev.id}
            onPress={() =>
              router.push(`/(app)/(admin)/escanear/${encodeURIComponent(ev.id)}`)
            }
            accessibilityRole="button"
          >
            <Card>
              <View style={styles.header}>
                <Text style={styles.title}>{ev.nombre}</Text>
                <Badge label={`${ev.escaneosCount} escaneos`} tone="auburn" />
              </View>
              <RowItem label="Fecha" value={formatShortDate(ev.fechaIso)} />
              <RowItem
                label="Horario"
                value={formatTimeRange(ev.horaInicio, ev.horaFin)}
              />
              <RowItem label="Lugar" value={ev.lugar} />
              <RowItem label="Convocados" value={String(ev.convocadosCount)} />
              <ActionButton
                label="Abrir cámara QR"
                onPress={() =>
                  router.push(`/(app)/(admin)/escanear/${encodeURIComponent(ev.id)}`)
                }
                compact
              />
            </Card>
          </Pressable>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.base,
  },
});

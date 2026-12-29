import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatShortDate, formatTimeRange } from '../../../src/lib/dates';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PeriodPicker,
  RowItem,
  ScreenScroll,
  SectionTitle,
} from '../../../src/components/ui';
import { colors, spacing, typography } from '../../../src/theme/tokens';

export default function DependenciaCalendarioScreen() {
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);

  const query = useQuery({
    queryKey: ['dependencia', 'calendario', periodo],
    queryFn: async () => (await apiV1.calendario({ periodo })).data,
  });

  const items = [...(query.data?.items ?? [])].sort((a, b) =>
    a.fechaIso.localeCompare(b.fechaIso),
  );

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Calendario de Staff"
        subtitle="Solo lectura · tus jornadas de apoyo Staff aprobadas"
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando calendario de Staff..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudo cargar el calendario.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : items.length === 0 ? (
        <EmptyState
          title="Sin jornadas aprobadas"
          description="Las jornadas de tus solicitudes Staff aprobadas aparecerán aquí."
        />
      ) : (
        items.map((item) => (
          <Card key={`${item.id}-${item.fechaIso}`}>
            <View style={styles.header}>
              <Text style={styles.title}>{item.titulo}</Text>
              <Badge
                label={item.jornadaOrden ? `Jornada ${item.jornadaOrden}` : 'Staff'}
                tone="gold"
              />
            </View>
            <RowItem label="Fecha" value={formatShortDate(item.fechaIso)} />
            <RowItem
              label="Horario"
              value={formatTimeRange(item.horaInicio, item.horaFin)}
            />
            {item.notas ? <Text style={styles.notes}>{item.notas}</Text> : null}
          </Card>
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
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  notes: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
});

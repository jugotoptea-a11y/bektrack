import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatShortDate, formatTimeRange } from '../../../src/lib/dates';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  FilterChips,
  LoadingState,
  PeriodPicker,
  RowItem,
  ScreenScroll,
  SectionTitle,
} from '../../../src/components/ui';
import { colors, spacing, typography } from '../../../src/theme/tokens';

type FiltroTipo = 'TODOS' | 'EVENTO' | 'STAFF' | 'PROYECTO';

export default function BecarioCalendarioScreen() {
  const router = useRouter();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [filtro, setFiltro] = useState<FiltroTipo>('TODOS');

  const query = useQuery({
    queryKey: ['becario', 'calendario', periodo],
    queryFn: async () => (await apiV1.calendario({ periodo })).data,
  });

  const items = useMemo(() => {
    const raw = query.data?.items ?? [];
    const filtered = filtro === 'TODOS' ? raw : raw.filter((i) => i.tipo === filtro);
    return [...filtered].sort((a, b) => a.fechaIso.localeCompare(b.fechaIso));
  }, [query.data, filtro]);

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Mi calendario"
        subtitle="Reuniones convocadas, turnos Staff aprobados y fechas de proyectos"
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      <FilterChips<FiltroTipo>
        value={filtro}
        onChange={setFiltro}
        options={[
          { value: 'TODOS', label: 'Todos' },
          { value: 'EVENTO', label: 'Reuniones' },
          { value: 'STAFF', label: 'Staff' },
          { value: 'PROYECTO', label: 'Proyectos' },
        ]}
      />

      {query.isLoading ? (
        <LoadingState message="Cargando calendario..." />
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
          title="Sin eventos en este filtro"
          description="No hay actividades registradas para el periodo seleccionado."
        />
      ) : (
        items.map((item) => (
          <Card key={`${item.tipo}-${item.id}-${item.fechaIso}`}>
            <View style={styles.header}>
              <Text
                style={[
                  styles.title,
                  item.estado === 'CANCELADA' ? styles.cancelledTitle : null,
                ]}
              >
                {item.titulo}
              </Text>
              <Badge
                label={
                  item.estado === 'CANCELADA'
                    ? 'Cancelada'
                    : item.tipo === 'EVENTO'
                      ? 'Reunión'
                      : item.tipo === 'STAFF'
                        ? 'Apoyo Staff'
                        : item.subtipo ?? 'Proyecto'
                }
                tone={
                  item.estado === 'CANCELADA'
                    ? 'muted'
                    : item.tipo === 'EVENTO'
                      ? 'auburn'
                      : item.tipo === 'STAFF'
                        ? 'gold'
                        : 'green'
                }
              />
            </View>
            <RowItem label="Fecha" value={formatShortDate(item.fechaIso)} />
            {item.horaInicio || item.horaFin ? (
              <RowItem
                label="Horario"
                value={formatTimeRange(item.horaInicio, item.horaFin)}
              />
            ) : null}
            {item.lugar ? <RowItem label="Lugar" value={item.lugar} /> : null}
            {item.dependencia ? (
              <RowItem label="Dependencia" value={item.dependencia.nombre} />
            ) : null}
            {item.notas ? <Text style={styles.notes}>{item.notas}</Text> : null}
            {item.tipo === 'PROYECTO' && item.proyectoId ? (
              <ActionButton
                label="Abrir proyecto"
                onPress={() =>
                  router.push(`/(app)/(becario)/proyectos/${encodeURIComponent(item.proyectoId!)}`)
                }
                variant="ghost"
                compact
              />
            ) : null}
          </Card>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  title: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  cancelledTitle: {
    textDecorationLine: 'line-through',
    color: colors.muted,
  },
  notes: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
});

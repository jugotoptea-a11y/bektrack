import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatHours, formatShortDate } from '../../../src/lib/dates';
import {
  Badge,
  Card,
  EmptyState,
  ErrorState,
  LoadingState,
  PeriodPicker,
  ProgressBar,
  RowItem,
  ScreenScroll,
  SectionTitle,
} from '../../../src/components/ui';
import { colors, spacing, typography } from '../../../src/theme/tokens';

export default function BecarioHorasScreen() {
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);

  const query = useQuery({
    queryKey: ['becario', 'horas', periodo],
    queryFn: async () => (await apiV1.becarioHoras(periodo)).data,
  });

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Conteo de horas sociales"
        subtitle="Registros cargados directamente por tu dependencia o Directiva OP-A"
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando tus horas sociales..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar tus horas.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : query.data ? (
        <>
          <Card>
            <SectionTitle
              title={`${formatHours(query.data.resumen.horasRegistro)} / ${query.data.resumen.requeridas} horas`}
              subtitle={query.data.periodo?.nombre ?? 'Periodo'}
              right={
                <Badge
                  label={`${query.data.resumen.porcentaje}%`}
                  tone={query.data.resumen.porcentaje >= 100 ? 'green' : 'auburn'}
                />
              }
            />
            <ProgressBar percentage={query.data.resumen.porcentaje} />
          </Card>

          {query.data.registros.length === 0 ? (
            <EmptyState
              title="Sin registros en este periodo"
              description="Cuando tu dependencia registre horas de servicio social aparecerán en esta lista."
            />
          ) : (
            query.data.registros.map((reg) => (
              <Card key={reg.id}>
                <View style={styles.header}>
                  <Text style={styles.dep}>{reg.dependenciaNombre}</Text>
                  <Badge label={`${formatHours(reg.horas)} h`} tone="green" />
                </View>
                <Text style={styles.activity}>{reg.actividad}</Text>
                <RowItem label="Fecha" value={formatShortDate(reg.fechaIso)} />
                {reg.diasSemana ? <RowItem label="Días" value={reg.diasSemana} /> : null}
                {reg.responsable ? (
                  <RowItem label="Responsable" value={reg.responsable} />
                ) : null}
                {reg.calificacion !== null ? (
                  <RowItem label="Valoración" value={`${reg.calificacion} / 5`} />
                ) : null}
                {reg.comentario ? (
                  <Text style={styles.comment}>“{reg.comentario}”</Text>
                ) : null}
              </Card>
            ))
          )}
        </>
      ) : null}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dep: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  activity: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  comment: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
    fontStyle: 'italic',
  },
});

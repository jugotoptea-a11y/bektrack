import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatTimeRange } from '../../../src/lib/dates';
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
import { colors, radius, spacing, typography } from '../../../src/theme/tokens';

export default function BecarioApoyosStaffScreen() {
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);

  const query = useQuery({
    queryKey: ['becario', 'apoyos-staff', periodo],
    queryFn: async () => (await apiV1.becarioApoyosStaff(periodo)).data,
  });

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Mis apoyos Staff"
        subtitle="Jornadas institucionales aprobadas en las que estás asignado"
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando apoyos Staff..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar tus apoyos Staff.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.apoyos.length === 0 ? (
        <EmptyState
          title="Sin apoyos Staff en este periodo"
          description="Cuando Directiva OP-A te asigne a una jornada institucional aparecerá aquí."
        />
      ) : (
        query.data.apoyos.map((apoyo) => (
          <Card key={apoyo.id}>
            <View style={styles.header}>
              <View style={styles.headerText}>
                <Text style={styles.title}>{apoyo.nombreEvento}</Text>
                <Text style={styles.dep}>{apoyo.dependencia.nombre}</Text>
              </View>
              <Badge label={`${apoyo.jornadas.length} jorn.`} tone="gold" />
            </View>
            <Text style={styles.desc}>{apoyo.descripcion}</Text>
            <RowItem label="Responsable" value={apoyo.dependencia.responsable} />
            {apoyo.dependencia.email ? (
              <RowItem label="Correo" value={apoyo.dependencia.email} />
            ) : null}
            {apoyo.observacionAdmin ? (
              <Text style={styles.obs}>Nota OP-A: {apoyo.observacionAdmin}</Text>
            ) : null}

            {apoyo.jornadas.map((j) => (
              <View key={j.id} style={styles.jornadaBox}>
                <View style={styles.jornadaHeader}>
                  <Text style={styles.jornadaTitle}>
                    Jornada {j.orden} · {j.diaSemana} {j.fechaTexto}
                  </Text>
                  <Badge
                    label={j.estoyAsignado ? 'Asignado' : 'Otro turno'}
                    tone={j.estoyAsignado ? 'green' : 'muted'}
                  />
                </View>
                <Text style={styles.jornadaSub}>
                  Horario: {formatTimeRange(j.horaInicio, j.horaFin)} · Cupos:{' '}
                  {j.cantidadRequerida}
                </Text>
                {j.integrantes.length > 0 ? (
                  <View style={styles.team}>
                    <Text style={styles.teamLabel}>Equipo asignado:</Text>
                    {j.integrantes.map((m) => (
                      <Text key={m.id} style={styles.teamMember}>
                        • {m.nombre} {m.esYo ? '(Tú)' : ''} — {m.programa}
                      </Text>
                    ))}
                  </View>
                ) : null}
              </View>
            ))}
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
    gap: spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.base,
  },
  dep: {
    color: colors.auburn,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  desc: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  obs: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
  },
  jornadaBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  jornadaHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  jornadaTitle: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  jornadaSub: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
  },
  team: {
    marginTop: 4,
    gap: 2,
  },
  teamLabel: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  teamMember: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
});

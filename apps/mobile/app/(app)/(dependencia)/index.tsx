import { StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatHours } from '../../../src/lib/dates';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  KpiGrid,
  LoadingState,
  ProgressBar,
  RowItem,
  ScreenScroll,
  SectionTitle,
} from '../../../src/components/ui';
import { colors, spacing, typography } from '../../../src/theme/tokens';

export default function DependenciaInicioScreen() {
  const router = useRouter();

  const query = useQuery({
    queryKey: ['dependencia', 'inicio'],
    queryFn: async () => (await apiV1.dependenciaInicio()).data,
  });

  if (query.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando panel de dependencia..." />
      </ScreenScroll>
    );
  }

  if (query.isError || !query.data) {
    return (
      <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudo cargar el inicio de dependencia.'
          }
          onRetry={() => void query.refetch()}
        />
      </ScreenScroll>
    );
  }

  const data = query.data;

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <Card>
        <SectionTitle
          title={data.dependencia.nombre}
          subtitle={
            data.periodo
              ? `${data.periodo.codigo} · ${data.periodo.nombre}`
              : 'Sin periodo activo'
          }
          right={
            data.dependencia.esInstitucional ? (
              <Badge label="Institucional" tone="gold" />
            ) : undefined
          }
        />
        <RowItem label="Responsable" value={data.dependencia.responsable} />
        {data.dependencia.email ? (
          <RowItem label="Correo" value={data.dependencia.email} />
        ) : null}
      </Card>

      <KpiGrid
        items={[
          { label: 'Becarios asignados', value: data.kpis.becariosAsignados, accent: 'auburn' },
          {
            label: 'Horas registradas',
            value: `${formatHours(data.kpis.horasRegistradas)} h`,
            accent: 'green',
          },
          { label: 'Solicitudes Staff', value: data.kpis.solicitudesStaff },
          {
            label: 'Valoraciones pend.',
            value: data.kpis.valoracionesPendientes,
            accent: data.kpis.valoracionesPendientes > 0 ? 'auburn' : undefined,
          },
        ]}
      />

      {data.kpis.valoracionesPendientes > 0 ? (
        <Card style={styles.pendingCard}>
          <Text style={styles.pendingTitle}>Tienes valoraciones Staff pendientes</Text>
          <Text style={styles.pendingDesc}>
            Evalúa el desempeño (1–5) de los becarios en tus jornadas finalizadas.
          </Text>
          <ActionButton
            label="Ir a Solicitudes Staff"
            onPress={() => router.push('/(app)/(dependencia)/solicitudes-staff')}
            compact
          />
        </Card>
      ) : null}

      <View style={styles.quickRow}>
        <ActionButton
          label="Registrar horas"
          onPress={() => router.push('/(app)/(dependencia)/registro-horas')}
          style={styles.quickBtn}
        />
        <ActionButton
          label="Solicitar Staff"
          onPress={() => router.push('/(app)/(dependencia)/solicitudes-staff')}
          variant="secondary"
          style={styles.quickBtn}
        />
      </View>

      <Card>
        <SectionTitle title={`Becarios asignados (${data.becariosAsignados.length})`} />
        {data.becariosAsignados.length === 0 ? (
          <EmptyState
            title="Sin becarios asignados"
            description="Directiva OP-A aún no ha vinculado becarios de Servicio Social a esta dependencia."
          />
        ) : (
          data.becariosAsignados.map((b) => {
            const pct = Math.min(
              100,
              Math.round((b.horasRegistradasPeriodo / Math.max(1, b.horasRequeridas)) * 100),
            );
            return (
              <View key={b.id} style={styles.becarioRow}>
                <View style={styles.becarioTop}>
                  <View style={styles.becarioInfo}>
                    <Text style={styles.becarioName}>{b.nombre}</Text>
                    <Text style={styles.becarioSub}>
                      {b.documento} · {b.programa}
                    </Text>
                  </View>
                  <Badge
                    label={`${formatHours(b.horasRegistradasPeriodo)} / ${b.horasRequeridas} h`}
                    tone={pct >= 100 ? 'green' : 'neutral'}
                  />
                </View>
                <ProgressBar percentage={pct} />
              </View>
            );
          })
        )}
      </Card>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  pendingCard: {
    borderColor: colors.auburn,
    backgroundColor: '#fff8f8',
  },
  pendingTitle: {
    color: colors.auburn,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  pendingDesc: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  quickRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  quickBtn: {
    flex: 1,
  },
  becarioRow: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  becarioTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  becarioInfo: {
    flex: 1,
    gap: 2,
  },
  becarioName: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
  },
  becarioSub: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
});

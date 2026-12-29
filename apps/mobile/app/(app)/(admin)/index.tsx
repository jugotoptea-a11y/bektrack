import { StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatHours } from '../../../src/lib/dates';
import {
  ActionButton,
  Badge,
  Card,
  ErrorState,
  KpiGrid,
  LoadingState,
  ScreenScroll,
  SectionTitle,
} from '../../../src/components/ui';
import { spacing } from '../../../src/theme/tokens';

export default function AdminInicioScreen() {
  const router = useRouter();

  const query = useQuery({
    queryKey: ['admin', 'inicio'],
    queryFn: async () => (await apiV1.adminInicio()).data,
  });

  if (query.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando panel de Directiva OP-A..." />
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
              : 'No se pudo cargar el panel administrativo.'
          }
          onRetry={() => void query.refetch()}
        />
      </ScreenScroll>
    );
  }

  const { periodo, kpis } = query.data;

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <Card>
        <SectionTitle
          title="Directiva OP-A"
          subtitle={
            periodo
              ? `Periodo activo: ${periodo.codigo} · ${periodo.nombre}`
              : 'Sin periodo académico activo'
          }
          right={<Badge label="ADMIN" tone="auburn" />}
        />
      </Card>

      <KpiGrid
        items={[
          { label: 'Becarios activos', value: kpis.becariosActivos, accent: 'auburn' },
          {
            label: 'Staff pendientes',
            value: kpis.solicitudesStaffPendientes,
            accent: kpis.solicitudesStaffPendientes > 0 ? 'auburn' : 'green',
          },
          {
            label: 'Horas acumuladas',
            value: `${formatHours(kpis.horasSocialesAcumuladas)} h`,
            accent: 'green',
          },
          { label: 'Tareas pendientes', value: kpis.tareasPendientes },
          { label: 'Eventos activos', value: kpis.eventosActivos },
          {
            label: 'Excusas pend.',
            value: kpis.excusasPendientes,
            accent: kpis.excusasPendientes > 0 ? 'auburn' : undefined,
          },
          { label: 'Proyectos activos', value: kpis.proyectosActivos, accent: 'green' },
        ]}
      />

      <Card>
        <SectionTitle title="Accesos rápidos" subtitle="Operación diaria de campo" />
        <View style={styles.grid}>
          <ActionButton
            label="Escáner QR"
            onPress={() => router.push('/(app)/(admin)/escanear')}
            style={styles.btn}
          />
          <ActionButton
            label="Solicitudes Staff"
            onPress={() => router.push('/(app)/(admin)/staff')}
            variant="secondary"
            style={styles.btn}
          />
          <ActionButton
            label="Disciplina"
            onPress={() => router.push('/(app)/(admin)/disciplina')}
            variant="secondary"
            style={styles.btn}
          />
          <ActionButton
            label="Proyectos"
            onPress={() => router.push('/(app)/(admin)/proyectos')}
            variant="secondary"
            style={styles.btn}
          />
          <ActionButton
            label="CRM Becarios"
            onPress={() => router.push('/(app)/(admin)/crm')}
            variant="secondary"
            style={styles.btn}
          />
          <ActionButton
            label="Métricas"
            onPress={() => router.push('/(app)/(admin)/metricas')}
            variant="secondary"
            style={styles.btn}
          />
        </View>
      </Card>
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  btn: {
    width: '48%',
  },
});

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatHours } from '../../../../src/lib/dates';
import {
  Card,
  ErrorState,
  KpiGrid,
  LoadingState,
  PeriodPicker,
  RowItem,
  ScreenScroll,
  SectionTitle,
} from '../../../../src/components/ui';

export default function AdminMetricasScreen() {
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);

  const query = useQuery({
    queryKey: ['admin', 'metricas', periodo],
    queryFn: async () => (await apiV1.metricas(periodo)).data,
  });

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Métricas globales"
        subtitle="Indicadores consolidados del programa Opción Atlántico"
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Calculando métricas..." />
      ) : query.isError || !query.data ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar las métricas.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : (
        <>
          <KpiGrid
            items={[
              { label: 'Becarios activos', value: query.data.becariosActivos, accent: 'green' },
              { label: 'Desvinculados', value: query.data.becariosInactivos },
              {
                label: 'Horas sociales',
                value: `${formatHours(query.data.totalHoras)} h`,
                accent: 'auburn',
              },
              { label: 'Registros horas', value: query.data.registrosHorasCount },
              { label: 'Dependencias activas', value: query.data.dependenciasActivas },
              {
                label: 'Staff pendientes',
                value: query.data.solicitudesPendientes,
                accent: query.data.solicitudesPendientes > 0 ? 'auburn' : undefined,
              },
              { label: 'Staff aprobadas', value: query.data.solicitudesAprobadas, accent: 'green' },
              { label: 'Turnos asignados', value: query.data.apoyosStaffAsignados },
            ]}
          />

          <Card>
            <SectionTitle title="Evaluación Staff y operación" />
            <RowItem
              label="Promedio evaluación Staff"
              value={
                query.data.promedioEvaluacionStaff !== null
                  ? `${query.data.promedioEvaluacionStaff.toFixed(2)} / 5 (${query.data.evaluacionesStaffCount} eval.)`
                  : 'Sin evaluaciones aún'
              }
            />
            <RowItem label="Reuniones registradas" value={String(query.data.eventosTotal)} />
            <RowItem
              label="Tareas internas pendientes"
              value={String(query.data.tareasPendientes)}
            />
          </Card>

          <Card>
            <SectionTitle title="Seguimiento de proyectos" />
            <RowItem label="Proyectos activos" value={String(query.data.proyectosActivos)} />
            <RowItem label="Etapas en revisión" value={String(query.data.etapasRevision)} />
            <RowItem
              label="Tareas de proyecto vencidas"
              value={String(query.data.tareasVencidas)}
            />
          </Card>
        </>
      )}
    </ScreenScroll>
  );
}

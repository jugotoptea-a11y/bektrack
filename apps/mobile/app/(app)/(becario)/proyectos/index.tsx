import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ETIQUETA_ESTADO_PROYECTO } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate } from '../../../../src/lib/dates';
import { downloadAndShareExcel } from '../../../../src/lib/share-export';
import {
  ActionButton,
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
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function BecarioProyectosScreen() {
  const router = useRouter();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [exporting, setExporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const query = useQuery({
    queryKey: ['becario', 'proyectos', periodo],
    queryFn: async () => (await apiV1.proyectos(periodo)).data,
  });

  async function handleExport() {
    setErrorMsg(null);
    setExporting(true);
    try {
      const code = periodo ?? query.data?.periodo?.codigo;
      const path = code
        ? `/api/v1/exportar/proyectos?periodo=${encodeURIComponent(code)}`
        : '/api/v1/exportar/proyectos';
      await downloadAndShareExcel({
        path,
        filename: `mis-proyectos-${code ?? 'actual'}.xlsx`,
        dialogTitle: 'Compartir mis proyectos (Excel)',
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo exportar.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Mis proyectos"
        subtitle="Proyectos activos donde participas"
        right={
          <ActionButton
            label="Excel"
            onPress={() => void handleExport()}
            variant="secondary"
            compact
            loading={exporting}
          />
        }
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {errorMsg ? <StatusBanner tone="error" message={errorMsg} /> : null}

      {query.isLoading ? (
        <LoadingState message="Cargando proyectos..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar los proyectos.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.proyectos.length === 0 ? (
        <EmptyState
          title="No tienes proyectos activos"
          description="Cuando Directiva OP-A te vincule a un proyecto aparecerá aquí."
        />
      ) : (
        query.data.proyectos.map((p) => (
          <Pressable
            key={p.id}
            onPress={() =>
              router.push(`/(app)/(becario)/proyectos/${encodeURIComponent(p.id)}`)
            }
            accessibilityRole="button"
          >
            <Card>
              <View style={styles.header}>
                <Text style={styles.title}>{p.nombre}</Text>
                <Badge
                  label={ETIQUETA_ESTADO_PROYECTO[p.estado]}
                  tone={p.estado === 'FINALIZADO' ? 'green' : 'auburn'}
                />
              </View>
              <ProgressBar percentage={p.progresoOficial} />
              <RowItem label="Progreso oficial" value={`${p.progresoOficial}%`} />
              <RowItem
                label="Fechas"
                value={`${formatShortDate(p.fechaInicioIso)} → ${formatShortDate(p.fechaFinIso)}`}
              />
              <View style={styles.metaRow}>
                <Badge label={`${p.conteos.etapas} etapas`} tone="neutral" />
                <Badge label={`${p.conteos.miembros} integrantes`} tone="neutral" />
                {p.enRevision > 0 ? (
                  <Badge label={`${p.enRevision} en revisión`} tone="gold" />
                ) : null}
                {p.rechazadas > 0 ? (
                  <Badge label={`${p.rechazadas} rechazadas`} tone="auburn" />
                ) : null}
              </View>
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
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
});

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ETIQUETA_ESTADO_PROYECTO } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate, todayBogotaYmd } from '../../../../src/lib/dates';
import { downloadAndShareExcel } from '../../../../src/lib/share-export';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FilterChips,
  LoadingState,
  PeriodPicker,
  ProgressBar,
  RowItem,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, spacing, typography } from '../../../../src/theme/tokens';

type TabProy = 'PROYECTOS' | 'CARGA';

export default function AdminProyectosIndexScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<TabProy>('PROYECTOS');
  const [showCreate, setShowCreate] = useState(false);

  const [nombre, setNombre] = useState('');
  const [fechaInicio, setFechaInicio] = useState(() => todayBogotaYmd());
  const [fechaFin, setFechaFin] = useState(() => todayBogotaYmd());
  const [objetivo, setObjetivo] = useState('');
  const [alcance, setAlcance] = useState('');
  const [creating, setCreating] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const proyQuery = useQuery({
    queryKey: ['admin', 'proyectos', periodo],
    queryFn: async () => (await apiV1.proyectos(periodo)).data,
  });

  const cargaQuery = useQuery({
    queryKey: ['admin', 'proyectos', 'carga', periodo],
    queryFn: async () => (await apiV1.proyectosCarga(periodo)).data,
    enabled: tab === 'CARGA',
  });

  async function handleCreate() {
    setBanner(null);
    setCreating(true);
    try {
      const res = await apiV1.crearProyecto({
        nombre: nombre.trim(),
        fechaInicio: fechaInicio.trim(),
        fechaFin: fechaFin.trim(),
        objetivo: objetivo.trim(),
        alcance: alcance.trim(),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setNombre('');
      setObjetivo('');
      setAlcance('');
      setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'proyectos'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo crear el proyecto.',
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleExport() {
    setBanner(null);
    setExporting(true);
    try {
      const code = periodo ?? proyQuery.data?.periodo?.codigo;
      const path = code
        ? `/api/v1/exportar/proyectos?periodo=${encodeURIComponent(code)}`
        : '/api/v1/exportar/proyectos';
      await downloadAndShareExcel({
        path,
        filename: `proyectos-${code ?? 'actual'}.xlsx`,
        dialogTitle: 'Compartir proyectos (Excel)',
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo exportar Excel.',
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <ScreenScroll
      refreshing={proyQuery.isFetching || cargaQuery.isFetching}
      onRefresh={() => {
        void proyQuery.refetch();
        if (tab === 'CARGA') void cargaQuery.refetch();
      }}
    >
      <SectionTitle
        title="Proyectos (Admin)"
        subtitle="Planificación, revisión de entregables y carga por becario"
        right={
          <View style={styles.topBtns}>
            <ActionButton
              label="Excel"
              onPress={() => void handleExport()}
              variant="secondary"
              compact
              loading={exporting}
            />
            <ActionButton
              label={showCreate ? 'Cerrar' : 'Nuevo'}
              onPress={() => setShowCreate((v) => !v)}
              compact
            />
          </View>
        }
      />

      {proyQuery.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={proyQuery.data.periodosVisibles}
          selectedCode={periodo ?? proyQuery.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      <FilterChips<TabProy>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'PROYECTOS', label: 'Proyectos' },
          { value: 'CARGA', label: 'Carga por becario' },
        ]}
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {showCreate ? (
        <Card>
          <SectionTitle title="Crear proyecto (4 etapas plantilla)" />
          <Field label="Nombre" value={nombre} onChangeText={setNombre} />
          <Field label="Fecha inicio (YYYY-MM-DD)" value={fechaInicio} onChangeText={setFechaInicio} />
          <Field label="Fecha fin (YYYY-MM-DD)" value={fechaFin} onChangeText={setFechaFin} />
          <Field label="Objetivo" value={objetivo} onChangeText={setObjetivo} multiline />
          <Field label="Alcance" value={alcance} onChangeText={setAlcance} multiline />
          <ActionButton
            label="Crear proyecto"
            onPress={() => void handleCreate()}
            loading={creating}
          />
        </Card>
      ) : null}

      {tab === 'PROYECTOS' ? (
        proyQuery.isLoading ? (
          <LoadingState message="Cargando proyectos..." />
        ) : proyQuery.isError ? (
          <ErrorState
            message={
              proyQuery.error instanceof ApiClientError
                ? proyQuery.error.message
                : 'No se pudieron cargar los proyectos.'
            }
            onRetry={() => void proyQuery.refetch()}
          />
        ) : !proyQuery.data || proyQuery.data.proyectos.length === 0 ? (
          <EmptyState title="Sin proyectos en este periodo" />
        ) : (
          proyQuery.data.proyectos.map((p) => (
            <Pressable
              key={p.id}
              onPress={() =>
                router.push(`/(app)/(admin)/proyectos/${encodeURIComponent(p.id)}`)
              }
              accessibilityRole="button"
            >
              <Card>
                <View style={styles.header}>
                  <Text style={styles.title}>{p.nombre}</Text>
                  <Badge
                    label={p.archivado ? 'Archivado' : ETIQUETA_ESTADO_PROYECTO[p.estado]}
                    tone={
                      p.archivado
                        ? 'muted'
                        : p.estado === 'FINALIZADO'
                          ? 'green'
                          : 'auburn'
                    }
                  />
                </View>
                <ProgressBar percentage={p.progresoOficial} />
                <RowItem
                  label="Fechas"
                  value={`${formatShortDate(p.fechaInicioIso)} → ${formatShortDate(p.fechaFinIso)}`}
                />
                <RowItem
                  label="Avance / Revisión / Rechazadas"
                  value={`${p.progresoOficial}% · ${p.enRevision} · ${p.rechazadas}`}
                />
              </Card>
            </Pressable>
          ))
        )
      ) : cargaQuery.isLoading ? (
        <LoadingState message="Calculando carga por becario..." />
      ) : cargaQuery.isError ? (
        <ErrorState
          message={
            cargaQuery.error instanceof ApiClientError
              ? cargaQuery.error.message
              : 'No se pudo cargar la vista de carga.'
          }
          onRetry={() => void cargaQuery.refetch()}
        />
      ) : !cargaQuery.data || cargaQuery.data.becarios.length === 0 ? (
        <EmptyState title="Sin becarios con proyectos en este periodo" />
      ) : (
        cargaQuery.data.becarios.map((b) => (
          <Card key={b.becarioId}>
            <View style={styles.header}>
              <Text style={styles.title}>{b.nombre}</Text>
              <Badge label={`${b.proyectosActivos} proy.`} tone="auburn" />
            </View>
            <RowItem label="Documento" value={b.documento} />
            <RowItem label="Programa" value={b.programa} />
            <RowItem
              label="Tareas pendientes / vencidas"
              value={`${b.tareasPendientes} / ${b.tareasVencidas}`}
            />
          </Card>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  topBtns: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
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

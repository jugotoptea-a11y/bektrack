import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate, formatTimeRange } from '../../../../src/lib/dates';
import { downloadAndShareExcel } from '../../../../src/lib/share-export';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  KpiGrid,
  LoadingState,
  RowItem,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminEventoDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'evento', id],
    queryFn: async () => (await apiV1.eventoDetalle(id)).data,
    enabled: Boolean(id),
  });

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'evento', id] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'eventos'] });
  }

  async function handleCerrarAsistencia() {
    if (!id) return;
    setBanner(null);
    setBusy('cerrar');
    try {
      const res = await apiV1.cerrarAsistenciaEvento(id);
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refreshAll();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo cerrar la asistencia.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleCancelarOEliminar() {
    if (!id) return;
    setBanner(null);
    setBusy('eliminar');
    try {
      const res = await apiV1.eliminarEvento(id);
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refreshAll();
      if (!res.data.cancelado) {
        router.back();
      }
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo cancelar o eliminar el evento.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleReactivar() {
    if (!query.data) return;
    const ev = query.data.evento;
    setBanner(null);
    setBusy('reactivar');
    try {
      const res = await apiV1.editarEvento(ev.id, {
        accion: 'REACTIVAR',
        nombre: ev.nombre,
        fecha: ev.fechaIso,
        horaInicio: ev.horaInicio,
        horaFin: ev.horaFin,
        lugar: ev.lugar,
        notas: ev.notas,
        tipoConvocatoria: 'GENERAL',
        filtroValor: '',
        becariosManuales: [],
        actualizarConvocados: false,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refreshAll();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo reactivar el evento.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleExport() {
    if (!id) return;
    setBanner(null);
    setBusy('excel');
    try {
      await downloadAndShareExcel({
        path: `/api/v1/exportar/eventos/${encodeURIComponent(id)}`,
        filename: `evento-${id}.xlsx`,
        dialogTitle: 'Compartir reporte de asistencia',
      });
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo exportar Excel.',
      });
    } finally {
      setBusy(null);
    }
  }

  if (query.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando detalle de reunión..." />
      </ScreenScroll>
    );
  }

  if (query.isError || !query.data) {
    return (
      <ScreenScroll>
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudo cargar el evento.'
          }
          onRetry={() => void query.refetch()}
        />
      </ScreenScroll>
    );
  }

  const { evento, conteo, filas } = query.data;

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <Card>
        <View style={styles.header}>
          <Text style={styles.title}>{evento.nombre}</Text>
          <Badge
            label={evento.estado === 'CANCELADA' ? 'Cancelada' : 'Activa'}
            tone={evento.estado === 'CANCELADA' ? 'muted' : 'green'}
          />
        </View>
        <RowItem label="Fecha" value={formatShortDate(evento.fechaIso)} />
        <RowItem
          label="Horario"
          value={formatTimeRange(evento.horaInicio, evento.horaFin)}
        />
        <RowItem label="Lugar" value={evento.lugar} />
        {evento.criterioConvocatoria ? (
          <RowItem label="Convocatoria" value={evento.criterioConvocatoria} />
        ) : null}

        <View style={styles.actionsRow}>
          {evento.estado === 'ACTIVA' ? (
            <>
              <ActionButton
                label="Abrir escáner QR"
                onPress={() =>
                  router.push(`/(app)/(admin)/escanear/${encodeURIComponent(evento.id)}`)
                }
                compact
              />
              <ActionButton
                label="Cerrar asistencia"
                onPress={() => void handleCerrarAsistencia()}
                variant="secondary"
                compact
                loading={busy === 'cerrar'}
              />
              <ActionButton
                label="Cancelar / Eliminar"
                onPress={() => void handleCancelarOEliminar()}
                variant="danger"
                compact
                loading={busy === 'eliminar'}
              />
            </>
          ) : (
            <ActionButton
              label="Reactivar reunión"
              onPress={() => void handleReactivar()}
              compact
              loading={busy === 'reactivar'}
            />
          )}
          <ActionButton
            label="Exportar Excel"
            onPress={() => void handleExport()}
            variant="secondary"
            compact
            loading={busy === 'excel'}
          />
        </View>
      </Card>

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <KpiGrid
        items={[
          { label: 'Completa', value: conteo.completa, accent: 'green' },
          { label: 'Parcial', value: conteo.parcial, accent: 'gold' },
          { label: 'Ausente', value: conteo.ausente, accent: 'auburn' },
          { label: 'Total', value: conteo.total },
        ]}
      />

      <Card>
        <SectionTitle title={`Listado de asistencia (${filas.length})`} />
        {filas.length === 0 ? (
          <EmptyState title="Sin becarios convocados" />
        ) : (
          filas.map((f) => (
            <View key={f.becarioId} style={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.name}>{f.nombre}</Text>
                <Text style={styles.sub}>
                  {f.documento} · {f.programa}
                </Text>
              </View>
              <Badge
                label={f.estado}
                tone={
                  f.estado === 'COMPLETA'
                    ? 'green'
                    : f.estado === 'PARCIAL'
                      ? 'gold'
                      : 'auburn'
                }
              />
            </View>
          ))
        )}
      </Card>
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
    fontSize: typography.size.lg,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
  },
  sub: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
});

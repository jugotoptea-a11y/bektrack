import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import * as Haptics from 'expo-haptics';
import type { TipoEscaneo } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate, formatTimeRange } from '../../../../src/lib/dates';
import {
  isPusherConfigured,
  subscribeEventScannerRealtime,
} from '../../../../src/lib/pusher-client';
import { downloadAndShareExcel } from '../../../../src/lib/share-export';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  FilterChips,
  KpiGrid,
  LoadingState,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, radius, spacing, typography } from '../../../../src/theme/tokens';

const SCAN_COOLDOWN_MS = 2_500;

export default function AdminEscanearEventoScreen() {
  const { eventoId } = useLocalSearchParams<{ eventoId: string }>();
  const queryClient = useQueryClient();
  const [permission, requestPermission] = useCameraPermissions();
  const [tipo, setTipo] = useState<TipoEscaneo>('INICIO');
  const [cameraActive, setCameraActive] = useState(true);
  const [isFocused, setIsFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [feedback, setFeedback] = useState<{
    tone: 'ok' | 'warning' | 'error';
    text: string;
  } | null>(null);
  const [exporting, setExporting] = useState(false);

  const lastScanRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const processingRef = useRef(false);

  const detailQuery = useQuery({
    queryKey: ['admin', 'evento', eventoId],
    queryFn: async () => (await apiV1.eventoDetalle(eventoId)).data,
    enabled: Boolean(eventoId),
    refetchInterval: isFocused && appActive && !realtimeConnected ? 8_000 : false,
  });

  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
    });
    return () => sub.remove();
  }, []);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => {
        setIsFocused(false);
      };
    }, []),
  );

  // Pusher Sandbox estrictamente acotado a foco + AppState === 'active' (SDD §10.3)
  useEffect(() => {
    if (!eventoId || !isFocused || !appActive) {
      setRealtimeConnected(false);
      return;
    }

    const sub = subscribeEventScannerRealtime({
      eventoId,
      onScanEvent: () => {
        void queryClient.invalidateQueries({ queryKey: ['admin', 'evento', eventoId] });
      },
      onStateChange: setRealtimeConnected,
    });

    return () => {
      sub.disconnect();
    };
  }, [eventoId, isFocused, appActive, queryClient]);

  async function handleBarcodeScanned(result: BarcodeScanningResult) {
    if (!eventoId || !result.data || processingRef.current) return;
    const token = result.data.trim();
    const now = Date.now();
    if (
      token === lastScanRef.current.token &&
      now - lastScanRef.current.at < SCAN_COOLDOWN_MS
    ) {
      return;
    }

    lastScanRef.current = { token, at: now };
    processingRef.current = true;

    try {
      const res = await apiV1.escanearQr({ eventoId, token, tipo });
      const data = res.data;
      if (data.estado === 'ok') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        setFeedback({
          tone: 'ok',
          text: `${tipo} registrado: ${data.nombre} (${data.documento})`,
        });
        await queryClient.invalidateQueries({ queryKey: ['admin', 'evento', eventoId] });
      } else if (data.estado === 'duplicado') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        setFeedback({ tone: 'warning', text: data.mensaje });
      } else {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        setFeedback({ tone: 'error', text: data.mensaje });
      }
    } catch (err) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setFeedback({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo procesar el código QR.',
      });
    } finally {
      setTimeout(() => {
        processingRef.current = false;
      }, 900);
    }
  }

  async function handleExport() {
    if (!eventoId) return;
    setExporting(true);
    try {
      await downloadAndShareExcel({
        path: `/api/v1/exportar/eventos/${encodeURIComponent(eventoId)}`,
        filename: `asistencia-${eventoId}.xlsx`,
        dialogTitle: 'Compartir asistencia (Excel)',
      });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo exportar la asistencia.',
      });
    } finally {
      setExporting(false);
    }
  }

  if (detailQuery.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando reunión y cámara QR..." />
      </ScreenScroll>
    );
  }

  if (detailQuery.isError || !detailQuery.data) {
    return (
      <ScreenScroll>
        <ErrorState
          message={
            detailQuery.error instanceof ApiClientError
              ? detailQuery.error.message
              : 'No se pudo cargar el evento.'
          }
          onRetry={() => void detailQuery.refetch()}
        />
      </ScreenScroll>
    );
  }

  const { evento, conteo, filas } = detailQuery.data;

  return (
    <ScreenScroll
      refreshing={detailQuery.isFetching}
      onRefresh={() => void detailQuery.refetch()}
    >
      <Card>
        <SectionTitle
          title={evento.nombre}
          subtitle={`${formatShortDate(evento.fechaIso)} · ${formatTimeRange(evento.horaInicio, evento.horaFin)} · ${evento.lugar}`}
          right={
            <Badge
              label={
                realtimeConnected
                  ? 'En vivo'
                  : isPusherConfigured()
                    ? 'Reconectando'
                    : 'Auto 8s'
              }
              tone={realtimeConnected ? 'green' : 'gold'}
            />
          }
        />

        <FilterChips<TipoEscaneo>
          value={tipo}
          onChange={setTipo}
          options={[
            { value: 'INICIO', label: 'Modo INICIO' },
            { value: 'FIN', label: 'Modo FIN' },
          ]}
        />

        {evento.estado !== 'ACTIVA' ? (
          <StatusBanner
            tone="warning"
            message="Esta reunión está cancelada; no admite nuevos escaneos QR."
          />
        ) : !permission ? (
          <LoadingState message="Verificando permiso de cámara..." />
        ) : !permission.granted ? (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionText}>
              BecaTrack necesita acceso a la cámara para escanear códigos QR de asistencia.
            </Text>
            <ActionButton
              label="Conceder permiso de cámara"
              onPress={() => void requestPermission()}
            />
          </View>
        ) : (
          <View style={styles.cameraContainer}>
            {cameraActive && isFocused && appActive ? (
              <CameraView
                style={styles.camera}
                facing="back"
                barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
                onBarcodeScanned={(res) => void handleBarcodeScanned(res)}
              />
            ) : (
              <View style={styles.cameraPaused}>
                <Text style={styles.permissionText}>Cámara en pausa</Text>
              </View>
            )}
            <ActionButton
              label={cameraActive ? 'Pausar cámara' : 'Reanudar cámara'}
              onPress={() => setCameraActive((v) => !v)}
              variant="secondary"
              compact
            />
          </View>
        )}

        {feedback ? <StatusBanner tone={feedback.tone} message={feedback.text} /> : null}
      </Card>

      <KpiGrid
        items={[
          { label: 'Completa', value: conteo.completa, accent: 'green' },
          { label: 'Parcial', value: conteo.parcial, accent: 'gold' },
          { label: 'Ausente', value: conteo.ausente, accent: 'auburn' },
          { label: 'Total', value: conteo.total },
        ]}
      />

      <Card>
        <SectionTitle
          title={`Asistencia (${filas.length})`}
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
        {filas.length === 0 ? (
          <EmptyState title="Sin becarios convocados" />
        ) : (
          filas.map((f) => (
            <View key={f.becarioId} style={styles.row}>
              <View style={styles.rowInfo}>
                <Text style={styles.rowName}>{f.nombre}</Text>
                <Text style={styles.rowSub}>
                  {f.documento} · {f.programa}
                </Text>
              </View>
              <Badge
                label={
                  f.estado === 'COMPLETA'
                    ? 'Completa'
                    : f.estado === 'PARCIAL'
                      ? 'Parcial'
                      : 'Ausente'
                }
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
  permissionBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.md,
    alignItems: 'center',
  },
  permissionText: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
    textAlign: 'center',
  },
  cameraContainer: {
    gap: spacing.sm,
  },
  camera: {
    height: 260,
    borderRadius: radius.lg,
    overflow: 'hidden',
  },
  cameraPaused: {
    height: 120,
    borderRadius: radius.lg,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
  },
  rowInfo: {
    flex: 1,
    gap: 2,
  },
  rowName: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
  },
  rowSub: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
});

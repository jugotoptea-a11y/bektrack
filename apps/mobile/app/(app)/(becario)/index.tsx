import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import QRCode from 'react-native-qrcode-svg';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatHours, formatShortDate, formatTimeRange } from '../../../src/lib/dates';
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
import { colors, radius, spacing, typography } from '../../../src/theme/tokens';

function MiQrDinamicoCard() {
  const { width } = useWindowDimensions();
  const [clockOffsetMs, setClockOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const qrQuery = useQuery({
    queryKey: ['becario', 'qr-lote'],
    queryFn: async () => {
      const res = await apiV1.qrLote();
      setClockOffsetMs(res.data.serverEpochMs - Date.now());
      return res.data;
    },
    refetchInterval: 180_000,
    staleTime: 60_000,
  });

  useEffect(() => {
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => clearInterval(interval);
  }, []);

  const serverNow = nowMs + clockOffsetMs;

  const activeToken = useMemo(() => {
    const tokens = qrQuery.data?.tokens ?? [];
    const current = tokens.find((t) => serverNow >= t.nbfMs && serverNow < t.expMs);
    return current ?? tokens[tokens.length - 1] ?? null;
  }, [qrQuery.data, serverNow]);

  const secondsLeft = activeToken
    ? Math.max(0, Math.ceil((activeToken.expMs - serverNow) / 1000))
    : 0;

  useEffect(() => {
    if (!qrQuery.data || qrQuery.isFetching) return;
    const last = qrQuery.data.tokens[qrQuery.data.tokens.length - 1];
    if (last && serverNow >= last.expMs - 15_000) {
      void qrQuery.refetch();
    }
  }, [qrQuery, serverNow]);

  const qrSize = Math.min(220, Math.max(170, width - 120));

  return (
    <Card style={styles.qrCard}>
      <SectionTitle
        title="Mi código QR dinámico"
        subtitle="Muéstralo a Directiva OP-A al iniciar y finalizar cada reunión"
        right={<Badge label={activeToken ? `${secondsLeft} s` : '—'} tone="auburn" />}
      />

      {qrQuery.isLoading ? (
        <LoadingState message="Generando lote QR seguro..." />
      ) : qrQuery.isError ? (
        <ErrorState
          message={
            qrQuery.error instanceof ApiClientError
              ? qrQuery.error.message
              : 'No se pudo generar tu código QR.'
          }
          onRetry={() => void qrQuery.refetch()}
        />
      ) : activeToken ? (
        <View style={styles.qrWrapper}>
          <View style={styles.qrFrame}>
            <QRCode
              value={activeToken.token}
              size={qrSize}
              color={colors.foreground}
              backgroundColor={colors.white}
            />
          </View>
          <Text style={styles.qrCaption}>
            Rotación automática con firma HMAC-SHA256 · Renueva cada 30 s
          </Text>
          <ActionButton
            label="Renovar lote QR ahora"
            onPress={() => void qrQuery.refetch()}
            variant="secondary"
            compact
            loading={qrQuery.isFetching}
          />
        </View>
      ) : (
        <EmptyState title="Sin token QR disponible" />
      )}
    </Card>
  );
}

export default function BecarioInicioScreen() {
  const router = useRouter();
  const inicioQuery = useQuery({
    queryKey: ['becario', 'inicio'],
    queryFn: async () => (await apiV1.becarioInicio()).data,
  });

  const handleRefresh = useCallback(() => {
    void inicioQuery.refetch();
  }, [inicioQuery]);

  if (inicioQuery.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando tu panel de becario..." />
      </ScreenScroll>
    );
  }

  if (inicioQuery.isError || !inicioQuery.data) {
    return (
      <ScreenScroll refreshing={inicioQuery.isFetching} onRefresh={handleRefresh}>
        <ErrorState
          message={
            inicioQuery.error instanceof ApiClientError
              ? inicioQuery.error.message
              : 'No se pudo cargar el inicio.'
          }
          onRetry={handleRefresh}
        />
      </ScreenScroll>
    );
  }

  const data = inicioQuery.data;

  return (
    <ScreenScroll refreshing={inicioQuery.isFetching} onRefresh={handleRefresh}>
      <MiQrDinamicoCard />

      <Card>
        <SectionTitle
          title="Mi avance de Servicio Social"
          subtitle={
            data.periodo
              ? `${data.periodo.codigo} · ${data.periodo.nombre}`
              : 'Sin periodo activo'
          }
          right={
            <Badge
              label={`${data.resumenHoras.porcentaje}%`}
              tone={data.resumenHoras.porcentaje >= 100 ? 'green' : 'auburn'}
            />
          }
        />
        <ProgressBar percentage={data.resumenHoras.porcentaje} />
        <RowItem
          label="Horas acumuladas"
          value={`${formatHours(data.resumenHoras.horasRegistro)} / ${data.resumenHoras.requeridas} h`}
        />
        <RowItem
          label="Dependencia asignada"
          value={data.becario.dependenciaActiva ?? 'Sin asignación activa'}
        />
        <RowItem
          label="Programa"
          value={`${data.becario.programa}${data.becario.semestre ? ` · Sem. ${data.becario.semestre}` : ''}`}
        />
      </Card>

      <KpiGrid
        items={[
          { label: 'Apoyos Staff', value: data.resumenHoras.cantidadStaff, accent: 'auburn' },
          { label: 'Proyectos activos', value: data.proyectosActivosCount, accent: 'green' },
          {
            label: 'Llamados vigentes',
            value: data.disciplinaResumen.llamadosVigentes,
            accent: data.disciplinaResumen.llamadosVigentes > 0 ? 'auburn' : undefined,
          },
          {
            label: 'Actas por firmar',
            value: data.disciplinaResumen.actasPendientesFirma,
            accent: data.disciplinaResumen.actasPendientesFirma > 0 ? 'auburn' : undefined,
          },
        ]}
      />

      {data.disciplinaResumen.actasPendientesFirma > 0 ? (
        <Card style={styles.alertCard}>
          <Text style={styles.alertTitle}>Tienes actas pendientes de firma</Text>
          <Text style={styles.alertDesc}>
            Revisa el documento PDF en tu sección de Disciplina y confirma tu firma digital.
          </Text>
          <ActionButton
            label="Ir a Disciplina"
            onPress={() => router.push('/(app)/(becario)/disciplina')}
            compact
          />
        </Card>
      ) : null}

      <Card>
        <SectionTitle
          title="Próximos eventos y compromisos"
          right={
            <ActionButton
              label="Ver calendario"
              onPress={() => router.push('/(app)/(becario)/calendario')}
              variant="ghost"
              compact
            />
          }
        />
        {data.proximosEventos.length === 0 ? (
          <EmptyState
            title="Sin próximos eventos"
            description="No tienes reuniones, turnos Staff ni hitos de proyecto programados pronto."
          />
        ) : (
          data.proximosEventos.slice(0, 5).map((item) => (
            <View key={`${item.tipo}-${item.id}`} style={styles.listRow}>
              <View style={styles.listMain}>
                <Text style={styles.listTitle}>{item.titulo}</Text>
                <Text style={styles.listSub}>
                  {formatShortDate(item.fechaIso)} ·{' '}
                  {formatTimeRange(item.horaInicio, item.horaFin)}
                  {item.lugar ? ` · ${item.lugar}` : ''}
                </Text>
              </View>
              <Badge
                label={item.tipo}
                tone={
                  item.tipo === 'EVENTO'
                    ? 'auburn'
                    : item.tipo === 'STAFF'
                      ? 'gold'
                      : 'green'
                }
              />
            </View>
          ))
        )}
      </Card>

      <Card>
        <SectionTitle title="Historial reciente de asistencia" />
        {data.historialAsistencia.length === 0 ? (
          <EmptyState
            title="Sin registros de asistencia"
            description="Aquí aparecerán las reuniones en las que seas convocado."
          />
        ) : (
          data.historialAsistencia.slice(0, 6).map((h) => (
            <View key={h.id} style={styles.listRow}>
              <View style={styles.listMain}>
                <Text style={styles.listTitle}>{h.nombre}</Text>
                <Text style={styles.listSub}>
                  {formatShortDate(h.fechaIso)} · {h.lugar}
                </Text>
              </View>
              <Badge
                label={
                  h.estadoEvento === 'CANCELADA'
                    ? 'Cancelada'
                    : h.estadoAsistencia === 'COMPLETA'
                      ? 'Completa'
                      : h.estadoAsistencia === 'PARCIAL'
                        ? 'Parcial'
                        : 'Ausente'
                }
                tone={
                  h.estadoEvento === 'CANCELADA'
                    ? 'muted'
                    : h.estadoAsistencia === 'COMPLETA'
                      ? 'green'
                      : h.estadoAsistencia === 'PARCIAL'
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
  qrCard: {
    alignItems: 'stretch',
  },
  qrWrapper: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  qrFrame: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.borderLight,
  },
  qrCaption: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
    textAlign: 'center',
  },
  alertCard: {
    borderColor: colors.auburn,
    backgroundColor: '#fff8f8',
  },
  alertTitle: {
    color: colors.auburn,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  alertDesc: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
  },
  listMain: {
    flex: 1,
    gap: 2,
  },
  listTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
  },
  listSub: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
});

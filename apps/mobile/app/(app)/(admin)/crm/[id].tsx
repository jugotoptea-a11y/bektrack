import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { SERVICIO_PERIODO_VALUES, type ServicioPeriodo } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatHours } from '../../../../src/lib/dates';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FilterChips,
  LoadingState,
  ProgressBar,
  RowItem,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminCrmDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();

  const [tipoSeg, setTipoSeg] = useState('Seguimiento académico');
  const [notaSeg, setNotaSeg] = useState('');
  const [metaHoras, setMetaHoras] = useState('');
  const [motivoEstado, setMotivoEstado] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'crm', 'ficha', id],
    queryFn: async () => (await apiV1.fichaBecario(id)).data,
    enabled: Boolean(id),
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'crm'] });
  }

  async function handleAgregarSeguimiento() {
    if (!id) return;
    setBanner(null);
    setBusy('seg');
    try {
      const res = await apiV1.agregarSeguimiento(id, {
        tipo: tipoSeg.trim(),
        nota: notaSeg.trim(),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setNotaSeg('');
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo registrar seguimiento.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleActualizarMeta() {
    if (!id) return;
    const num = Number(metaHoras);
    if (!Number.isInteger(num) || num < 1) {
      setBanner({ tone: 'error', text: 'Ingresa una meta entera válida (ej. 100).' });
      return;
    }
    setBanner(null);
    setBusy('meta');
    try {
      await apiV1.actualizarHorasRequeridas(id, { horasRequeridas: num });
      setBanner({ tone: 'ok', text: 'Meta de horas actualizada.' });
      setMetaHoras('');
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo actualizar la meta.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleCambiarServicio(estado: ServicioPeriodo) {
    if (!id) return;
    setBanner(null);
    setBusy('serv');
    try {
      await apiV1.actualizarServicioPeriodo(id, { estado });
      setBanner({ tone: 'ok', text: `Estado lectivo actualizado a ${estado}.` });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo actualizar estado.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleActivo() {
    if (!query.data) return;
    setBanner(null);
    setBusy('activo');
    try {
      const res = await apiV1.patchBecario(query.data.id, {
        accion: 'ESTADO',
        activo: !query.data.usuario.activo,
        motivo: motivoEstado.trim() || undefined,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setMotivoEstado('');
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo cambiar estado.',
      });
    } finally {
      setBusy(null);
    }
  }

  if (query.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando ficha del becario..." />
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
              : 'No se pudo cargar la ficha.'
          }
          onRetry={() => void query.refetch()}
        />
      </ScreenScroll>
    );
  }

  const f = query.data;

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <Card>
        <View style={styles.header}>
          <View style={styles.flex1}>
            <Text style={styles.title}>{f.usuario.nombre}</Text>
            <Text style={styles.muted}>{f.usuario.email}</Text>
          </View>
          <Badge
            label={f.usuario.activo ? 'Activo' : 'Desvinculado'}
            tone={f.usuario.activo ? 'green' : 'muted'}
          />
        </View>
        <RowItem label="Documento" value={f.documento} />
        <RowItem label="Programa" value={f.programa} />
        <RowItem label="Promoción" value={f.promocion ?? '—'} />
        <RowItem label="Semestre" value={f.semestre ? String(f.semestre) : '—'} />
        <RowItem label="Municipio" value={f.municipio ?? '—'} />
        <RowItem label="Nivel de inglés" value={f.nivelIngles ?? '—'} />
        <RowItem label="Teléfono" value={f.telefono ?? '—'} />
      </Card>

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <Card>
        <SectionTitle
          title="Servicio Social y cuenta"
          right={<Badge label={`${f.resumen.porcentaje}%`} tone="auburn" />}
        />
        <ProgressBar percentage={f.resumen.porcentaje} />
        <RowItem
          label="Horas / Meta"
          value={`${formatHours(f.resumen.horasRegistro)} / ${f.resumen.requeridas} h`}
        />
        <RowItem label="Apoyos Staff" value={String(f.resumen.cantidadStaff)} />
        {f.promedioStaff ? (
          <RowItem label="Promedio Staff" value={`${f.promedioStaff} / 5`} />
        ) : null}

        <Text style={styles.label}>Estado lectivo</Text>
        <FilterChips<ServicioPeriodo>
          value={
            SERVICIO_PERIODO_VALUES.includes(f.servicioPeriodoLectivo as ServicioPeriodo)
              ? (f.servicioPeriodoLectivo as ServicioPeriodo)
              : 'En curso'
          }
          onChange={(v) => {
            if (f.usuario.activo) void handleCambiarServicio(v);
          }}
          options={SERVICIO_PERIODO_VALUES.map((v) => ({ value: v, label: v }))}
        />

        <View style={styles.inlineRow}>
          <View style={styles.flex1}>
            <Field
              label="Nueva meta de horas"
              value={metaHoras}
              onChangeText={setMetaHoras}
              keyboardType="number-pad"
              placeholder={String(f.horasRequeridas)}
            />
          </View>
          <ActionButton
            label="Guardar"
            onPress={() => void handleActualizarMeta()}
            compact
            loading={busy === 'meta'}
          />
        </View>

        <Field
          label="Motivo desactivación / reactivación (opcional)"
          value={motivoEstado}
          onChangeText={setMotivoEstado}
        />
        <ActionButton
          label={f.usuario.activo ? 'Desactivar becario' : 'Reactivar becario'}
          onPress={() => void handleToggleActivo()}
          variant={f.usuario.activo ? 'danger' : 'secondary'}
          compact
          loading={busy === 'activo'}
        />
      </Card>

      <Card>
        <SectionTitle title="Registrar seguimiento" />
        <Field label="Tipo" value={tipoSeg} onChangeText={setTipoSeg} />
        <Field
          label="Nota"
          value={notaSeg}
          onChangeText={setNotaSeg}
          multiline
          placeholder="Anotación de seguimiento..."
        />
        <ActionButton
          label="Agregar seguimiento"
          onPress={() => void handleAgregarSeguimiento()}
          loading={busy === 'seg'}
          compact
        />

        {f.seguimientos.map((s) => (
          <View key={s.id} style={styles.subItem}>
            <View style={styles.header}>
              <Text style={styles.subTitle}>{s.tipo}</Text>
              <Text style={styles.muted}>{s.fechaTexto}</Text>
            </View>
            <Text style={styles.body}>{s.nota}</Text>
          </View>
        ))}
      </Card>

      <Card>
        <SectionTitle title={`Historial de dependencias (${f.dependenciasAsignadas.length})`} />
        {f.dependenciasAsignadas.length === 0 ? (
          <EmptyState title="Sin dependencias asignadas" />
        ) : (
          f.dependenciasAsignadas.map((d) => (
            <View key={d.id} style={styles.subItem}>
              <View style={styles.header}>
                <Text style={styles.subTitle}>{d.dependenciaNombre}</Text>
                <Badge label={d.activa ? 'Activa' : 'Cerrada'} tone={d.activa ? 'green' : 'muted'} />
              </View>
              <Text style={styles.muted}>
                {d.fechaInicioTexto} → {d.fechaFinTexto ?? 'Actual'}
              </Text>
            </View>
          ))
        )}
      </Card>

      <Card>
        <SectionTitle title="Hitos cronológicos" />
        {f.hitosError ? (
          <StatusBanner tone="warning" message={f.hitosError} />
        ) : !f.hitos || f.hitos.length === 0 ? (
          <EmptyState title="Sin hitos registrados" />
        ) : (
          f.hitos.slice(0, 20).map((h) => (
            <View key={h.id} style={styles.subItem}>
              <View style={styles.header}>
                <Text style={styles.subTitle}>{h.titulo}</Text>
                <Badge label={h.tipo} tone="neutral" />
              </View>
              <Text style={styles.muted}>
                {h.fecha} · {h.detalle}
              </Text>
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
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
    gap: 2,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.lg,
  },
  subTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
  },
  label: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
    marginTop: spacing.xs,
  },
  muted: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  body: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  subItem: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
    gap: 2,
  },
});

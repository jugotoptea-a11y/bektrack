import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatHours, formatShortDate, todayBogotaYmd } from '../../../../src/lib/dates';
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

type TabHoras = 'CONTEO' | 'REGISTROS';

export default function AdminHorasScreen() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabHoras>('CONTEO');
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [search, setSearch] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [documento, setDocumento] = useState('');
  const [dependenciaId, setDependenciaId] = useState('');
  const [fecha, setFecha] = useState(() => todayBogotaYmd());
  const [horas, setHoras] = useState('');
  const [actividad, setActividad] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const conteoQuery = useQuery({
    queryKey: ['admin', 'horas', 'conteo', periodo],
    queryFn: async () => (await apiV1.conteoHorasAdmin(periodo)).data,
  });

  const registrosQuery = useQuery({
    queryKey: ['admin', 'horas', 'registros', periodo],
    queryFn: async () => (await apiV1.registrosHoras(periodo)).data,
  });

  const depsQuery = useQuery({
    queryKey: ['admin', 'dependencias'],
    queryFn: async () => (await apiV1.dependencias()).data,
    enabled: showAdd,
  });

  const filasFiltradas = useMemo(() => {
    const raw = conteoQuery.data?.filas ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (f) =>
        f.nombre.toLowerCase().includes(q) ||
        f.documento.toLowerCase().includes(q) ||
        f.programa.toLowerCase().includes(q),
    );
  }, [conteoQuery.data, search]);

  async function handleRegistrar() {
    setBanner(null);
    const num = Number(horas.replace(',', '.'));
    if (!documento.trim() || !Number.isFinite(num) || num <= 0) {
      setBanner({ tone: 'error', text: 'Ingresa documento del becario y horas válidas.' });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiV1.registrarHoras({
        documento: documento.trim(),
        dependenciaId: dependenciaId || undefined,
        fecha: fecha.trim(),
        horas: num,
        actividad: actividad.trim(),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setDocumento('');
      setHoras('');
      setActividad('');
      setShowAdd(false);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'horas'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo registrar las horas.',
      });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleEliminar(id: string) {
    setBanner(null);
    setDeletingId(id);
    try {
      const res = await apiV1.eliminarRegistroHoras(id);
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'horas'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo eliminar el registro.',
      });
    } finally {
      setDeletingId(null);
    }
  }

  const periodosVisibles =
    conteoQuery.data?.periodosVisibles ?? registrosQuery.data?.periodosVisibles ?? [];

  return (
    <ScreenScroll
      refreshing={conteoQuery.isFetching || registrosQuery.isFetching}
      onRefresh={() => {
        void conteoQuery.refetch();
        void registrosQuery.refetch();
      }}
    >
      <SectionTitle
        title="Horas sociales (Admin)"
        subtitle="Conteo global por becario y registro directo institucional"
        right={
          <ActionButton
            label={showAdd ? 'Cerrar' : 'Registrar'}
            onPress={() => {
              setShowAdd((v) => !v);
              setBanner(null);
            }}
            variant={showAdd ? 'secondary' : 'primary'}
            compact
          />
        }
      />

      {periodosVisibles.length > 0 ? (
        <PeriodPicker
          periodos={periodosVisibles}
          selectedCode={periodo ?? conteoQuery.data?.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      <FilterChips<TabHoras>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'CONTEO', label: 'Conteo por becario' },
          { value: 'REGISTROS', label: 'Registros' },
        ]}
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {showAdd ? (
        <Card>
          <SectionTitle title="Registrar horas (OP-A)" />
          <Field
            label="Documento del becario"
            value={documento}
            onChangeText={setDocumento}
            placeholder="Ej. 1045678901"
          />
          {depsQuery.data ? (
            <>
              <Text style={styles.label}>Dependencia (opcional)</Text>
              <FilterChips<string>
                value={dependenciaId}
                onChange={setDependenciaId}
                options={depsQuery.data
                  .filter((d) => d.activa)
                  .map((d) => ({ value: d.id, label: d.nombre }))}
              />
            </>
          ) : null}
          <Field label="Fecha (YYYY-MM-DD)" value={fecha} onChangeText={setFecha} />
          <Field
            label="Cantidad de horas realizadas"
            value={horas}
            onChangeText={setHoras}
            keyboardType="decimal-pad"
            placeholder="Ej. 8"
          />
          <Field
            label="Actividad realizada"
            value={actividad}
            onChangeText={setActividad}
            multiline
            placeholder="Describe la actividad..."
          />
          <ActionButton
            label="Guardar horas"
            onPress={() => void handleRegistrar()}
            loading={submitting}
          />
        </Card>
      ) : null}

      {tab === 'CONTEO' ? (
        <>
          <Field
            label="Buscar becario"
            value={search}
            onChangeText={setSearch}
            placeholder="Nombre, documento o programa..."
          />
          {conteoQuery.isLoading ? (
            <LoadingState message="Calculando conteo global..." />
          ) : conteoQuery.isError ? (
            <ErrorState
              message={
                conteoQuery.error instanceof ApiClientError
                  ? conteoQuery.error.message
                  : 'No se pudo cargar el conteo.'
              }
              onRetry={() => void conteoQuery.refetch()}
            />
          ) : filasFiltradas.length === 0 ? (
            <EmptyState title="Sin resultados" />
          ) : (
            filasFiltradas.map((f) => (
              <Card key={f.becarioId}>
                <View style={styles.rowHeader}>
                  <View style={styles.flex1}>
                    <Text style={styles.name}>{f.nombre}</Text>
                    <Text style={styles.sub}>
                      {f.documento} · Promo {f.promocion} · {f.programa}
                    </Text>
                  </View>
                  <Badge
                    label={`${f.porcentaje}%`}
                    tone={f.porcentaje >= 100 ? 'green' : 'auburn'}
                  />
                </View>
                <ProgressBar percentage={f.porcentaje} />
                <RowItem
                  label="Avance"
                  value={`${formatHours(f.horasRegistro)} / ${f.requeridas} h · Staff: ${f.cantidadStaff}`}
                />
              </Card>
            ))
          )}
        </>
      ) : registrosQuery.isLoading ? (
        <LoadingState message="Cargando registros..." />
      ) : registrosQuery.isError ? (
        <ErrorState
          message={
            registrosQuery.error instanceof ApiClientError
              ? registrosQuery.error.message
              : 'No se pudieron cargar los registros.'
          }
          onRetry={() => void registrosQuery.refetch()}
        />
      ) : !registrosQuery.data || registrosQuery.data.registros.length === 0 ? (
        <EmptyState title="Sin registros de horas en este periodo" />
      ) : (
        registrosQuery.data.registros.map((r) => (
          <Card key={r.id}>
            <View style={styles.rowHeader}>
              <View style={styles.flex1}>
                <Text style={styles.name}>{r.becarioNombre}</Text>
                <Text style={styles.sub}>{r.dependenciaNombre}</Text>
              </View>
              <Badge label={`${formatHours(r.horas)} h`} tone="green" />
            </View>
            <Text style={styles.body}>{r.actividad}</Text>
            <RowItem label="Fecha" value={formatShortDate(r.fechaIso)} />
            {r.calificacion !== null ? (
              <RowItem label="Calificación" value={`${r.calificacion} / 5`} />
            ) : null}
            <ActionButton
              label="Eliminar registro"
              onPress={() => void handleEliminar(r.id)}
              variant="danger"
              compact
              loading={deletingId === r.id}
            />
          </Card>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  label: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
    gap: 2,
  },
  name: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  sub: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  body: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
});

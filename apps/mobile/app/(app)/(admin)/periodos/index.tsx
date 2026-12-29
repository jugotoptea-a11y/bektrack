import { useState } from 'react';
import { StyleSheet, Switch, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Field,
  LoadingState,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminPeriodosScreen() {
  const queryClient = useQueryClient();
  const [codigo, setCodigo] = useState('');
  const [nombre, setNombre] = useState('');
  const [activarAhora, setActivarAhora] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'periodos'],
    queryFn: async () => (await apiV1.periodos()).data,
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'periodos'] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'inicio'] });
  }

  async function handleCreate() {
    setBanner(null);
    setBusy('create');
    try {
      const res = await apiV1.crearPeriodo({
        codigo: codigo.trim(),
        nombre: nombre.trim(),
        activarAhora,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setCodigo('');
      setNombre('');
      setActivarAhora(false);
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo crear el periodo.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleActivar(id: string) {
    setBanner(null);
    setBusy(`act-${id}`);
    try {
      const res = await apiV1.actualizarPeriodo(id, { accion: 'ACTIVAR' });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo activar el periodo.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleVisibilidad(
    id: string,
    campo: 'visibleAdmin' | 'visibleBecario' | 'visibleDependencia',
    valor: boolean,
  ) {
    setBanner(null);
    setBusy(`vis-${id}-${campo}`);
    try {
      const res = await apiV1.actualizarPeriodo(id, {
        accion: 'VISIBILIDAD',
        campo,
        valor,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo actualizar visibilidad.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Periodos académicos"
        subtitle="Define el periodo activo y su visibilidad por rol"
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <Card>
        <SectionTitle title="Crear nuevo periodo" />
        <Field
          label="Código (YYYY-1 o YYYY-2)"
          value={codigo}
          onChangeText={setCodigo}
          placeholder="Ej. 2027-1"
          autoCapitalize="none"
        />
        <Field
          label="Nombre descriptivo"
          value={nombre}
          onChangeText={setNombre}
          placeholder="Ej. Primer semestre 2027"
        />
        <View style={styles.switchRow}>
          <Text style={styles.switchLabel}>Activar inmediatamente al crear</Text>
          <Switch
            value={activarAhora}
            onValueChange={setActivarAhora}
            trackColor={{ false: colors.border, true: colors.auburn }}
          />
        </View>
        <ActionButton
          label="Crear periodo"
          onPress={() => void handleCreate()}
          loading={busy === 'create'}
        />
      </Card>

      {query.isLoading ? (
        <LoadingState message="Cargando periodos..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar los periodos.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState title="No hay periodos académicos creados" />
      ) : (
        query.data.map((p) => (
          <Card key={p.id}>
            <View style={styles.header}>
              <View style={styles.flex1}>
                <Text style={styles.title}>{p.codigo}</Text>
                <Text style={styles.muted}>{p.nombre}</Text>
              </View>
              <Badge label={p.activo ? 'Activo' : 'Inactivo'} tone={p.activo ? 'green' : 'muted'} />
            </View>

            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Visible para Directiva OP-A</Text>
              <Switch
                value={p.visibleAdmin}
                disabled={busy === `vis-${p.id}-visibleAdmin`}
                onValueChange={(v) => void handleVisibilidad(p.id, 'visibleAdmin', v)}
                trackColor={{ false: colors.border, true: colors.auburn }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Visible para Becarios</Text>
              <Switch
                value={p.visibleBecario}
                disabled={busy === `vis-${p.id}-visibleBecario`}
                onValueChange={(v) => void handleVisibilidad(p.id, 'visibleBecario', v)}
                trackColor={{ false: colors.border, true: colors.auburn }}
              />
            </View>
            <View style={styles.switchRow}>
              <Text style={styles.switchLabel}>Visible para Dependencias</Text>
              <Switch
                value={p.visibleDependencia}
                disabled={busy === `vis-${p.id}-visibleDependencia`}
                onValueChange={(v) =>
                  void handleVisibilidad(p.id, 'visibleDependencia', v)
                }
                trackColor={{ false: colors.border, true: colors.auburn }}
              />
            </View>

            {!p.activo ? (
              <ActionButton
                label="Establecer como periodo activo"
                onPress={() => void handleActivar(p.id)}
                variant="secondary"
                compact
                loading={busy === `act-${p.id}`}
              />
            ) : null}
          </Card>
        ))
      )}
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
  muted: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  switchLabel: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.sm,
  },
});

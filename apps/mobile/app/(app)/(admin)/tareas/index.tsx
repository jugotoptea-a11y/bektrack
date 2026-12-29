import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ETIQUETA_ESTADO_TAREA,
  colorSemaforo,
  etiquetaTiempoRestante,
  type EstadoTarea,
} from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { todayBogotaYmd } from '../../../../src/lib/dates';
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

export default function AdminTareasScreen() {
  const queryClient = useQueryClient();
  const [titulo, setTitulo] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fechaLimite, setFechaLimite] = useState(() => `${todayBogotaYmd()}T18:00`);
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'tareas'],
    queryFn: async () => (await apiV1.tareas()).data,
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'tareas'] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'inicio'] });
  }

  async function handleCreate() {
    setBanner(null);
    setBusy('create');
    try {
      const res = await apiV1.crearTarea({
        titulo: titulo.trim(),
        descripcion: descripcion.trim() || null,
        fechaLimite: fechaLimite.trim(),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setTitulo('');
      setDescripcion('');
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo crear la tarea.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleEstado(id: string, estado: EstadoTarea) {
    setBanner(null);
    setBusy(`st-${id}`);
    try {
      const res = await apiV1.actualizarTarea(id, { estado });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo actualizar la tarea.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleEliminar(id: string) {
    setBanner(null);
    setBusy(`del-${id}`);
    try {
      const res = await apiV1.eliminarTarea(id);
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo eliminar la tarea.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Tareas pendientes (Semáforo)"
        subtitle="Tablero interno de Directiva OP-A"
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <Card>
        <SectionTitle title="Nueva tarea" />
        <Field
          label="Título"
          value={titulo}
          onChangeText={setTitulo}
          placeholder="Ej. Enviar reporte semestral a Vicerrectoría"
        />
        <Field
          label="Descripción (opcional)"
          value={descripcion}
          onChangeText={setDescripcion}
          multiline
        />
        <Field
          label="Fecha límite (YYYY-MM-DDTHH:mm)"
          value={fechaLimite}
          onChangeText={setFechaLimite}
        />
        <ActionButton
          label="Crear tarea"
          onPress={() => void handleCreate()}
          loading={busy === 'create'}
        />
      </Card>

      {query.isLoading ? (
        <LoadingState message="Cargando tablero de tareas..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar las tareas.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState title="No hay tareas registradas" />
      ) : (
        query.data.map((t) => {
          const semaforo = colorSemaforo(t.fechaLimiteIso, t.estado);
          const tiempo = etiquetaTiempoRestante(t.fechaLimiteIso, t.estado);
          const dotColor =
            semaforo === 'verde'
              ? colors.forestGreen
              : semaforo === 'amarillo'
                ? colors.satinGold
                : colors.auburn;

          return (
            <Card key={t.id}>
              <View style={styles.header}>
                <View style={[styles.dot, { backgroundColor: dotColor }]} />
                <Text style={styles.title}>{t.titulo}</Text>
                <Badge
                  label={tiempo}
                  tone={
                    semaforo === 'verde'
                      ? 'green'
                      : semaforo === 'amarillo'
                        ? 'gold'
                        : 'auburn'
                  }
                />
              </View>
              {t.descripcion ? <Text style={styles.body}>{t.descripcion}</Text> : null}
              <View style={styles.actionsRow}>
                {(['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA'] as const).map((est) => (
                  <ActionButton
                    key={est}
                    label={ETIQUETA_ESTADO_TAREA[est]}
                    onPress={() => void handleEstado(t.id, est)}
                    variant={t.estado === est ? 'primary' : 'secondary'}
                    disabled={t.estado === est}
                    compact
                    loading={busy === `st-${t.id}`}
                  />
                ))}
                <ActionButton
                  label="Eliminar"
                  onPress={() => void handleEliminar(t.id)}
                  variant="danger"
                  compact
                  loading={busy === `del-${t.id}`}
                />
              </View>
            </Card>
          );
        })
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  title: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  body: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
});

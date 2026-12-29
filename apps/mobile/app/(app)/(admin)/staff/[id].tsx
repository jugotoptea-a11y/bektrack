import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatTimeRange } from '../../../../src/lib/dates';
import {
  ActionButton,
  Badge,
  Card,
  EmptyState,
  ErrorState,
  Field,
  FilterChips,
  LoadingState,
  RowItem,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, radius, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminStaffDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();

  const [observacion, setObservacion] = useState('');
  const [searchBecario, setSearchBecario] = useState('');
  const [selectedByJornada, setSelectedByJornada] = useState<Record<string, string[]>>({});
  const [ausentesByJornada, setAusentesByJornada] = useState<Record<string, string[]>>({});
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const detalleQuery = useQuery({
    queryKey: ['admin', 'staff', 'detalle', id],
    queryFn: async () => (await apiV1.solicitudStaffDetalle(id)).data,
    enabled: Boolean(id),
  });

  const listadoQuery = useQuery({
    queryKey: ['admin', 'staff', 'catalogo'],
    queryFn: async () => (await apiV1.solicitudesStaff()).data,
  });

  useEffect(() => {
    if (!detalleQuery.data) return;
    const init: Record<string, string[]> = {};
    const initRatings: Record<string, number> = {};
    for (const j of detalleQuery.data.jornadas) {
      init[j.id] = j.asignados.map((a) => a.id);
      for (const a of j.asignados) {
        initRatings[`${j.id}:${a.id}`] = a.calificacion ?? 5;
      }
    }
    setSelectedByJornada(init);
    setRatings(initRatings);
    setObservacion(detalleQuery.data.observacionAdmin ?? '');
  }, [detalleQuery.data]);

  const catalogoFiltrado = useMemo(() => {
    const all = listadoQuery.data?.catalogoBecarios ?? [];
    const term = searchBecario.trim().toLowerCase();
    if (!term) return all.slice(0, 30);
    return all
      .filter(
        (b) =>
          b.nombre.toLowerCase().includes(term) ||
          b.documento.toLowerCase().includes(term) ||
          b.programa.toLowerCase().includes(term),
      )
      .slice(0, 30);
  }, [listadoQuery.data, searchBecario]);

  function toggleBecarioJornada(jornadaId: string, becarioId: string) {
    setSelectedByJornada((prev) => {
      const current = prev[jornadaId] ?? [];
      const next = current.includes(becarioId)
        ? current.filter((x) => x !== becarioId)
        : [...current, becarioId];
      return { ...prev, [jornadaId]: next };
    });
  }

  function toggleAusente(jornadaId: string, becarioId: string) {
    setAusentesByJornada((prev) => {
      const current = prev[jornadaId] ?? [];
      const next = current.includes(becarioId)
        ? current.filter((x) => x !== becarioId)
        : [...current, becarioId];
      return { ...prev, [jornadaId]: next };
    });
  }

  async function refreshAll() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'inicio'] });
  }

  async function handleAprobar() {
    if (!detalleQuery.data) return;
    setBanner(null);
    const asignacionesPorJornada = detalleQuery.data.jornadas.map((j) => ({
      jornadaId: j.id,
      becarioIds: selectedByJornada[j.id] ?? [],
    }));
    if (asignacionesPorJornada.some((a) => a.becarioIds.length === 0)) {
      setBanner({
        tone: 'error',
        text: 'Asigna al menos un becario en cada jornada antes de aprobar.',
      });
      return;
    }

    setBusy('aprobar');
    try {
      const res = await apiV1.aprobarSolicitudStaff(detalleQuery.data.id, {
        asignacionesPorJornada,
        observacionAdmin: observacion.trim() || undefined,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refreshAll();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo aprobar la solicitud.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleRechazar() {
    if (!detalleQuery.data) return;
    setBanner(null);
    setBusy('rechazar');
    try {
      const res = await apiV1.rechazarSolicitudStaff(detalleQuery.data.id, {
        observacionAdmin: observacion.trim() || undefined,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refreshAll();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo rechazar la solicitud.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleEliminar() {
    if (!detalleQuery.data) return;
    setBanner(null);
    setBusy('eliminar');
    try {
      await apiV1.eliminarSolicitudStaff(detalleQuery.data.id);
      await refreshAll();
      router.back();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo eliminar la solicitud.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleCerrarJornada(jornadaId: string) {
    setBanner(null);
    setBusy(`cerrar-${jornadaId}`);
    try {
      const res = await apiV1.cerrarJornadaStaff(jornadaId, {
        ausentes: ausentesByJornada[jornadaId] ?? [],
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refreshAll();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo cerrar la jornada Staff.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleGuardarValoraciones(jornadaId: string) {
    if (!detalleQuery.data) return;
    const jornada = detalleQuery.data.jornadas.find((j) => j.id === jornadaId);
    if (!jornada) return;
    setBanner(null);
    setBusy(`val-${jornadaId}`);
    try {
      const res = await apiV1.guardarValoracionesStaff(detalleQuery.data.id, {
        jornadaId,
        evaluaciones: jornada.asignados.map((a) => ({
          becarioId: a.id,
          calificacion: ratings[`${jornadaId}:${a.id}`] ?? 5,
        })),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refreshAll();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudieron guardar las valoraciones.',
      });
    } finally {
      setBusy(null);
    }
  }

  if (detalleQuery.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando solicitud Staff..." />
      </ScreenScroll>
    );
  }

  if (detalleQuery.isError || !detalleQuery.data) {
    return (
      <ScreenScroll>
        <ErrorState
          message={
            detalleQuery.error instanceof ApiClientError
              ? detalleQuery.error.message
              : 'No se pudo cargar la solicitud.'
          }
          onRetry={() => void detalleQuery.refetch()}
        />
      </ScreenScroll>
    );
  }

  const sol = detalleQuery.data;

  return (
    <ScreenScroll
      refreshing={detalleQuery.isFetching}
      onRefresh={() => void detalleQuery.refetch()}
    >
      <Card>
        <View style={styles.header}>
          <Text style={styles.title}>{sol.nombreEvento}</Text>
          <Badge
            label={sol.estado}
            tone={
              sol.estado === 'APROBADA'
                ? 'green'
                : sol.estado === 'RECHAZADA'
                  ? 'auburn'
                  : 'gold'
            }
          />
        </View>
        <Text style={styles.body}>{sol.descripcion}</Text>
        <RowItem label="Dependencia" value={sol.dependencia.nombre} />
        <RowItem label="Responsable" value={sol.dependencia.responsable} />
        {sol.dependencia.esInstitucional ? (
          <Badge label="Dependencia institucional (OP-A valora)" tone="gold" />
        ) : (
          <Badge label="Valoración en solo lectura para OP-A" tone="neutral" />
        )}
      </Card>

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <Card>
        <SectionTitle
          title="Asignación de becarios por jornada"
          subtitle="Busca becarios del padrón y tócalos para asignar o quitar"
        />
        <Field
          label="Buscar becario"
          value={searchBecario}
          onChangeText={setSearchBecario}
          placeholder="Nombre, documento o programa..."
        />
        <Field
          label="Observación administrativa (opcional)"
          value={observacion}
          onChangeText={setObservacion}
          placeholder="Nota visible para la dependencia..."
        />

        {sol.jornadas.map((j) => {
          const selected = selectedByJornada[j.id] ?? [];
          return (
            <View key={j.id} style={styles.jornadaBox}>
              <View style={styles.header}>
                <Text style={styles.subTitle}>
                  Jornada {j.orden} · {j.diaSemana} {j.fechaTexto}
                </Text>
                <Badge
                  label={`${selected.length}/${j.cantidadRequerida}`}
                  tone={selected.length >= j.cantidadRequerida ? 'green' : 'gold'}
                />
              </View>
              <Text style={styles.muted}>
                {formatTimeRange(j.horaInicio, j.horaFin)}
              </Text>

              {catalogoFiltrado.length === 0 ? (
                <EmptyState title="Sin becarios coincidentes" />
              ) : (
                <View style={styles.chipWrap}>
                  {catalogoFiltrado.map((b) => {
                    const active = selected.includes(b.id);
                    return (
                      <Pressable
                        key={`${j.id}-${b.id}`}
                        onPress={() => toggleBecarioJornada(j.id, b.id)}
                        style={[styles.pickChip, active ? styles.pickChipActive : null]}
                      >
                        <Text
                          style={[
                            styles.pickChipText,
                            active ? styles.pickChipTextActive : null,
                          ]}
                        >
                          {b.nombre}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              )}

              {sol.estado === 'APROBADA' && j.asignados.length > 0 ? (
                <View style={styles.sectionSub}>
                  <Text style={styles.subTitle}>Cierre de jornada (marcar ausentes)</Text>
                  <View style={styles.chipWrap}>
                    {j.asignados.map((a) => {
                      const absent = (ausentesByJornada[j.id] ?? []).includes(a.id);
                      return (
                        <Pressable
                          key={`abs-${j.id}-${a.id}`}
                          onPress={() => toggleAusente(j.id, a.id)}
                          style={[styles.pickChip, absent ? styles.pickChipDanger : null]}
                        >
                          <Text
                            style={[
                              styles.pickChipText,
                              absent ? styles.pickChipTextActive : null,
                            ]}
                          >
                            {a.nombre} {absent ? '(Ausente)' : ''}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <ActionButton
                    label="Confirmar cierre y emitir llamados"
                    onPress={() => void handleCerrarJornada(j.id)}
                    variant="secondary"
                    compact
                    loading={busy === `cerrar-${j.id}`}
                  />

                  <Text style={styles.subTitle}>Valoraciones Staff</Text>
                  {j.asignados.map((a) => (
                    <View key={`val-${j.id}-${a.id}`} style={styles.valRow}>
                      <Text style={styles.valName}>
                        {a.nombre} {a.calificacion ? `(${a.calificacion}/5)` : '(Sin valorar)'}
                      </Text>
                      {sol.dependencia.esInstitucional ? (
                        <FilterChips<string>
                          value={String(ratings[`${j.id}:${a.id}`] ?? 5)}
                          onChange={(val) =>
                            setRatings((prev) => ({
                              ...prev,
                              [`${j.id}:${a.id}`]: Number(val),
                            }))
                          }
                          options={['1', '2', '3', '4', '5'].map((n) => ({
                            value: n,
                            label: `${n} ★`,
                          }))}
                        />
                      ) : null}
                    </View>
                  ))}
                  {sol.dependencia.esInstitucional ? (
                    <ActionButton
                      label="Guardar valoraciones OP-A"
                      onPress={() => void handleGuardarValoraciones(j.id)}
                      compact
                      loading={busy === `val-${j.id}`}
                    />
                  ) : null}
                </View>
              ) : null}
            </View>
          );
        })}

        <View style={styles.actionsRow}>
          <ActionButton
            label={sol.estado === 'APROBADA' ? 'Actualizar asignación' : 'Aprobar solicitud'}
            onPress={() => void handleAprobar()}
            loading={busy === 'aprobar'}
            compact
          />
          {sol.estado !== 'RECHAZADA' ? (
            <ActionButton
              label="Rechazar"
              onPress={() => void handleRechazar()}
              variant="secondary"
              loading={busy === 'rechazar'}
              compact
            />
          ) : null}
          {sol.estado !== 'APROBADA' ? (
            <ActionButton
              label="Eliminar"
              onPress={() => void handleEliminar()}
              variant="danger"
              loading={busy === 'eliminar'}
              compact
            />
          ) : null}
        </View>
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
  title: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.lg,
  },
  subTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  body: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  muted: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  jornadaBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  pickChip: {
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  pickChipActive: {
    backgroundColor: colors.forestGreen,
    borderColor: colors.forestGreen,
  },
  pickChipDanger: {
    backgroundColor: colors.auburn,
    borderColor: colors.auburn,
  },
  pickChipText: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 11,
  },
  pickChipTextActive: {
    color: colors.white,
  },
  sectionSub: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  valRow: {
    gap: 4,
  },
  valName: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
});

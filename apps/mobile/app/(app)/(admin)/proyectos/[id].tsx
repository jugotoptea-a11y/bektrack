import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ESTADO_PROYECTO_VALUES,
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ESTADO_TAREA,
  ETIQUETA_ROL_PROYECTO,
  type EstadoProyecto,
  type RolProyecto,
} from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate, todayBogotaYmd } from '../../../../src/lib/dates';
import { openPrivateR2File } from '../../../../src/lib/r2-upload';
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
import { colors, radius, spacing, typography } from '../../../../src/theme/tokens';

type TabDetail = 'EQUIPO' | 'ETAPAS' | 'TAREAS' | 'GESTION';

export default function AdminProyectoDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabDetail>('ETAPAS');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Equipo
  const [becarioId, setBecarioId] = useState('');
  const [rolProyecto, setRolProyecto] = useState<RolProyecto>('EQUIPO_TRABAJO');

  // Nueva etapa + rechazo
  const [nuevaEtapaTitulo, setNuevaEtapaTitulo] = useState('');
  const [obsRechazo, setObsRechazo] = useState<Record<string, string>>({});

  // Nueva tarea
  const [tareaTitulo, setTareaTitulo] = useState('');
  const [tareaAsignadoId, setTareaAsignadoId] = useState('');
  const [tareaFechaLimite, setTareaFechaLimite] = useState(() => todayBogotaYmd());

  // Gestión
  const [nuevoEstado, setNuevoEstado] = useState<EstadoProyecto>('EN_EJECUCION');
  const [justificacionCierre, setJustificacionCierre] = useState('');

  const query = useQuery({
    queryKey: ['proyectos', 'detalle', id],
    queryFn: async () => (await apiV1.proyectoDetalle(id)).data,
    enabled: Boolean(id),
  });

  const becariosQuery = useQuery({
    queryKey: ['admin', 'crm', 'activos-min'],
    queryFn: async () => (await apiV1.crmBecarios({ soloActivos: true })).data,
    enabled: tab === 'EQUIPO',
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['proyectos', 'detalle', id] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'proyectos'] });
  }

  async function runAction(key: string, fn: () => Promise<{ data: { mensaje?: string } }>) {
    setBanner(null);
    setBusy(key);
    try {
      const res = await fn();
      if (res.data.mensaje) {
        setBanner({ tone: 'ok', text: res.data.mensaje });
      }
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo completar la acción.',
      });
    } finally {
      setBusy(null);
    }
  }

  if (query.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando proyecto..." />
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
              : 'No se pudo cargar el proyecto.'
          }
          onRetry={() => void query.refetch()}
        />
      </ScreenScroll>
    );
  }

  const p = query.data;

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <Card>
        <View style={styles.header}>
          <Text style={styles.title}>{p.nombre}</Text>
          <Badge
            label={p.archivado ? 'Archivado' : ETIQUETA_ESTADO_PROYECTO[p.estado]}
            tone={p.estado === 'FINALIZADO' ? 'green' : 'auburn'}
          />
        </View>
        <ProgressBar percentage={p.progresoOficial} />
        <RowItem
          label="Avance oficial"
          value={`${p.progresoOficial}% (${p.aprobadas}/${p.totalEtapas} etapas aprobadas)`}
        />
        <RowItem
          label="Fechas"
          value={`${formatShortDate(p.fechaInicioIso)} → ${formatShortDate(p.fechaFinIso)}`}
        />
      </Card>

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <FilterChips<TabDetail>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'ETAPAS', label: `Etapas (${p.etapas.length})` },
          { value: 'EQUIPO', label: `Equipo (${p.miembros.length})` },
          { value: 'TAREAS', label: `Tareas (${p.tareas.length})` },
          { value: 'GESTION', label: 'Gestión' },
        ]}
      />

      {tab === 'ETAPAS' ? (
        <>
          <Card>
            <SectionTitle title="Añadir etapa" />
            <Field
              label="Título de la etapa"
              value={nuevaEtapaTitulo}
              onChangeText={setNuevaEtapaTitulo}
              placeholder="Ej. Cierre y socialización"
            />
            <ActionButton
              label="Crear etapa"
              onPress={() =>
                void runAction('add-etapa', async () => {
                  const res = await apiV1.crearEtapaProyecto(p.id, {
                    titulo: nuevaEtapaTitulo.trim(),
                  });
                  setNuevaEtapaTitulo('');
                  return res;
                })
              }
              loading={busy === 'add-etapa'}
              compact
            />
          </Card>

          {p.etapas.map((etapa, idx) => {
            const archivos = p.archivos.filter((a) => a.etapaId === etapa.id);
            return (
              <Card key={etapa.id}>
                <View style={styles.header}>
                  <Text style={styles.subTitle}>
                    {etapa.orden}. {etapa.titulo}
                  </Text>
                  <Badge
                    label={ETIQUETA_ESTADO_ETAPA[etapa.estado]}
                    tone={
                      etapa.estado === 'APROBADO'
                        ? 'green'
                        : etapa.estado === 'RECHAZADO'
                          ? 'auburn'
                          : etapa.estado === 'EN_REVISION'
                            ? 'gold'
                            : 'neutral'
                    }
                  />
                </View>

                {archivos.map((a) => (
                  <View key={a.id} style={styles.fileRow}>
                    <Text style={styles.fileName}>{a.nombre}</Text>
                    <ActionButton
                      label="Abrir"
                      onPress={() => {
                        if (a.esArchivoR2) {
                          void openPrivateR2File('proyecto', a.id, 'ver');
                        } else if (a.urlExterna) {
                          void Linking.openURL(a.urlExterna);
                        }
                      }}
                      variant="ghost"
                      compact
                    />
                  </View>
                ))}

                <View style={styles.actionsRow}>
                  {idx > 0 ? (
                    <ActionButton
                      label="Subir"
                      onPress={() =>
                        void runAction(`up-${etapa.id}`, () =>
                          apiV1.reordenarEtapaProyecto(p.id, {
                            etapaId: etapa.id,
                            direccion: 'ARRIBA',
                          }),
                        )
                      }
                      variant="secondary"
                      compact
                      loading={busy === `up-${etapa.id}`}
                    />
                  ) : null}
                  {idx < p.etapas.length - 1 ? (
                    <ActionButton
                      label="Bajar"
                      onPress={() =>
                        void runAction(`dn-${etapa.id}`, () =>
                          apiV1.reordenarEtapaProyecto(p.id, {
                            etapaId: etapa.id,
                            direccion: 'ABAJO',
                          }),
                        )
                      }
                      variant="secondary"
                      compact
                      loading={busy === `dn-${etapa.id}`}
                    />
                  ) : null}
                  {etapa.estado !== 'APROBADO' ? (
                    <ActionButton
                      label="Aprobar"
                      onPress={() =>
                        void runAction(`apr-${etapa.id}`, () =>
                          apiV1.revisarEtapaProyecto(p.id, etapa.id, {
                            decision: 'APROBADO',
                          }),
                        )
                      }
                      compact
                      loading={busy === `apr-${etapa.id}`}
                    />
                  ) : null}
                </View>

                {etapa.estado !== 'APROBADO' ? (
                  <View style={styles.rejectRow}>
                    <Field
                      label="Motivo de rechazo (si rechazas)"
                      value={obsRechazo[etapa.id] ?? ''}
                      onChangeText={(v) =>
                        setObsRechazo((prev) => ({ ...prev, [etapa.id]: v }))
                      }
                      placeholder="Indica ajustes requeridos..."
                    />
                    <ActionButton
                      label="Rechazar etapa"
                      onPress={() =>
                        void runAction(`rej-${etapa.id}`, () =>
                          apiV1.revisarEtapaProyecto(p.id, etapa.id, {
                            decision: 'RECHAZADO',
                            observacionAdmin: obsRechazo[etapa.id]?.trim(),
                          }),
                        )
                      }
                      variant="danger"
                      compact
                      loading={busy === `rej-${etapa.id}`}
                    />
                  </View>
                ) : null}
              </Card>
            );
          })}
        </>
      ) : null}

      {tab === 'EQUIPO' ? (
        <>
          <Card>
            <SectionTitle title="Vincular integrante" />
            {becariosQuery.data ? (
              <FilterChips<string>
                value={becarioId}
                onChange={setBecarioId}
                options={becariosQuery.data.slice(0, 40).map((b) => ({
                  value: b.id,
                  label: `${b.nombre} (${b.documento})`,
                }))}
              />
            ) : (
              <LoadingState message="Cargando becarios activos..." />
            )}
            <FilterChips<RolProyecto>
              value={rolProyecto}
              onChange={setRolProyecto}
              options={[
                { value: 'LIDER', label: 'Líder' },
                { value: 'COLIDER', label: 'Colíder' },
                { value: 'EQUIPO_TRABAJO', label: 'Equipo' },
              ]}
            />
            <ActionButton
              label="Vincular miembro"
              onPress={() =>
                void runAction('add-member', () =>
                  apiV1.vincularMiembroProyecto(p.id, {
                    becarioId,
                    rol: rolProyecto,
                  }),
                )
              }
              disabled={!becarioId}
              loading={busy === 'add-member'}
              compact
            />
          </Card>

          <Card>
            <SectionTitle title={`Equipo activo (${p.miembros.length})`} />
            {p.miembros.length === 0 ? (
              <EmptyState title="Sin miembros vinculados" />
            ) : (
              p.miembros.map((m) => (
                <View key={m.id} style={styles.memberRow}>
                  <View style={styles.flex1}>
                    <Text style={styles.subTitle}>{m.nombre}</Text>
                    <Text style={styles.muted}>
                      {ETIQUETA_ROL_PROYECTO[m.rol]} · Desde {formatShortDate(m.fechaVinculacionIso)}
                    </Text>
                  </View>
                  <ActionButton
                    label="Desvincular"
                    onPress={() =>
                      void runAction(`rm-m-${m.id}`, () =>
                        apiV1.desvincularMiembroProyecto(p.id, { miembroId: m.id }),
                      )
                    }
                    variant="danger"
                    compact
                    loading={busy === `rm-m-${m.id}`}
                  />
                </View>
              ))
            )}
          </Card>
        </>
      ) : null}

      {tab === 'TAREAS' ? (
        <>
          <Card>
            <SectionTitle title="Asignar tarea de proyecto" />
            <Field
              label="Título"
              value={tareaTitulo}
              onChangeText={setTareaTitulo}
              placeholder="Ej. Entregar cotización final"
            />
            <Field
              label="Fecha límite (YYYY-MM-DD)"
              value={tareaFechaLimite}
              onChangeText={setTareaFechaLimite}
            />
            {p.miembros.length > 0 ? (
              <FilterChips<string>
                value={tareaAsignadoId}
                onChange={setTareaAsignadoId}
                options={p.miembros.map((m) => ({
                  value: m.becarioId,
                  label: m.nombre,
                }))}
              />
            ) : null}
            <ActionButton
              label="Crear tarea"
              onPress={() =>
                void runAction('add-task', async () => {
                  const res = await apiV1.crearProyectoTarea(p.id, {
                    asignadoAId: tareaAsignadoId,
                    titulo: tareaTitulo.trim(),
                    fechaLimite: tareaFechaLimite.trim(),
                  });
                  setTareaTitulo('');
                  return res;
                })
              }
              disabled={!tareaAsignadoId}
              loading={busy === 'add-task'}
              compact
            />
          </Card>

          {p.tareas.map((t) => (
            <Card key={t.id}>
              <View style={styles.header}>
                <Text style={styles.subTitle}>{t.titulo}</Text>
                <Badge
                  label={t.vencida ? 'Vencida' : ETIQUETA_ESTADO_TAREA[t.estado]}
                  tone={t.vencida ? 'auburn' : t.estado === 'COMPLETADA' ? 'green' : 'gold'}
                />
              </View>
              <RowItem label="Asignado a" value={t.asignadoANombre} />
              <RowItem label="Vence" value={formatShortDate(t.fechaLimiteIso)} />
              <ActionButton
                label="Eliminar tarea"
                onPress={() =>
                  void runAction(`del-t-${t.id}`, () => apiV1.eliminarProyectoTarea(t.id))
                }
                variant="danger"
                compact
                loading={busy === `del-t-${t.id}`}
              />
            </Card>
          ))}
        </>
      ) : null}

      {tab === 'GESTION' ? (
        <Card>
          <SectionTitle title="Estado y archivado del proyecto" />
          <FilterChips<EstadoProyecto>
            value={nuevoEstado}
            onChange={setNuevoEstado}
            options={ESTADO_PROYECTO_VALUES.map((e) => ({
              value: e,
              label: ETIQUETA_ESTADO_PROYECTO[e],
            }))}
          />
          {nuevoEstado === 'FINALIZADO' && p.progresoOficial < 100 ? (
            <Field
              label="Justificación de cierre (obligatoria con < 100%)"
              value={justificacionCierre}
              onChangeText={setJustificacionCierre}
              multiline
            />
          ) : null}
          <View style={styles.actionsRow}>
            <ActionButton
              label="Actualizar estado"
              onPress={() =>
                void runAction('estado', () =>
                  apiV1.proyectoGestion(p.id, {
                    accion: 'ESTADO',
                    estado: nuevoEstado,
                    justificacionCierre: justificacionCierre.trim() || undefined,
                  }),
                )
              }
              loading={busy === 'estado'}
              compact
            />
            <ActionButton
              label={p.archivado ? 'Desarchivar proyecto' : 'Archivar proyecto'}
              onPress={() =>
                void runAction('archivar', () =>
                  apiV1.proyectoGestion(p.id, {
                    accion: 'ARCHIVAR',
                    archivado: !p.archivado,
                  }),
                )
              }
              variant="secondary"
              loading={busy === 'archivar'}
              compact
            />
          </View>
        </Card>
      ) : null}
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
  flex1: {
    flex: 1,
    gap: 2,
  },
  title: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.lg,
  },
  subTitle: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
  },
  muted: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  fileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.sm,
  },
  fileName: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  rejectRow: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
  },
});

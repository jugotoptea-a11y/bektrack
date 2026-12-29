import { useState } from 'react';
import { Linking, StyleSheet, Text, View } from 'react-native';
import { useLocalSearchParams } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ESTADO_TAREA,
  ETIQUETA_ROL_PROYECTO,
  EVIDENCIA_PROYECTO_MIMES,
  type EstadoTarea,
} from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate } from '../../../../src/lib/dates';
import {
  openPrivateR2File,
  pickAndPrepareDocument,
  uploadToPresignedR2,
} from '../../../../src/lib/r2-upload';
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

type TabProyecto = 'RESUMEN' | 'ETAPAS' | 'TAREAS';
type EvidenciaMime = (typeof EVIDENCIA_PROYECTO_MIMES)[number];

function isEvidenciaMime(mime: string): mime is EvidenciaMime {
  return (EVIDENCIA_PROYECTO_MIMES as readonly string[]).includes(mime);
}

export default function BecarioProyectoDetalleScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabProyecto>('RESUMEN');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [enlaceEtapaId, setEnlaceEtapaId] = useState<string | null>(null);
  const [urlExterna, setUrlExterna] = useState('');

  const query = useQuery({
    queryKey: ['proyectos', 'detalle', id],
    queryFn: async () => (await apiV1.proyectoDetalle(id)).data,
    enabled: Boolean(id),
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['proyectos', 'detalle', id] });
    await queryClient.invalidateQueries({ queryKey: ['becario', 'proyectos'] });
  }

  async function handleUploadEvidence(etapaId: string) {
    if (!id) return;
    setBanner(null);
    setBusyId(`upload-${etapaId}`);
    try {
      const picked = await pickAndPrepareDocument({
        types: [
          'application/pdf',
          'image/*',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        ],
      });
      if (!picked) return;
      if (!isEvidenciaMime(picked.mime)) {
        setBanner({
          tone: 'error',
          text: 'Formato no permitido. Usa PDF, imagen o DOCX/XLSX/PPTX (máx. 3 MB).',
        });
        return;
      }
      const intentRes = await apiV1.proyectoEvidenciaUploadIntent(id, {
        etapaId,
        nombreArchivo: picked.name,
        mime: picked.mime,
        tamano: picked.size,
      });
      await uploadToPresignedR2(intentRes.data, picked);
      const commitRes = await apiV1.proyectoEvidenciaUploadCommit(id, {
        intentId: intentRes.data.intentId,
        etapaId,
        nombreArchivo: picked.name,
      });
      setBanner({ tone: 'ok', text: commitRes.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'No se pudo subir la evidencia.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSaveLink(etapaId: string) {
    if (!id) return;
    setBanner(null);
    setBusyId(`link-${etapaId}`);
    try {
      const res = await apiV1.proyectoEvidenciaEnlace(id, {
        etapaId,
        urlExterna: urlExterna.trim(),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setUrlExterna('');
      setEnlaceEtapaId(null);
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'Enlace inválido. Usa una URL https:// válida.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleSendToReview(etapaId: string) {
    if (!id) return;
    setBanner(null);
    setBusyId(`rev-${etapaId}`);
    try {
      const res = await apiV1.enviarEtapaRevision(id, etapaId);
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo enviar la etapa a revisión.',
      });
    } finally {
      setBusyId(null);
    }
  }

  async function handleUpdateTask(tareaId: string, estado: EstadoTarea) {
    setBanner(null);
    setBusyId(`task-${tareaId}`);
    try {
      const res = await apiV1.actualizarProyectoTarea(tareaId, { estado });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo actualizar el estado de la tarea.',
      });
    } finally {
      setBusyId(null);
    }
  }

  if (query.isLoading) {
    return (
      <ScreenScroll>
        <LoadingState message="Cargando ficha del proyecto..." />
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
            label={ETIQUETA_ESTADO_PROYECTO[p.estado]}
            tone={p.estado === 'FINALIZADO' ? 'green' : 'auburn'}
          />
        </View>
        {p.miRolProyecto ? (
          <Badge label={`Tu rol: ${ETIQUETA_ROL_PROYECTO[p.miRolProyecto]}`} tone="gold" />
        ) : null}
        <ProgressBar percentage={p.progresoOficial} />
        <RowItem
          label="Avance oficial"
          value={`${p.progresoOficial}% (${p.aprobadas}/${p.totalEtapas} etapas aprobadas)`}
        />
        <RowItem
          label="Periodo"
          value={p.periodo ? `${p.periodo.codigo} · ${p.periodo.nombre}` : 'Sin periodo'}
        />
        <RowItem
          label="Cronograma"
          value={`${formatShortDate(p.fechaInicioIso)} → ${formatShortDate(p.fechaFinIso)}`}
        />
      </Card>

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <FilterChips<TabProyecto>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'RESUMEN', label: 'Resumen y equipo' },
          { value: 'ETAPAS', label: `Etapas (${p.etapas.length})` },
          { value: 'TAREAS', label: `Tareas (${p.tareas.length})` },
        ]}
      />

      {tab === 'RESUMEN' ? (
        <>
          <Card>
            <SectionTitle title="Objetivo y alcance" />
            <Text style={styles.label}>Objetivo</Text>
            <Text style={styles.body}>{p.objetivo}</Text>
            <Text style={styles.label}>Alcance</Text>
            <Text style={styles.body}>{p.alcance}</Text>
            {p.observaciones ? (
              <>
                <Text style={styles.label}>Observaciones</Text>
                <Text style={styles.body}>{p.observaciones}</Text>
              </>
            ) : null}
          </Card>

          <Card>
            <SectionTitle title={`Equipo (${p.miembros.length})`} />
            {p.miembros.length === 0 ? (
              <EmptyState title="Sin integrantes registrados" />
            ) : (
              p.miembros.map((m) => (
                <View key={m.id} style={styles.memberRow}>
                  <View style={styles.memberInfo}>
                    <Text style={styles.memberName}>{m.nombre}</Text>
                    <Text style={styles.muted}>
                      Vinculado: {formatShortDate(m.fechaVinculacionIso)}
                    </Text>
                  </View>
                  <Badge label={ETIQUETA_ROL_PROYECTO[m.rol]} tone="neutral" />
                </View>
              ))
            )}
          </Card>
        </>
      ) : null}

      {tab === 'ETAPAS' ? (
        p.etapas.length === 0 ? (
          <EmptyState title="Sin etapas definidas" />
        ) : (
          p.etapas.map((etapa) => {
            const archivosEtapa = p.archivos.filter((a) => a.etapaId === etapa.id);
            const canEditEtapa = p.puedeCargarEvidencias && etapa.estado !== 'APROBADO';

            return (
              <Card key={etapa.id}>
                <View style={styles.header}>
                  <Text style={styles.etapaTitle}>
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
                {etapa.fechaLimiteIso ? (
                  <RowItem label="Fecha límite" value={formatShortDate(etapa.fechaLimiteIso)} />
                ) : null}
                {etapa.observacionAdmin ? (
                  <StatusBanner
                    tone={etapa.estado === 'RECHAZADO' ? 'error' : 'info'}
                    message={`Observación OP-A: ${etapa.observacionAdmin}`}
                  />
                ) : null}

                {archivosEtapa.map((arch) => (
                  <View key={arch.id} style={styles.fileRow}>
                    <View style={styles.memberInfo}>
                      <Text style={styles.fileName}>{arch.nombre}</Text>
                      <Text style={styles.muted}>Subido por {arch.subidoPorNombre}</Text>
                    </View>
                    <ActionButton
                      label="Abrir"
                      onPress={() => {
                        if (arch.esArchivoR2) {
                          void openPrivateR2File('proyecto', arch.id, 'ver').catch((e) =>
                            setBanner({
                              tone: 'error',
                              text:
                                e instanceof Error
                                  ? e.message
                                  : 'No se pudo abrir la evidencia.',
                            }),
                          );
                        } else if (arch.urlExterna) {
                          void Linking.openURL(arch.urlExterna);
                        }
                      }}
                      variant="ghost"
                      compact
                    />
                  </View>
                ))}

                {canEditEtapa ? (
                  <View style={styles.actionsRow}>
                    <ActionButton
                      label="Subir archivo"
                      onPress={() => void handleUploadEvidence(etapa.id)}
                      variant="secondary"
                      compact
                      loading={busyId === `upload-${etapa.id}`}
                    />
                    <ActionButton
                      label="Añadir enlace"
                      onPress={() =>
                        setEnlaceEtapaId((cur) => (cur === etapa.id ? null : etapa.id))
                      }
                      variant="secondary"
                      compact
                    />
                    {etapa.estado === 'CARGADO' || etapa.estado === 'RECHAZADO' ? (
                      <ActionButton
                        label="Enviar a revisión"
                        onPress={() => void handleSendToReview(etapa.id)}
                        compact
                        loading={busyId === `rev-${etapa.id}`}
                      />
                    ) : null}
                  </View>
                ) : null}

                {enlaceEtapaId === etapa.id ? (
                  <View style={styles.linkForm}>
                    <Field
                      label="Enlace externo (https://)"
                      value={urlExterna}
                      onChangeText={setUrlExterna}
                      placeholder="https://drive.google.com/..."
                      autoCapitalize="none"
                      keyboardType="url"
                    />
                    <ActionButton
                      label="Guardar enlace"
                      onPress={() => void handleSaveLink(etapa.id)}
                      loading={busyId === `link-${etapa.id}`}
                      compact
                    />
                  </View>
                ) : null}
              </Card>
            );
          })
        )
      ) : null}

      {tab === 'TAREAS' ? (
        p.tareas.length === 0 ? (
          <EmptyState
            title="Sin tareas asignadas"
            description="Directiva OP-A puede asignar tareas específicas dentro de este proyecto."
          />
        ) : (
          p.tareas.map((t) => (
            <Card key={t.id}>
              <View style={styles.header}>
                <Text style={styles.etapaTitle}>{t.titulo}</Text>
                <Badge
                  label={t.vencida ? 'Vencida' : ETIQUETA_ESTADO_TAREA[t.estado]}
                  tone={
                    t.vencida
                      ? 'auburn'
                      : t.estado === 'COMPLETADA'
                        ? 'green'
                        : t.estado === 'EN_PROGRESO'
                          ? 'gold'
                          : 'neutral'
                  }
                />
              </View>
              {t.descripcion ? <Text style={styles.body}>{t.descripcion}</Text> : null}
              <RowItem label="Responsable" value={t.asignadoANombre} />
              <RowItem label="Fecha límite" value={formatShortDate(t.fechaLimiteIso)} />
              <View style={styles.actionsRow}>
                {(['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA'] as const).map((est) => (
                  <ActionButton
                    key={est}
                    label={ETIQUETA_ESTADO_TAREA[est]}
                    onPress={() => void handleUpdateTask(t.id, est)}
                    variant={t.estado === est ? 'primary' : 'secondary'}
                    compact
                    disabled={t.estado === est}
                    loading={busyId === `task-${t.id}`}
                  />
                ))}
              </View>
            </Card>
          ))
        )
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
  title: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.lg,
  },
  etapaTitle: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  label: {
    color: colors.muted,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
    marginTop: spacing.xs,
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
  memberRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
  },
  memberInfo: {
    flex: 1,
    gap: 2,
  },
  memberName: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.sm,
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
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  linkForm: {
    marginTop: spacing.xs,
    gap: spacing.sm,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
  },
});

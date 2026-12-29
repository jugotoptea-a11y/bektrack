import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { ActaAdminFila } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate, todayBogotaYmd } from '../../../../src/lib/dates';
import type { PreparedLocalFile } from '../../../../src/lib/media-compress';
import {
  openPrivateR2File,
  pickAndPrepareDocument,
  uploadToPresignedR2,
} from '../../../../src/lib/r2-upload';
import { downloadAndShareExcel } from '../../../../src/lib/share-export';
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
  RowItem,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, radius, spacing, typography } from '../../../../src/theme/tokens';

type TabAdminDisc = 'EXCUSAS' | 'LLAMADOS' | 'ACTAS';

export default function AdminDisciplinaScreen() {
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<TabAdminDisc>('EXCUSAS');
  const [incluirAnulados, setIncluirAnulados] = useState(false);
  const [search, setSearch] = useState('');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  // Revisión excusa
  const [obsExcusa, setObsExcusa] = useState<Record<string, string>>({});

  // Emitir llamado manual
  const [showLlamadoForm, setShowLlamadoForm] = useState(false);
  const [becarioLlamadoId, setBecarioLlamadoId] = useState('');
  const [motivoLlamado, setMotivoLlamado] = useState('');
  const [motivoLevantar, setMotivoLevantar] = useState<Record<string, string>>({});

  // Emitir / editar acta PDF
  const [editingActa, setEditingActa] = useState<ActaAdminFila | null>(null);
  const [actaFecha, setActaFecha] = useState(() => todayBogotaYmd());
  const [actaLlamados, setActaLlamados] = useState<string[]>([]);
  const [actaVisible, setActaVisible] = useState(true);
  const [actaPdf, setActaPdf] = useState<PreparedLocalFile | null>(null);
  const [revocarTargetId, setRevocarTargetId] = useState<string | null>(null);
  const [motivoRevocar, setMotivoRevocar] = useState('');

  const query = useQuery({
    queryKey: ['admin', 'disciplina', periodo, incluirAnulados],
    queryFn: async () =>
      (await apiV1.disciplinaAdmin({ periodo, incluirAnulados })).data,
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'disciplina'] });
    await queryClient.invalidateQueries({ queryKey: ['admin', 'inicio'] });
  }

  async function handleRevisarExcusa(id: string, decision: 'APROBADA' | 'RECHAZADA') {
    setBanner(null);
    setBusy(`ex-${id}`);
    try {
      const res = await apiV1.revisarExcusa(id, {
        decision,
        observacion: obsExcusa[id]?.trim() || undefined,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo revisar la excusa.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleEmitirLlamado() {
    setBanner(null);
    if (!becarioLlamadoId || motivoLlamado.trim().length < 5) {
      setBanner({ tone: 'error', text: 'Selecciona un becario y escribe el motivo.' });
      return;
    }
    setBusy('new-llamado');
    try {
      const res = await apiV1.emitirLlamadoManual({
        becarioId: becarioLlamadoId,
        motivo: motivoLlamado.trim(),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setMotivoLlamado('');
      setShowLlamadoForm(false);
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo emitir el llamado.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleLevantarLlamado(id: string) {
    const motivo = motivoLevantar[id]?.trim() ?? '';
    if (motivo.length < 3) {
      setBanner({ tone: 'error', text: 'Escribe el motivo para levantar el llamado.' });
      return;
    }
    setBanner(null);
    setBusy(`lev-${id}`);
    try {
      const res = await apiV1.levantarLlamado(id, { motivoAnulacion: motivo });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo levantar el llamado.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handlePickActaPdf() {
    setBanner(null);
    try {
      const file = await pickAndPrepareDocument({ types: ['application/pdf'] });
      if (!file) return;
      if (file.mime !== 'application/pdf') {
        setBanner({ tone: 'error', text: 'El acta debe ser un archivo PDF.' });
        return;
      }
      setActaPdf(file);
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo seleccionar el PDF.',
      });
    }
  }

  async function handleEmitirActa() {
    if (!editingActa) return;
    if (actaLlamados.length !== 3) {
      setBanner({
        tone: 'error',
        text: 'Debes seleccionar exactamente 3 llamados vigentes libres.',
      });
      return;
    }
    if (!editingActa.tienePdf && !actaPdf) {
      setBanner({ tone: 'error', text: 'Selecciona el archivo PDF del acta (máx. 3 MB).' });
      return;
    }

    setBanner(null);
    setBusy('emitir-acta');
    try {
      let intentId: string | null = null;
      let nombreArchivo: string | undefined;
      if (actaPdf) {
        const intentRes = await apiV1.actaUploadIntent({
          actaId: editingActa.id,
          nombreArchivo: actaPdf.name,
          mime: 'application/pdf',
          tamano: actaPdf.size,
        });
        await uploadToPresignedR2(intentRes.data, actaPdf);
        intentId = intentRes.data.intentId;
        nombreArchivo = actaPdf.name;
      }

      const commitRes = await apiV1.actaUploadCommit({
        actaId: editingActa.id,
        intentId,
        nombreArchivo,
        fechaGeneracion: actaFecha.trim(),
        llamadoIds: actaLlamados,
        visibleBecario: actaVisible,
      });
      setBanner({ tone: 'ok', text: commitRes.data.mensaje });
      setEditingActa(null);
      setActaPdf(null);
      setActaLlamados([]);
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo emitir el acta.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleExport(tipo: 'actas' | 'llamados') {
    setBanner(null);
    setBusy(`exp-${tipo}`);
    try {
      const code = periodo ?? query.data?.periodo?.codigo;
      const params = new URLSearchParams({ tipo });
      if (code) params.set('periodo', code);
      if (incluirAnulados) params.set('incluirAnulados', 'true');
      await downloadAndShareExcel({
        path: `/api/v1/exportar/disciplina?${params.toString()}`,
        filename: `${tipo}-${code ?? 'actual'}.xlsx`,
        dialogTitle: `Compartir ${tipo} (Excel)`,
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

  const data = query.data;
  const term = search.trim().toLowerCase();

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Excusas y Disciplina (Admin)"
        subtitle="Revisión de excusas, llamados vigentes y actas PDF"
        right={
          <ActionButton
            label={incluirAnulados ? 'Ocultar anul.' : 'Ver anul.'}
            onPress={() => setIncluirAnulados((v) => !v)}
            variant="secondary"
            compact
          />
        }
      />

      {data?.periodosVisibles ? (
        <PeriodPicker
          periodos={data.periodosVisibles}
          selectedCode={periodo ?? data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      <FilterChips<TabAdminDisc>
        value={tab}
        onChange={setTab}
        options={[
          { value: 'EXCUSAS', label: `Excusas (${data?.excusas.length ?? 0})` },
          { value: 'LLAMADOS', label: `Llamados (${data?.llamados.length ?? 0})` },
          { value: 'ACTAS', label: `Actas (${data?.actas.length ?? 0})` },
        ]}
      />

      <Field
        label="Buscar becario"
        value={search}
        onChangeText={setSearch}
        placeholder="Nombre o documento..."
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {query.isLoading ? (
        <LoadingState message="Cargando panel disciplinario..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudo cargar Disciplina.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !data ? null : (
        <>
          {tab === 'EXCUSAS' ? (
            data.excusas
              .filter(
                (e) =>
                  !term ||
                  e.becarioNombre.toLowerCase().includes(term) ||
                  e.documento.toLowerCase().includes(term),
              )
              .map((ex) => (
                <Card key={ex.id}>
                  <View style={styles.header}>
                    <View style={styles.flex1}>
                      <Text style={styles.title}>{ex.becarioNombre}</Text>
                      <Text style={styles.muted}>
                        {ex.documento} · {formatShortDate(ex.creadoEnIso)}
                      </Text>
                    </View>
                    <Badge
                      label={ex.estado}
                      tone={
                        ex.estado === 'APROBADA'
                          ? 'green'
                          : ex.estado === 'RECHAZADA'
                            ? 'auburn'
                            : 'gold'
                      }
                    />
                  </View>
                  {ex.origenTitulo ? <RowItem label="Origen" value={ex.origenTitulo} /> : null}
                  <Text style={styles.body}>{ex.motivo}</Text>
                  <ActionButton
                    label={`Ver soporte (${ex.soporteNombre})`}
                    onPress={() => void openPrivateR2File('excusa', ex.id, 'ver')}
                    variant="ghost"
                    compact
                  />
                  {ex.estado === 'PENDIENTE' ? (
                    <>
                      <Field
                        label="Observación (opcional)"
                        value={obsExcusa[ex.id] ?? ''}
                        onChangeText={(v) =>
                          setObsExcusa((prev) => ({ ...prev, [ex.id]: v }))
                        }
                        placeholder="Comentario para el becario..."
                      />
                      <View style={styles.actionsRow}>
                        <ActionButton
                          label="Aprobar"
                          onPress={() => void handleRevisarExcusa(ex.id, 'APROBADA')}
                          compact
                          loading={busy === `ex-${ex.id}`}
                        />
                        <ActionButton
                          label="Rechazar"
                          onPress={() => void handleRevisarExcusa(ex.id, 'RECHAZADA')}
                          variant="danger"
                          compact
                          loading={busy === `ex-${ex.id}`}
                        />
                      </View>
                    </>
                  ) : null}
                </Card>
              ))
          ) : null}

          {tab === 'LLAMADOS' ? (
            <>
              <View style={styles.actionsRow}>
                <ActionButton
                  label={showLlamadoForm ? 'Cerrar' : 'Emitir llamado'}
                  onPress={() => setShowLlamadoForm((v) => !v)}
                  variant={showLlamadoForm ? 'secondary' : 'primary'}
                  compact
                />
                <ActionButton
                  label="Exportar Excel"
                  onPress={() => void handleExport('llamados')}
                  variant="secondary"
                  compact
                  loading={busy === 'exp-llamados'}
                />
              </View>

              {showLlamadoForm ? (
                <Card>
                  <SectionTitle title="Emitir llamado manual" />
                  <FilterChips<string>
                    value={becarioLlamadoId}
                    onChange={setBecarioLlamadoId}
                    options={data.becariosActivos.slice(0, 40).map((b) => ({
                      value: b.id,
                      label: `${b.nombre} (${b.documento})`,
                    }))}
                  />
                  <Field
                    label="Motivo del llamado"
                    value={motivoLlamado}
                    onChangeText={setMotivoLlamado}
                    multiline
                    placeholder="Describe el incumplimiento o situación..."
                  />
                  <ActionButton
                    label="Registrar llamado"
                    onPress={() => void handleEmitirLlamado()}
                    loading={busy === 'new-llamado'}
                  />
                </Card>
              ) : null}

              {data.llamados
                .filter(
                  (l) =>
                    !term ||
                    l.becarioNombre.toLowerCase().includes(term) ||
                    l.documento.toLowerCase().includes(term),
                )
                .map((l) => (
                  <Card key={l.id}>
                    <View style={styles.header}>
                      <View style={styles.flex1}>
                        <Text style={styles.title}>{l.becarioNombre}</Text>
                        <Text style={styles.muted}>
                          {l.documento} · Promo {l.promocion} · {l.tipoEvento}
                        </Text>
                      </View>
                      <Badge
                        label={l.estado}
                        tone={l.estado === 'VIGENTE' ? 'auburn' : 'muted'}
                      />
                    </View>
                    <Text style={styles.body}>{l.motivo}</Text>
                    <RowItem label="Fecha" value={formatShortDate(l.fechaIso)} />
                    {l.estado === 'VIGENTE' && !l.vinculadoActaActiva ? (
                      <>
                        <Field
                          label="Motivo para levantar"
                          value={motivoLevantar[l.id] ?? ''}
                          onChangeText={(v) =>
                            setMotivoLevantar((prev) => ({ ...prev, [l.id]: v }))
                          }
                          placeholder="Ej. Justificación aprobada"
                        />
                        <ActionButton
                          label="Levantar llamado"
                          onPress={() => void handleLevantarLlamado(l.id)}
                          variant="secondary"
                          compact
                          loading={busy === `lev-${l.id}`}
                        />
                      </>
                    ) : l.vinculadoActaActiva ? (
                      <Badge label="Vinculado a acta activa" tone="gold" />
                    ) : null}
                  </Card>
                ))}
            </>
          ) : null}

          {tab === 'ACTAS' ? (
            <>
              <ActionButton
                label="Exportar Actas (Excel)"
                onPress={() => void handleExport('actas')}
                variant="secondary"
                compact
                loading={busy === 'exp-actas'}
              />

              {editingActa ? (
                <Card style={styles.editCard}>
                  <SectionTitle
                    title={`Emitir Acta — ${editingActa.becarioNombre}`}
                    subtitle="Selecciona PDF (<= 3 MB) y exactamente 3 llamados vigentes libres"
                    right={
                      <ActionButton
                        label="Cerrar"
                        onPress={() => setEditingActa(null)}
                        variant="secondary"
                        compact
                      />
                    }
                  />
                  <Field
                    label="Fecha del acta (YYYY-MM-DD)"
                    value={actaFecha}
                    onChangeText={setActaFecha}
                  />
                  <ActionButton
                    label={actaPdf ? `PDF: ${actaPdf.name}` : 'Seleccionar PDF del acta'}
                    onPress={() => void handlePickActaPdf()}
                    variant="secondary"
                    compact
                  />
                  <Text style={styles.muted}>
                    Llamados seleccionados: {actaLlamados.length} / 3
                  </Text>
                  <View style={styles.chipWrap}>
                    {data.llamados
                      .filter(
                        (l) =>
                          l.becarioId === editingActa.becarioId &&
                          l.estado === 'VIGENTE' &&
                          (l.actaActivaId === null || l.actaActivaId === editingActa.id),
                      )
                      .map((l) => {
                        const sel = actaLlamados.includes(l.id);
                        return (
                          <Pressable
                            key={l.id}
                            onPress={() =>
                              setActaLlamados((prev) =>
                                prev.includes(l.id)
                                  ? prev.filter((x) => x !== l.id)
                                  : prev.length < 3
                                    ? [...prev, l.id]
                                    : prev,
                              )
                            }
                            style={[styles.pickChip, sel ? styles.pickChipActive : null]}
                          >
                            <Text
                              style={[
                                styles.pickChipText,
                                sel ? styles.pickChipTextActive : null,
                              ]}
                            >
                              {l.fechaIso} · {l.motivo.slice(0, 28)}
                            </Text>
                          </Pressable>
                        );
                      })}
                  </View>
                  <ActionButton
                    label={actaVisible ? 'Visible al becario: Sí' : 'Visible al becario: No'}
                    onPress={() => setActaVisible((v) => !v)}
                    variant="ghost"
                    compact
                  />
                  <ActionButton
                    label="Confirmar y emitir acta"
                    onPress={() => void handleEmitirActa()}
                    loading={busy === 'emitir-acta'}
                  />
                </Card>
              ) : null}

              {data.actas.length === 0 ? (
                <EmptyState title="Sin actas de compromiso en este periodo" />
              ) : (
                data.actas
                  .filter(
                    (a) =>
                      !term ||
                      a.becarioNombre.toLowerCase().includes(term) ||
                      a.documento.toLowerCase().includes(term),
                  )
                  .map((a) => (
                    <Card key={a.id}>
                      <View style={styles.header}>
                        <View style={styles.flex1}>
                          <Text style={styles.title}>{a.becarioNombre}</Text>
                          <Text style={styles.muted}>
                            {a.documento} · Aparición #{a.numeroAparicion ?? '—'}
                          </Text>
                        </View>
                        <Badge
                          label={a.estadoEtiqueta}
                          tone={
                            a.estado === 'FIRMADA'
                              ? 'green'
                              : a.estado === 'ANULADA'
                                ? 'muted'
                                : 'auburn'
                          }
                        />
                      </View>
                      <RowItem label="Fecha" value={formatShortDate(a.fechaIso)} />
                      <RowItem
                        label="Visible al becario"
                        value={a.visibleBecario ? 'Sí' : 'No'}
                      />
                      <View style={styles.actionsRow}>
                        {a.tienePdf ? (
                          <ActionButton
                            label="Ver PDF"
                            onPress={() => void openPrivateR2File('acta', a.id, 'ver')}
                            variant="ghost"
                            compact
                          />
                        ) : null}
                        {a.estado === 'PENDIENTE' && !a.revocada && !a.visibleBecario ? (
                          <ActionButton
                            label={a.tienePdf ? 'Editar emisión' : 'Subir PDF y emitir'}
                            onPress={() => {
                              setEditingActa(a);
                              setActaFecha(a.fechaGeneracionIso ?? todayBogotaYmd());
                              setActaLlamados(a.llamadosVinculadosIds);
                              setActaVisible(true);
                              setActaPdf(null);
                            }}
                            compact
                          />
                        ) : null}
                        {a.tienePdf && !a.revocada && a.estado !== 'ANULADA' ? (
                          <ActionButton
                            label={a.visibleBecario ? 'Ocultar' : 'Mostrar a becario'}
                            onPress={() => {
                              setBusy(`vis-${a.id}`);
                              void apiV1
                                .cambiarVisibilidadActa(a.id, { visible: !a.visibleBecario })
                                .then((r) => {
                                  setBanner({ tone: 'ok', text: r.data.mensaje });
                                  return refresh();
                                })
                                .catch((e) =>
                                  setBanner({
                                    tone: 'error',
                                    text:
                                      e instanceof ApiClientError
                                        ? e.message
                                        : 'No se pudo cambiar visibilidad.',
                                  }),
                                )
                                .finally(() => setBusy(null));
                            }}
                            variant="secondary"
                            compact
                            loading={busy === `vis-${a.id}`}
                          />
                        ) : null}
                        {a.estado === 'PENDIENTE' && a.emitida && !a.revocada ? (
                          <ActionButton
                            label="Marcar firmada"
                            onPress={() => {
                              setBusy(`firm-${a.id}`);
                              void apiV1
                                .marcarActaFirmada(a.id, {})
                                .then((r) => {
                                  setBanner({ tone: 'ok', text: r.data.mensaje });
                                  return refresh();
                                })
                                .catch((e) =>
                                  setBanner({
                                    tone: 'error',
                                    text:
                                      e instanceof ApiClientError
                                        ? e.message
                                        : 'No se pudo marcar firmada.',
                                  }),
                                )
                                .finally(() => setBusy(null));
                            }}
                            variant="secondary"
                            compact
                            loading={busy === `firm-${a.id}`}
                          />
                        ) : null}
                        {a.estado !== 'ANULADA' && !a.revocada && (a.emitida || a.estado === 'FIRMADA') ? (
                          <ActionButton
                            label="Revocar"
                            onPress={() => {
                              setRevocarTargetId((cur) => (cur === a.id ? null : a.id));
                              setMotivoRevocar('');
                            }}
                            variant="danger"
                            compact
                          />
                        ) : null}
                      </View>

                      {revocarTargetId === a.id ? (
                        <View style={styles.revocarBox}>
                          <Field
                            label="Motivo de revocación"
                            value={motivoRevocar}
                            onChangeText={setMotivoRevocar}
                            placeholder="Ej. Corrección de documento o llamado levantado"
                          />
                          <ActionButton
                            label="Confirmar revocación"
                            onPress={() => {
                              setBusy(`rev-${a.id}`);
                              void apiV1
                                .revocarActa(a.id, {
                                  motivo: motivoRevocar.trim(),
                                  recrearBorrador: false,
                                })
                                .then((r) => {
                                  setBanner({ tone: 'ok', text: r.data.mensaje });
                                  setRevocarTargetId(null);
                                  return refresh();
                                })
                                .catch((e) =>
                                  setBanner({
                                    tone: 'error',
                                    text:
                                      e instanceof ApiClientError
                                        ? e.message
                                        : 'No se pudo revocar el acta.',
                                  }),
                                )
                                .finally(() => setBusy(null));
                            }}
                            variant="danger"
                            compact
                            loading={busy === `rev-${a.id}`}
                          />
                        </View>
                      ) : null}
                    </Card>
                  ))
              )}
            </>
          ) : null}
        </>
      )}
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
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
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
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  editCard: {
    borderColor: colors.auburn,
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
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  pickChipActive: {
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
  revocarBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
});

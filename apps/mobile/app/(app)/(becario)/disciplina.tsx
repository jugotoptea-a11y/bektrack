import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  SOPORTE_EXCUSA_MIMES,
  type ActaBecarioItem,
} from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatShortDate } from '../../../src/lib/dates';
import type { PreparedLocalFile } from '../../../src/lib/media-compress';
import {
  openPrivateR2File,
  pickAndPrepareDocument,
  uploadToPresignedR2,
} from '../../../src/lib/r2-upload';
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
} from '../../../src/components/ui';
import { colors, radius, spacing, typography } from '../../../src/theme/tokens';

type TabDisciplina = 'LLAMADOS' | 'EXCUSAS' | 'ACTAS';
type TipoOrigenExcusa = 'GENERAL' | 'EVENTO' | 'STAFF';

type SoporteMime = (typeof SOPORTE_EXCUSA_MIMES)[number];

function isSoporteMime(mime: string): mime is SoporteMime {
  return (SOPORTE_EXCUSA_MIMES as readonly string[]).includes(mime);
}

export default function BecarioDisciplinaScreen() {
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<TabDisciplina>('LLAMADOS');
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  // Estado formulario radicar excusa (2 pasos: tipo -> evento/jornada)
  const [showExcusaForm, setShowExcusaForm] = useState(false);
  const [tipoOrigen, setTipoOrigen] = useState<TipoOrigenExcusa>('GENERAL');
  const [eventoId, setEventoId] = useState<string>('');
  const [jornadaStaffId, setJornadaStaffId] = useState<string>('');
  const [motivo, setMotivo] = useState('');
  const [archivo, setArchivo] = useState<PreparedLocalFile | null>(null);
  const [submittingExcusa, setSubmittingExcusa] = useState(false);

  // Estado firma de acta
  const [signingActaId, setSigningActaId] = useState<string | null>(null);
  const [acceptedActa, setAcceptedActa] = useState(false);
  const [signingLoading, setSigningLoading] = useState(false);

  const query = useQuery({
    queryKey: ['becario', 'disciplina', periodo],
    queryFn: async () => (await apiV1.becarioDisciplina(periodo)).data,
  });

  async function handlePickSupport() {
    setBanner(null);
    try {
      const picked = await pickAndPrepareDocument({
        types: ['application/pdf', 'image/*'],
      });
      if (!picked) return;
      if (!isSoporteMime(picked.mime)) {
        setBanner({
          tone: 'error',
          text: 'Solo se admiten archivos PDF o imágenes (JPG, PNG, WEBP).',
        });
        return;
      }
      setArchivo(picked);
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo preparar el archivo.',
      });
    }
  }

  async function handleSubmitExcusa() {
    setBanner(null);
    if (!archivo || !isSoporteMime(archivo.mime)) {
      setBanner({ tone: 'error', text: 'Adjunta un soporte válido (PDF o imagen <= 3 MB).' });
      return;
    }
    if (motivo.trim().length < 10) {
      setBanner({
        tone: 'error',
        text: 'Describe el motivo de la excusa (mínimo 10 caracteres).',
      });
      return;
    }

    const selectedEventoId = tipoOrigen === 'EVENTO' && eventoId ? eventoId : null;
    const selectedJornadaId = tipoOrigen === 'STAFF' && jornadaStaffId ? jornadaStaffId : null;

    setSubmittingExcusa(true);
    try {
      const intentRes = await apiV1.excusaUploadIntent({
        nombreArchivo: archivo.name,
        mime: archivo.mime,
        tamano: archivo.size,
        eventoId: selectedEventoId,
        jornadaStaffId: selectedJornadaId,
      });

      await uploadToPresignedR2(intentRes.data, archivo);

      const commitRes = await apiV1.excusaUploadCommit({
        intentId: intentRes.data.intentId,
        nombreArchivo: archivo.name,
        motivo: motivo.trim(),
        eventoId: selectedEventoId,
        jornadaStaffId: selectedJornadaId,
      });

      setBanner({ tone: 'ok', text: commitRes.data.mensaje });
      setMotivo('');
      setArchivo(null);
      setEventoId('');
      setJornadaStaffId('');
      setTipoOrigen('GENERAL');
      setShowExcusaForm(false);
      await queryClient.invalidateQueries({ queryKey: ['becario', 'disciplina'] });
      await queryClient.invalidateQueries({ queryKey: ['becario', 'inicio'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : err instanceof Error
              ? err.message
              : 'No se pudo radicar la excusa.',
      });
    } finally {
      setSubmittingExcusa(false);
    }
  }

  async function handleOpenFile(tipo: 'excusa' | 'acta', id: string, modo: 'ver' | 'descargar') {
    setBanner(null);
    try {
      await openPrivateR2File(tipo, id, modo);
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo abrir el documento privado.',
      });
    }
  }

  async function handleSignActa(acta: ActaBecarioItem) {
    if (!acceptedActa) {
      setBanner({
        tone: 'error',
        text: 'Marca la casilla de confirmación antes de firmar el acta.',
      });
      return;
    }
    setSigningLoading(true);
    setBanner(null);
    try {
      const res = await apiV1.firmarActaBecario(acta.id, {
        aceptacion: true,
        versionDocumento: acta.versionDocumento,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setSigningActaId(null);
      setAcceptedActa(false);
      await queryClient.invalidateQueries({ queryKey: ['becario', 'disciplina'] });
      await queryClient.invalidateQueries({ queryKey: ['becario', 'inicio'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo registrar la firma digital.',
      });
    } finally {
      setSigningLoading(false);
    }
  }

  const data = query.data;
  const llamadosVigentes = (data?.llamados ?? []).filter((l) => l.estado === 'VIGENTE').length;

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Excusas y Disciplina"
        subtitle="Radica excusas con soporte privado, consulta tus llamados y firma actas"
      />

      {data?.periodosVisibles ? (
        <PeriodPicker
          periodos={data.periodosVisibles}
          selectedCode={periodo ?? data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      <View style={styles.summaryRow}>
        <Pressable
          onPress={() => setTab('LLAMADOS')}
          style={[styles.summaryCard, tab === 'LLAMADOS' ? styles.summaryActive : null]}
        >
          <Text style={styles.summaryLabel}>Llamados vigentes</Text>
          <Text style={styles.summaryValue}>{llamadosVigentes}</Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('EXCUSAS')}
          style={[styles.summaryCard, tab === 'EXCUSAS' ? styles.summaryActive : null]}
        >
          <Text style={styles.summaryLabel}>Excusas</Text>
          <Text style={styles.summaryValue}>{data?.excusas.length ?? 0}</Text>
        </Pressable>
        <Pressable
          onPress={() => setTab('ACTAS')}
          style={[styles.summaryCard, tab === 'ACTAS' ? styles.summaryActive : null]}
        >
          <Text style={styles.summaryLabel}>Actas</Text>
          <Text style={styles.summaryValue}>{data?.actas.length ?? 0}</Text>
        </Pressable>
      </View>

      {query.isLoading ? (
        <LoadingState message="Cargando información disciplinaria..." />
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
          {tab === 'LLAMADOS' ? (
            data.llamados.length === 0 ? (
              <EmptyState
                title="Sin llamados de atención"
                description="No registras llamados en el periodo seleccionado."
              />
            ) : (
              data.llamados.map((l) => (
                <Card key={l.id}>
                  <View style={styles.rowHeader}>
                    <Text style={styles.itemTitle}>{l.tipoEvento}</Text>
                    <Badge
                      label={l.estado === 'VIGENTE' ? 'Vigente' : 'Anulado'}
                      tone={l.estado === 'VIGENTE' ? 'auburn' : 'muted'}
                    />
                  </View>
                  <Text style={styles.bodyText}>{l.motivo}</Text>
                  <RowItem label="Fecha" value={formatShortDate(l.fechaIso)} />
                  {l.motivoAnulacion ? (
                    <RowItem label="Motivo anulación" value={l.motivoAnulacion} />
                  ) : null}
                </Card>
              ))
            )
          ) : null}

          {tab === 'EXCUSAS' ? (
            <>
              <ActionButton
                label={showExcusaForm ? 'Ocultar formulario' : 'Radicar nueva excusa'}
                onPress={() => {
                  setShowExcusaForm((v) => !v);
                  setBanner(null);
                }}
                variant={showExcusaForm ? 'secondary' : 'primary'}
              />

              {showExcusaForm ? (
                <Card>
                  <SectionTitle
                    title="Radicar excusa con soporte"
                    subtitle="Las imágenes se comprimen automáticamente (máx. 3 MB)"
                  />

                  <Text style={styles.subLabel}>1. ¿A qué actividad corresponde?</Text>
                  <FilterChips<TipoOrigenExcusa>
                    value={tipoOrigen}
                    onChange={(next) => {
                      setTipoOrigen(next);
                      setEventoId('');
                      setJornadaStaffId('');
                    }}
                    options={[
                      { value: 'GENERAL', label: 'General' },
                      { value: 'EVENTO', label: 'Reunión' },
                      { value: 'STAFF', label: 'Apoyo Staff' },
                    ]}
                  />

                  {tipoOrigen === 'EVENTO' ? (
                    data.opcionesExcusa.eventos.length === 0 ? (
                      <Text style={styles.mutedText}>
                        No hay reuniones recientes disponibles para vincular.
                      </Text>
                    ) : (
                      <FilterChips<string>
                        value={eventoId}
                        onChange={setEventoId}
                        options={data.opcionesExcusa.eventos.map((e) => ({
                          value: e.id,
                          label: `${e.nombre} (${e.fechaIso})`,
                        }))}
                      />
                    )
                  ) : null}

                  {tipoOrigen === 'STAFF' ? (
                    data.opcionesExcusa.jornadasStaff.length === 0 ? (
                      <Text style={styles.mutedText}>
                        No hay jornadas Staff disponibles para vincular.
                      </Text>
                    ) : (
                      <FilterChips<string>
                        value={jornadaStaffId}
                        onChange={setJornadaStaffId}
                        options={data.opcionesExcusa.jornadasStaff.map((j) => ({
                          value: j.id,
                          label: `${j.titulo} (${j.fechaIso})`,
                        }))}
                      />
                    )
                  ) : null}

                  <Field
                    label="2. Motivo de la excusa"
                    value={motivo}
                    onChangeText={setMotivo}
                    placeholder="Explica brevemente el motivo de tu inasistencia..."
                    multiline
                    helper="Si el llamado ya está vinculado a un acta emitida vigente, Directiva debe revocarla primero."
                  />

                  <View style={styles.fileRow}>
                    <ActionButton
                      label={archivo ? 'Cambiar soporte' : 'Seleccionar PDF o imagen'}
                      onPress={() => void handlePickSupport()}
                      variant="secondary"
                      compact
                    />
                    {archivo ? (
                      <Text style={styles.fileInfo}>
                        {archivo.name} ({Math.max(1, Math.round(archivo.size / 1024))} KB)
                      </Text>
                    ) : null}
                  </View>

                  <ActionButton
                    label="Enviar excusa"
                    onPress={() => void handleSubmitExcusa()}
                    loading={submittingExcusa}
                  />
                </Card>
              ) : null}

              {data.excusas.length === 0 ? (
                <EmptyState
                  title="Sin excusas radicadas"
                  description="Aquí podrás hacer seguimiento al estado de tus excusas."
                />
              ) : (
                data.excusas.map((ex) => (
                  <Card key={ex.id}>
                    <View style={styles.rowHeader}>
                      <Text style={styles.itemTitle}>
                        {ex.origenTitulo ?? 'Excusa general'}
                      </Text>
                      <Badge
                        label={
                          ex.estado === 'APROBADA'
                            ? 'Aprobada'
                            : ex.estado === 'RECHAZADA'
                              ? 'Rechazada'
                              : 'Pendiente'
                        }
                        tone={
                          ex.estado === 'APROBADA'
                            ? 'green'
                            : ex.estado === 'RECHAZADA'
                              ? 'auburn'
                              : 'gold'
                        }
                      />
                    </View>
                    <Text style={styles.bodyText}>{ex.motivo}</Text>
                    <RowItem label="Radicada" value={formatShortDate(ex.creadoEnIso)} />
                    <RowItem label="Soporte" value={ex.soporteNombre} />
                    {ex.observacionAdmin ? (
                      <RowItem label="Observación OP-A" value={ex.observacionAdmin} />
                    ) : null}
                    <ActionButton
                      label="Ver soporte"
                      onPress={() => void handleOpenFile('excusa', ex.id, 'ver')}
                      variant="ghost"
                      compact
                    />
                  </Card>
                ))
              )}
            </>
          ) : null}

          {tab === 'ACTAS' ? (
            data.actas.length === 0 ? (
              <EmptyState
                title="Sin actas de compromiso visibles"
                description="Cuando Directiva OP-A emita y habilite un acta aparecerá aquí."
              />
            ) : (
              data.actas.map((acta) => {
                const isSigningThis = signingActaId === acta.id;
                return (
                  <Card key={acta.id}>
                    <View style={styles.rowHeader}>
                      <Text style={styles.itemTitle}>
                        Acta #{acta.numeroAparicion ?? acta.numeroCiclo}
                      </Text>
                      <Badge
                        label={acta.estado === 'FIRMADA' ? 'Firmada' : 'Pendiente firma'}
                        tone={acta.estado === 'FIRMADA' ? 'green' : 'auburn'}
                      />
                    </View>
                    <RowItem label="Fecha" value={formatShortDate(acta.fechaIso)} />
                    {acta.firmadaEnIso ? (
                      <RowItem label="Firmada el" value={formatShortDate(acta.firmadaEnIso)} />
                    ) : null}

                    {acta.llamados.length > 0 ? (
                      <View style={styles.llamadosBox}>
                        <Text style={styles.subLabel}>Llamados vinculados:</Text>
                        {acta.llamados.map((l) => (
                          <Text key={l.id} style={styles.mutedText}>
                            • {formatShortDate(l.fechaIso)} ({l.tipoEvento}): {l.motivo}
                          </Text>
                        ))}
                      </View>
                    ) : null}

                    <View style={styles.actionsRow}>
                      {acta.tienePdf ? (
                        <ActionButton
                          label="Visualizar PDF"
                          onPress={() => void handleOpenFile('acta', acta.id, 'ver')}
                          variant="secondary"
                          compact
                        />
                      ) : null}
                      {acta.puedeFirmar && !isSigningThis ? (
                        <ActionButton
                          label="Firmar acta"
                          onPress={() => {
                            setSigningActaId(acta.id);
                            setAcceptedActa(false);
                            setBanner(null);
                          }}
                          compact
                        />
                      ) : null}
                    </View>

                    {isSigningThis ? (
                      <View style={styles.signBox}>
                        <Pressable
                          onPress={() => setAcceptedActa((v) => !v)}
                          accessibilityRole="checkbox"
                          style={styles.checkboxRow}
                        >
                          <View
                            style={[
                              styles.checkbox,
                              acceptedActa ? styles.checkboxChecked : null,
                            ]}
                          >
                            {acceptedActa ? <Text style={styles.checkMark}>✓</Text> : null}
                          </View>
                          <Text style={styles.checkboxLabel}>
                            Confirmo que leí el PDF del acta de compromiso y registro mi firma
                            digital institucional.
                          </Text>
                        </Pressable>
                        <View style={styles.actionsRow}>
                          <ActionButton
                            label="Confirmar firma"
                            onPress={() => void handleSignActa(acta)}
                            loading={signingLoading}
                            compact
                          />
                          <ActionButton
                            label="Cancelar"
                            onPress={() => {
                              setSigningActaId(null);
                              setAcceptedActa(false);
                            }}
                            variant="secondary"
                            compact
                          />
                        </View>
                      </View>
                    ) : null}
                  </Card>
                );
              })
            )
          ) : null}
        </>
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  summaryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  summaryCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.borderLight,
    padding: spacing.md,
    gap: 2,
  },
  summaryActive: {
    borderColor: colors.auburn,
    backgroundColor: '#fff8f8',
  },
  summaryLabel: {
    color: colors.muted,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: 11,
  },
  summaryValue: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.xl,
    fontVariant: ['tabular-nums'],
  },
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  itemTitle: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  bodyText: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  subLabel: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  mutedText: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  fileRow: {
    gap: spacing.xs,
  },
  fileInfo: {
    color: colors.successText,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  llamadosBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.sm,
    gap: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  signBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.auburn,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checkboxChecked: {
    backgroundColor: colors.auburn,
  },
  checkMark: {
    color: colors.white,
    fontFamily: typography.fontFamily.bold,
    fontSize: 13,
  },
  checkboxLabel: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
    lineHeight: 18,
  },
});

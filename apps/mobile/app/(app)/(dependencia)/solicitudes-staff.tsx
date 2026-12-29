import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { JornadaSolicitudItem, SolicitudStaffItem } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatTimeRange, todayBogotaYmd } from '../../../src/lib/dates';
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

interface JornadaDraft {
  key: string;
  fecha: string;
  horaInicio: string;
  horaFin: string;
  cantidadRequerida: string;
}

const HORAS_OPCIONES = [
  '07:00 AM',
  '08:00 AM',
  '09:00 AM',
  '10:00 AM',
  '12:00 PM',
  '02:00 PM',
  '04:00 PM',
  '06:00 PM',
];

function createEmptyJornada(idx: number): JornadaDraft {
  return {
    key: `j-${Date.now()}-${idx}`,
    fecha: todayBogotaYmd(),
    horaInicio: '08:00 AM',
    horaFin: '12:00 PM',
    cantidadRequerida: '2',
  };
}

export default function DependenciaSolicitudesStaffScreen() {
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [showCreate, setShowCreate] = useState(false);
  const [nombreEvento, setNombreEvento] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [jornadas, setJornadas] = useState<JornadaDraft[]>(() => [createEmptyJornada(1)]);
  const [creating, setCreating] = useState(false);

  // Evaluación 1-5 por jornada
  const [evalTarget, setEvalTarget] = useState<{
    solicitudId: string;
    jornada: JornadaSolicitudItem;
  } | null>(null);
  const [ratings, setRatings] = useState<Record<string, number>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savingEval, setSavingEval] = useState(false);

  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['dependencia', 'staff', periodo],
    queryFn: async () => (await apiV1.solicitudesStaff(periodo)).data,
  });

  function openEvaluacion(sol: SolicitudStaffItem, jornada: JornadaSolicitudItem) {
    const initialRatings: Record<string, number> = {};
    const initialNotes: Record<string, string> = {};
    for (const a of jornada.asignados) {
      initialRatings[a.id] = a.calificacion ?? 5;
      initialNotes[a.id] = a.observacion ?? '';
    }
    setRatings(initialRatings);
    setNotes(initialNotes);
    setEvalTarget({ solicitudId: sol.id, jornada });
    setBanner(null);
  }

  async function handleCreate() {
    setBanner(null);
    setCreating(true);
    try {
      const res = await apiV1.crearSolicitudStaff({
        nombreEvento: nombreEvento.trim(),
        descripcion: descripcion.trim(),
        jornadas: jornadas.map((j) => ({
          fecha: j.fecha.trim(),
          horaInicio: j.horaInicio.trim(),
          horaFin: j.horaFin.trim(),
          cantidadRequerida: Number(j.cantidadRequerida) || 1,
        })),
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setNombreEvento('');
      setDescripcion('');
      setJornadas([createEmptyJornada(1)]);
      setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ['dependencia'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo enviar la solicitud Staff.',
      });
    } finally {
      setCreating(false);
    }
  }

  async function handleSaveEvaluacion() {
    if (!evalTarget) return;
    setSavingEval(true);
    setBanner(null);
    try {
      const evaluaciones = evalTarget.jornada.asignados.map((a) => ({
        becarioId: a.id,
        calificacion: ratings[a.id] ?? 5,
        observacion: notes[a.id]?.trim() || null,
      }));
      const res = await apiV1.guardarValoracionesStaff(evalTarget.solicitudId, {
        jornadaId: evalTarget.jornada.id,
        evaluaciones,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setEvalTarget(null);
      await queryClient.invalidateQueries({ queryKey: ['dependencia'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudieron guardar las valoraciones.',
      });
    } finally {
      setSavingEval(false);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Solicitudes de Staff"
        subtitle="Crea solicitudes multijornada y valora a los becarios (1–5)"
        right={
          <ActionButton
            label={showCreate ? 'Cerrar' : 'Nueva solicitud'}
            onPress={() => {
              setShowCreate((v) => !v);
              setBanner(null);
            }}
            variant={showCreate ? 'secondary' : 'primary'}
            compact
          />
        }
      />

      {query.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={query.data.periodosVisibles}
          selectedCode={periodo ?? query.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {showCreate ? (
        <Card>
          <SectionTitle title="Nueva solicitud multijornada" />
          <Field
            label="Nombre del evento o apoyo"
            value={nombreEvento}
            onChangeText={setNombreEvento}
            placeholder="Ej. Jornada de inducción CUC"
          />
          <Field
            label="Descripción y lugar"
            value={descripcion}
            onChangeText={setDescripcion}
            multiline
            placeholder="Funciones esperadas, punto de encuentro..."
          />

          {jornadas.map((j, idx) => (
            <View key={j.key} style={styles.jornadaDraft}>
              <View style={styles.rowHeader}>
                <Text style={styles.subTitle}>Jornada {idx + 1}</Text>
                {jornadas.length > 1 ? (
                  <ActionButton
                    label="Quitar"
                    onPress={() =>
                      setJornadas((prev) => prev.filter((item) => item.key !== j.key))
                    }
                    variant="ghost"
                    compact
                  />
                ) : null}
              </View>
              <Field
                label="Fecha (YYYY-MM-DD)"
                value={j.fecha}
                onChangeText={(val) =>
                  setJornadas((prev) =>
                    prev.map((item) =>
                      item.key === j.key ? { ...item, fecha: val } : item,
                    ),
                  )
                }
              />
              <Text style={styles.smallLabel}>Hora inicio</Text>
              <FilterChips<string>
                value={j.horaInicio}
                onChange={(val) =>
                  setJornadas((prev) =>
                    prev.map((item) =>
                      item.key === j.key ? { ...item, horaInicio: val } : item,
                    ),
                  )
                }
                options={HORAS_OPCIONES.map((h) => ({ value: h, label: h }))}
              />
              <Text style={styles.smallLabel}>Hora fin</Text>
              <FilterChips<string>
                value={j.horaFin}
                onChange={(val) =>
                  setJornadas((prev) =>
                    prev.map((item) =>
                      item.key === j.key ? { ...item, horaFin: val } : item,
                    ),
                  )
                }
                options={HORAS_OPCIONES.map((h) => ({ value: h, label: h }))}
              />
              <Field
                label="Cupos requeridos"
                value={j.cantidadRequerida}
                onChangeText={(val) =>
                  setJornadas((prev) =>
                    prev.map((item) =>
                      item.key === j.key ? { ...item, cantidadRequerida: val } : item,
                    ),
                  )
                }
                keyboardType="number-pad"
              />
            </View>
          ))}

          <View style={styles.actionsRow}>
            <ActionButton
              label="+ Añadir jornada"
              onPress={() =>
                setJornadas((prev) => [...prev, createEmptyJornada(prev.length + 1)])
              }
              variant="secondary"
              compact
            />
            <ActionButton
              label="Enviar solicitud"
              onPress={() => void handleCreate()}
              loading={creating}
              compact
            />
          </View>
        </Card>
      ) : null}

      {evalTarget ? (
        <Card style={styles.evalCard}>
          <SectionTitle
            title={`Valorar Jornada ${evalTarget.jornada.orden}`}
            subtitle={`${evalTarget.jornada.diaSemana} ${evalTarget.jornada.fechaTexto}`}
            right={
              <ActionButton
                label="Cerrar"
                onPress={() => setEvalTarget(null)}
                variant="secondary"
                compact
              />
            }
          />
          {evalTarget.jornada.asignados.map((a) => (
            <View key={a.id} style={styles.evalItem}>
              <Text style={styles.name}>{a.nombre}</Text>
              <FilterChips<string>
                value={String(ratings[a.id] ?? 5)}
                onChange={(val) =>
                  setRatings((prev) => ({ ...prev, [a.id]: Number(val) }))
                }
                options={['1', '2', '3', '4', '5'].map((n) => ({
                  value: n,
                  label: `${n} ★`,
                }))}
              />
              <Field
                label="Observación (opcional)"
                value={notes[a.id] ?? ''}
                onChangeText={(val) => setNotes((prev) => ({ ...prev, [a.id]: val }))}
                placeholder="Comentario sobre el apoyo prestado..."
              />
            </View>
          ))}
          <ActionButton
            label="Guardar valoraciones"
            onPress={() => void handleSaveEvaluacion()}
            loading={savingEval}
          />
        </Card>
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando solicitudes Staff..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar las solicitudes.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.solicitudes.length === 0 ? (
        <EmptyState
          title="Sin solicitudes Staff en este periodo"
          description="Crea una nueva solicitud para solicitar apoyo de becarios."
        />
      ) : (
        query.data.solicitudes.map((sol) => (
          <Card key={sol.id}>
            <View style={styles.rowHeader}>
              <Text style={styles.name}>{sol.nombreEvento}</Text>
              <Badge
                label={
                  sol.estado === 'APROBADA'
                    ? 'Aprobada'
                    : sol.estado === 'RECHAZADA'
                      ? 'Rechazada'
                      : 'Pendiente'
                }
                tone={
                  sol.estado === 'APROBADA'
                    ? 'green'
                    : sol.estado === 'RECHAZADA'
                      ? 'auburn'
                      : 'gold'
                }
              />
            </View>
            <Text style={styles.desc}>{sol.descripcion}</Text>
            {sol.observacionAdmin ? (
              <RowItem label="Respuesta OP-A" value={sol.observacionAdmin} />
            ) : null}

            {sol.jornadas.map((j) => (
              <View key={j.id} style={styles.jornadaBox}>
                <View style={styles.rowHeader}>
                  <Text style={styles.subTitle}>
                    J{j.orden} · {j.diaSemana} {j.fechaTexto}
                  </Text>
                  {j.valoracionPendiente ? (
                    <Badge label="Valoración pendiente" tone="auburn" />
                  ) : null}
                </View>
                <Text style={styles.smallMuted}>
                  {formatTimeRange(j.horaInicio, j.horaFin)} · Asignados:{' '}
                  {j.asignados.length}/{j.cantidadRequerida}
                </Text>
                {j.asignados.map((a) => (
                  <Text key={a.id} style={styles.member}>
                    • {a.nombre}
                    {a.calificacion ? ` · ★ ${a.calificacion}/5` : ''}
                  </Text>
                ))}
                {sol.estado === 'APROBADA' && j.asignados.length > 0 ? (
                  <ActionButton
                    label="Valorar becarios (1–5)"
                    onPress={() => openEvaluacion(sol, j)}
                    variant={j.valoracionPendiente ? 'primary' : 'secondary'}
                    compact
                  />
                ) : null}
              </View>
            ))}
          </Card>
        ))
      )}
    </ScreenScroll>
  );
}

const styles = StyleSheet.create({
  rowHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  name: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.base,
  },
  subTitle: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  desc: {
    color: colors.muted,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  smallLabel: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  smallMuted: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
  },
  jornadaDraft: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  jornadaBox: {
    backgroundColor: colors.background,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  member: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  evalCard: {
    borderColor: colors.auburn,
  },
  evalItem: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
    gap: spacing.xs,
  },
});

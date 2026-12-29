import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../src/lib/api-client';
import { formatHours, formatShortDate, todayBogotaYmd } from '../../../src/lib/dates';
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
import { colors, spacing, typography } from '../../../src/theme/tokens';

export default function DependenciaRegistroHorasScreen() {
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [showForm, setShowForm] = useState(false);
  const [documento, setDocumento] = useState('');
  const [fecha, setFecha] = useState(() => todayBogotaYmd());
  const [horas, setHoras] = useState('');
  const [actividad, setActividad] = useState('');
  const [diasSemana, setDiasSemana] = useState('');
  const [responsable, setResponsable] = useState('');
  const [calificacion, setCalificacion] = useState<string>('');
  const [comentario, setComentario] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const inicioQuery = useQuery({
    queryKey: ['dependencia', 'inicio', periodo],
    queryFn: async () => (await apiV1.dependenciaInicio(periodo)).data,
  });

  const registrosQuery = useQuery({
    queryKey: ['dependencia', 'horas', periodo],
    queryFn: async () => (await apiV1.registrosHoras(periodo)).data,
  });

  const becarios = inicioQuery.data?.becariosAsignados ?? [];

  async function handleSubmit() {
    setBanner(null);
    const parsedHoras = Number(horas.replace(',', '.'));
    if (!documento) {
      setBanner({ tone: 'error', text: 'Selecciona un becario asignado.' });
      return;
    }
    if (!Number.isFinite(parsedHoras) || parsedHoras <= 0) {
      setBanner({ tone: 'error', text: 'Ingresa una cantidad de horas válida mayor a 0.' });
      return;
    }
    if (actividad.trim().length < 5) {
      setBanner({ tone: 'error', text: 'Describe la actividad realizada (mínimo 5 caracteres).' });
      return;
    }

    setSubmitting(true);
    try {
      const res = await apiV1.registrarHoras({
        documento,
        fecha: fecha.trim(),
        horas: parsedHoras,
        actividad: actividad.trim(),
        diasSemana: diasSemana.trim() || null,
        responsable: responsable.trim() || null,
        calificacion: calificacion ? Number(calificacion) : null,
        comentario: comentario.trim() || null,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setHoras('');
      setActividad('');
      setDiasSemana('');
      setComentario('');
      setCalificacion('');
      setShowForm(false);
      await queryClient.invalidateQueries({ queryKey: ['dependencia'] });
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

  return (
    <ScreenScroll
      refreshing={registrosQuery.isFetching || inicioQuery.isFetching}
      onRefresh={() => {
        void inicioQuery.refetch();
        void registrosQuery.refetch();
      }}
    >
      <SectionTitle
        title="Registro de horas sociales"
        subtitle="Carga directa sin paso adicional de aprobación"
        right={
          <ActionButton
            label={showForm ? 'Cerrar' : 'Añadir horas'}
            onPress={() => {
              setShowForm((v) => !v);
              setBanner(null);
            }}
            variant={showForm ? 'secondary' : 'primary'}
            compact
          />
        }
      />

      {registrosQuery.data?.periodosVisibles ? (
        <PeriodPicker
          periodos={registrosQuery.data.periodosVisibles}
          selectedCode={periodo ?? registrosQuery.data.periodo?.codigo}
          onSelect={setPeriodo}
        />
      ) : null}

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {showForm ? (
        <Card>
          <SectionTitle title="Nuevo registro de horas" />
          {becarios.length === 0 ? (
            <StatusBanner
              tone="warning"
              message="No tienes becarios asignados actualmente para registrar horas."
            />
          ) : (
            <>
              <Text style={styles.label}>Becario asignado</Text>
              <FilterChips<string>
                value={documento}
                onChange={setDocumento}
                options={becarios.map((b) => ({
                  value: b.documento,
                  label: `${b.nombre} (${b.documento})`,
                }))}
              />

              <View style={styles.dateRow}>
                <View style={styles.flex1}>
                  <Field
                    label="Fecha (YYYY-MM-DD)"
                    value={fecha}
                    onChangeText={setFecha}
                    placeholder="2026-12-28"
                    autoCapitalize="none"
                  />
                </View>
                <ActionButton
                  label="Hoy"
                  onPress={() => setFecha(todayBogotaYmd())}
                  variant="secondary"
                  compact
                  style={styles.hoyBtn}
                />
              </View>

              <Field
                label="Cantidad de horas realizadas"
                value={horas}
                onChangeText={setHoras}
                keyboardType="decimal-pad"
                placeholder="Ej. 4.5"
              />

              <Field
                label="Actividad realizada"
                value={actividad}
                onChangeText={setActividad}
                multiline
                placeholder="Describe las labores realizadas por el becario..."
              />

              <Field
                label="Días de la semana (opcional)"
                value={diasSemana}
                onChangeText={setDiasSemana}
                placeholder="Ej. Lunes, Miércoles, Viernes"
              />

              <Field
                label="Responsable directo (opcional)"
                value={responsable}
                onChangeText={setResponsable}
                placeholder="Dejar vacío para usar el de la dependencia"
              />

              <Text style={styles.label}>Valoración del desempeño (opcional, 1–5)</Text>
              <FilterChips<string>
                value={calificacion}
                onChange={(v) => setCalificacion((cur) => (cur === v ? '' : v))}
                options={[
                  { value: '1', label: '1' },
                  { value: '2', label: '2' },
                  { value: '3', label: '3' },
                  { value: '4', label: '4' },
                  { value: '5', label: '5' },
                ]}
              />

              <Field
                label="Comentario (opcional)"
                value={comentario}
                onChangeText={setComentario}
                multiline
                placeholder="Observaciones sobre el desempeño..."
              />

              <ActionButton
                label="Guardar registro"
                onPress={() => void handleSubmit()}
                loading={submitting}
              />
            </>
          )}
        </Card>
      ) : null}

      {registrosQuery.isLoading ? (
        <LoadingState message="Cargando registros de horas..." />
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
        <EmptyState
          title="Sin registros en este periodo"
          description="Pulsa «Añadir horas» para cargar horas de tus becarios asignados."
        />
      ) : (
        registrosQuery.data.registros.map((r) => (
          <Card key={r.id}>
            <View style={styles.rowHeader}>
              <Text style={styles.name}>{r.becarioNombre}</Text>
              <Badge label={`${formatHours(r.horas)} h`} tone="green" />
            </View>
            <Text style={styles.body}>{r.actividad}</Text>
            <RowItem label="Fecha" value={formatShortDate(r.fechaIso)} />
            <RowItem label="Documento" value={r.becarioDocumento} />
            {r.calificacion !== null ? (
              <RowItem label="Calificación" value={`${r.calificacion} / 5`} />
            ) : null}
            {r.comentario ? <Text style={styles.comment}>“{r.comentario}”</Text> : null}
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
    fontSize: typography.size.sm,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  hoyBtn: {
    marginBottom: 2,
  },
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
  body: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.regular,
    fontSize: typography.size.sm,
  },
  comment: {
    color: colors.muted,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
    fontStyle: 'italic',
  },
});

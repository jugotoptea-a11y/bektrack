import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { DIA_HORARIO_VALUES, type DiaHorario } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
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
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminHorarioScreen() {
  const [dia, setDia] = useState<DiaHorario>('LUNES');
  const [horaInicio, setHoraInicio] = useState('08:00');
  const [horaFin, setHoraFin] = useState('10:00');
  const [promo, setPromo] = useState('');
  const [q, setQ] = useState('');
  const [soloDisponibles, setSoloDisponibles] = useState(true);

  const query = useQuery({
    queryKey: ['admin', 'horario', dia, horaInicio, horaFin, promo, q, soloDisponibles],
    queryFn: async () =>
      (
        await apiV1.horarioDisponibilidad({
          dia,
          horaInicio: horaInicio.trim() || undefined,
          horaFin: horaFin.trim() || undefined,
          promo: promo.trim() || undefined,
          q: q.trim() || undefined,
          soloDisponibles,
        })
      ).data,
  });

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Disponibilidad de horario"
        subtitle="Consulta becarios sin cruce de clases por día y franja horaria"
      />

      <StatusBanner
        tone="info"
        message={
          query.data?.webOnlyNotice ??
          'La ingesta masiva de horarios CSV y lotes de PDFs académicos es exclusiva de la versión web de escritorio.'
        }
      />

      <Card>
        <Text style={styles.label}>Día de la semana</Text>
        <FilterChips<DiaHorario>
          value={dia}
          onChange={setDia}
          options={DIA_HORARIO_VALUES.map((d) => ({ value: d, label: d }))}
        />
        <View style={styles.twoCol}>
          <View style={styles.flex1}>
            <Field
              label="Hora inicio (HH:mm)"
              value={horaInicio}
              onChangeText={setHoraInicio}
              placeholder="08:00"
            />
          </View>
          <View style={styles.flex1}>
            <Field
              label="Hora fin (HH:mm)"
              value={horaFin}
              onChangeText={setHoraFin}
              placeholder="10:00"
            />
          </View>
        </View>
        <Field
          label="Buscar estudiante"
          value={q}
          onChangeText={setQ}
          placeholder="Nombre, documento o programa..."
        />
        {query.data && query.data.promociones.length > 0 ? (
          <FilterChips<string>
            value={promo}
            onChange={setPromo}
            options={[
              { value: '', label: 'Todas las promos' },
              ...query.data.promociones.map((p) => ({ value: p, label: p })),
            ]}
          />
        ) : null}
        <ActionButton
          label={soloDisponibles ? 'Mostrando: Solo disponibles' : 'Mostrando: Todos'}
          onPress={() => setSoloDisponibles((v) => !v)}
          variant="secondary"
          compact
        />
      </Card>

      {query.isLoading ? (
        <LoadingState message="Consultando disponibilidad..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudo consultar la disponibilidad.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.estudiantes.length === 0 ? (
        <EmptyState
          title="Sin estudiantes coincidentes"
          description="Ajusta la franja horaria, la promoción o el filtro de disponibilidad."
        />
      ) : (
        <>
          <Text style={styles.counter}>
            Coincidencias: {query.data.totalCoincidencias} de {query.data.totalEstudiantes}
          </Text>
          {query.data.estudiantes.map((e) => (
            <Card key={e.id}>
              <View style={styles.header}>
                <View style={styles.flex1}>
                  <Text style={styles.title}>{e.nombreCompleto}</Text>
                  <Text style={styles.muted}>
                    {e.id} · Promo {e.promo ?? '—'} · {e.programa ?? '—'}
                  </Text>
                </View>
                <Badge
                  label={e.disponible ? 'Disponible' : `${e.clasesEnRango} clase(s)`}
                  tone={e.disponible ? 'green' : 'auburn'}
                />
              </View>
              {e.contacto ? <RowItem label="Contacto" value={e.contacto} /> : null}
              {e.municipio ? <RowItem label="Municipio" value={e.municipio} /> : null}
            </Card>
          ))}
        </>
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
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  counter: {
    color: colors.muted,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: spacing.sm,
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
});

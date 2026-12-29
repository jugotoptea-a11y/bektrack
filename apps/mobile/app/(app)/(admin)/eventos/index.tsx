import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { TipoConvocatoria } from '@becatrack/contracts';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatShortDate, formatTimeRange, todayBogotaYmd } from '../../../../src/lib/dates';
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
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminEventosIndexScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [showCreate, setShowCreate] = useState(false);

  const [nombre, setNombre] = useState('');
  const [fecha, setFecha] = useState(() => todayBogotaYmd());
  const [horaInicio, setHoraInicio] = useState('09:00');
  const [horaFin, setHoraFin] = useState('11:00');
  const [lugar, setLugar] = useState('');
  const [notas, setNotas] = useState('');
  const [tipoConvocatoria, setTipoConvocatoria] = useState<TipoConvocatoria>('GENERAL');
  const [filtroValor, setFiltroValor] = useState('');
  const [creating, setCreating] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'eventos', periodo],
    queryFn: async () => (await apiV1.eventos(periodo)).data,
  });

  async function handleCreate() {
    setBanner(null);
    setCreating(true);
    try {
      const res = await apiV1.crearEvento({
        nombre: nombre.trim(),
        fecha: fecha.trim(),
        horaInicio: horaInicio.trim(),
        horaFin: horaFin.trim(),
        lugar: lugar.trim(),
        notas: notas.trim() || null,
        tipoConvocatoria,
        filtroValor: filtroValor.trim(),
        becariosManuales: [],
      });
      setBanner({
        tone: 'ok',
        text: `${res.data.mensaje} (${res.data.criterioConvocatoria})`,
      });
      setNombre('');
      setLugar('');
      setNotas('');
      setFiltroValor('');
      setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'eventos'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'inicio'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo crear la reunión.',
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Reuniones y Eventos"
        subtitle="Gestión de convocatorias, asistencia QR y cierre disciplinario"
        right={
          <ActionButton
            label={showCreate ? 'Cerrar' : 'Nueva'}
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
          <SectionTitle title="Crear reunión con lista congelada" />
          <Field
            label="Nombre de la reunión"
            value={nombre}
            onChangeText={setNombre}
            placeholder="Ej. Asamblea general de becarios"
          />
          <Field label="Fecha (YYYY-MM-DD)" value={fecha} onChangeText={setFecha} />
          <View style={styles.twoCol}>
            <View style={styles.flex1}>
              <Field
                label="Hora inicio (HH:mm)"
                value={horaInicio}
                onChangeText={setHoraInicio}
                placeholder="09:00"
              />
            </View>
            <View style={styles.flex1}>
              <Field
                label="Hora fin (HH:mm)"
                value={horaFin}
                onChangeText={setHoraFin}
                placeholder="11:00"
              />
            </View>
          </View>
          <Field
            label="Lugar"
            value={lugar}
            onChangeText={setLugar}
            placeholder="Ej. Auditorio CUC"
          />
          <Field
            label="Notas (opcional)"
            value={notas}
            onChangeText={setNotas}
            multiline
          />
          <Text style={styles.label}>Convocatoria</Text>
          <FilterChips<TipoConvocatoria>
            value={tipoConvocatoria}
            onChange={setTipoConvocatoria}
            options={[
              { value: 'GENERAL', label: 'General' },
              { value: 'PROMOCION', label: 'Promoción' },
              { value: 'PROGRAMA', label: 'Programa' },
              { value: 'MUNICIPIO', label: 'Municipio' },
            ]}
          />
          {tipoConvocatoria !== 'GENERAL' ? (
            <Field
              label={`Valor de filtro (${tipoConvocatoria})`}
              value={filtroValor}
              onChangeText={setFiltroValor}
              placeholder="Ej. 2025 / Ingeniería de Sistemas / Barranquilla"
            />
          ) : null}
          <ActionButton
            label="Guardar reunión"
            onPress={() => void handleCreate()}
            loading={creating}
          />
        </Card>
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando reuniones..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar los eventos.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.eventos.length === 0 ? (
        <EmptyState
          title="Sin reuniones en este periodo"
          description="Crea una nueva reunión para convocar becarios y tomar asistencia QR."
        />
      ) : (
        query.data.eventos.map((ev) => (
          <Pressable
            key={ev.id}
            onPress={() =>
              router.push(`/(app)/(admin)/eventos/${encodeURIComponent(ev.id)}`)
            }
            accessibilityRole="button"
          >
            <Card>
              <View style={styles.header}>
                <Text style={styles.title}>{ev.nombre}</Text>
                <Badge
                  label={ev.estado === 'CANCELADA' ? 'Cancelada' : 'Activa'}
                  tone={ev.estado === 'CANCELADA' ? 'muted' : 'green'}
                />
              </View>
              <RowItem label="Fecha" value={formatShortDate(ev.fechaIso)} />
              <RowItem
                label="Horario"
                value={formatTimeRange(ev.horaInicio, ev.horaFin)}
              />
              <RowItem label="Lugar" value={ev.lugar} />
              <RowItem
                label="Convocados / Escaneos"
                value={`${ev.convocadosCount} / ${ev.escaneosCount}`}
              />
            </Card>
          </Pressable>
        ))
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
  title: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.base,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  flex1: {
    flex: 1,
  },
  label: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
});

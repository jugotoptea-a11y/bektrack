import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { todayBogotaYmd } from '../../../../src/lib/dates';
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

type FiltroEstado = 'TODAS' | 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';

export default function AdminStaffIndexScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [periodo, setPeriodo] = useState<string | undefined>(undefined);
  const [filtro, setFiltro] = useState<FiltroEstado>('TODAS');
  const [showCreate, setShowCreate] = useState(false);
  const [dependenciaId, setDependenciaId] = useState('');
  const [nombreEvento, setNombreEvento] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [fecha, setFecha] = useState(() => todayBogotaYmd());
  const [horaInicio, setHoraInicio] = useState('08:00 AM');
  const [horaFin, setHoraFin] = useState('12:00 PM');
  const [cupos, setCupos] = useState('2');
  const [creating, setCreating] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'staff', periodo],
    queryFn: async () => (await apiV1.solicitudesStaff(periodo)).data,
  });

  const solicitudes = useMemo(() => {
    const raw = query.data?.solicitudes ?? [];
    if (filtro === 'TODAS') return raw;
    return raw.filter((s) => s.estado === filtro);
  }, [query.data, filtro]);

  async function handleCreate() {
    setBanner(null);
    setCreating(true);
    try {
      const res = await apiV1.crearSolicitudStaff({
        dependenciaId: dependenciaId || undefined,
        nombreEvento: nombreEvento.trim(),
        descripcion: descripcion.trim(),
        jornadas: [
          {
            fecha: fecha.trim(),
            horaInicio: horaInicio.trim(),
            horaFin: horaFin.trim(),
            cantidadRequerida: Number(cupos) || 1,
          },
        ],
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setNombreEvento('');
      setDescripcion('');
      setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'staff'] });
      await queryClient.invalidateQueries({ queryKey: ['admin', 'inicio'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text:
          err instanceof ApiClientError
            ? err.message
            : 'No se pudo crear la solicitud Staff.',
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Solicitudes Staff"
        subtitle="Aprueba jornadas, asigna becarios y confirma asistencia"
        right={
          <ActionButton
            label={showCreate ? 'Cerrar' : 'Crear'}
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

      <FilterChips<FiltroEstado>
        value={filtro}
        onChange={setFiltro}
        options={[
          { value: 'TODAS', label: 'Todas' },
          { value: 'PENDIENTE', label: 'Pendientes' },
          { value: 'APROBADA', label: 'Aprobadas' },
          { value: 'RECHAZADA', label: 'Rechazadas' },
        ]}
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {showCreate ? (
        <Card>
          <SectionTitle title="Crear solicitud Staff (Directiva)" />
          {query.data?.dependencias && query.data.dependencias.length > 0 ? (
            <>
              <Text style={styles.label}>Dependencia</Text>
              <FilterChips<string>
                value={dependenciaId}
                onChange={setDependenciaId}
                options={query.data.dependencias.map((d) => ({
                  value: d.id,
                  label: d.nombre,
                }))}
              />
            </>
          ) : null}
          <Field
            label="Nombre del evento"
            value={nombreEvento}
            onChangeText={setNombreEvento}
            placeholder="Ej. Apoyo ceremonial OP-A"
          />
          <Field
            label="Descripción"
            value={descripcion}
            onChangeText={setDescripcion}
            multiline
            placeholder="Funciones y punto de encuentro..."
          />
          <Field
            label="Fecha jornada 1 (YYYY-MM-DD)"
            value={fecha}
            onChangeText={setFecha}
          />
          <View style={styles.twoCol}>
            <View style={styles.flex1}>
              <Field label="Hora inicio" value={horaInicio} onChangeText={setHoraInicio} />
            </View>
            <View style={styles.flex1}>
              <Field label="Hora fin" value={horaFin} onChangeText={setHoraFin} />
            </View>
          </View>
          <Field
            label="Cupos requeridos"
            value={cupos}
            onChangeText={setCupos}
            keyboardType="number-pad"
          />
          <ActionButton
            label="Crear solicitud"
            onPress={() => void handleCreate()}
            loading={creating}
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
              : 'No se pudieron cargar las solicitudes Staff.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : solicitudes.length === 0 ? (
        <EmptyState
          title="Sin solicitudes en este filtro"
          description="No hay solicitudes Staff registradas para el periodo y estado seleccionados."
        />
      ) : (
        solicitudes.map((sol) => (
          <Pressable
            key={sol.id}
            onPress={() =>
              router.push(`/(app)/(admin)/staff/${encodeURIComponent(sol.id)}`)
            }
            accessibilityRole="button"
          >
            <Card>
              <View style={styles.header}>
                <View style={styles.flex1}>
                  <Text style={styles.title}>{sol.nombreEvento}</Text>
                  <Text style={styles.dep}>{sol.dependencia.nombre}</Text>
                </View>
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
              <RowItem label="Responsable" value={sol.dependencia.responsable} />
              <RowItem label="Jornadas" value={`${sol.jornadas.length}`} />
              {sol.jornadas.some((j) => j.valoracionPendiente) ? (
                <Badge label="Valoración pendiente" tone="auburn" />
              ) : null}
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
  flex1: {
    flex: 1,
  },
  twoCol: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  label: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.semiBold,
    fontSize: typography.size.xs,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.base,
  },
  dep: {
    color: colors.auburn,
    fontFamily: typography.fontFamily.bold,
    fontSize: typography.size.xs,
    marginTop: 2,
  },
});

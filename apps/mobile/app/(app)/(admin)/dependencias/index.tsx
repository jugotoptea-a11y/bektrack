import { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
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
  RowItem,
  ScreenScroll,
  SectionTitle,
  StatusBanner,
} from '../../../../src/components/ui';
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminDependenciasScreen() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [nombre, setNombre] = useState('');
  const [responsable, setResponsable] = useState('');
  const [email, setEmail] = useState('');
  const [esInstitucional, setEsInstitucional] = useState(false);

  const [passwordTargetId, setPasswordTargetId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState('');

  const [assignTargetId, setAssignTargetId] = useState<string | null>(null);
  const [assignBecarioId, setAssignBecarioId] = useState('');
  const [assignFecha, setAssignFecha] = useState(() => todayBogotaYmd());
  const [assignMotivo, setAssignMotivo] = useState('');

  const [busy, setBusy] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'dependencias'],
    queryFn: async () => (await apiV1.dependencias()).data,
  });

  const becariosQuery = useQuery({
    queryKey: ['admin', 'crm', 'activos-dep'],
    queryFn: async () => (await apiV1.crmBecarios({ soloActivos: true })).data,
    enabled: Boolean(assignTargetId),
  });

  const filtradas = useMemo(() => {
    const raw = query.data ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (d) =>
        d.nombre.toLowerCase().includes(q) ||
        d.responsable.toLowerCase().includes(q) ||
        (d.email ?? '').toLowerCase().includes(q),
    );
  }, [query.data, search]);

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ['admin', 'dependencias'] });
  }

  async function handleCreate() {
    setBanner(null);
    setBusy('create');
    try {
      const res = await apiV1.crearDependencia({
        nombre: nombre.trim(),
        responsable: responsable.trim(),
        email: email.trim(),
        esInstitucional,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setNombre('');
      setResponsable('');
      setEmail('');
      setEsInstitucional(false);
      setShowCreate(false);
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo crear la dependencia.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleToggleActiva(id: string, actualmenteActiva: boolean) {
    setBanner(null);
    setBusy(`act-${id}`);
    try {
      const res = await apiV1.patchDependencia(id, {
        accion: 'ALTERNAR_ACTIVA',
        desactivar: actualmenteActiva,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo actualizar estado.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleChangePassword(id: string) {
    setBanner(null);
    setBusy(`pw-${id}`);
    try {
      const res = await apiV1.patchDependencia(id, {
        accion: 'CAMBIAR_CLAVE',
        password: newPassword,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setPasswordTargetId(null);
      setNewPassword('');
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo cambiar la clave.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleAsignar(dependenciaId: string) {
    if (!assignBecarioId) return;
    setBanner(null);
    setBusy(`asg-${dependenciaId}`);
    try {
      const res = await apiV1.trasladarBecarioDependencia({
        becarioId: assignBecarioId,
        dependenciaId,
        fechaEfectiva: assignFecha.trim(),
        motivoCambio: assignMotivo.trim() || undefined,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setAssignTargetId(null);
      setAssignBecarioId('');
      setAssignMotivo('');
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo asignar el becario.',
      });
    } finally {
      setBusy(null);
    }
  }

  async function handleQuitarBecario(dependenciaId: string, becarioId: string) {
    setBanner(null);
    setBusy(`rm-${dependenciaId}-${becarioId}`);
    try {
      const res = await apiV1.quitarBecarioDependencia(dependenciaId, becarioId);
      setBanner({ tone: 'ok', text: res.data.mensaje });
      await refresh();
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo desvincular.',
      });
    } finally {
      setBusy(null);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="Dependencias"
        subtitle="Gestión individual de perfiles, claves y asignaciones de servicio social"
        right={
          <ActionButton
            label={showCreate ? 'Cerrar' : 'Nueva'}
            onPress={() => setShowCreate((v) => !v)}
            variant={showCreate ? 'secondary' : 'primary'}
            compact
          />
        }
      />

      <StatusBanner
        tone="info"
        message="La importación masiva CSV/Excel de dependencias (hasta 500 filas) está disponible exclusivamente en la versión web de escritorio."
      />

      <Field
        label="Buscar dependencia"
        value={search}
        onChangeText={setSearch}
        placeholder="Nombre, responsable o correo..."
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {showCreate ? (
        <Card>
          <SectionTitle title="Crear dependencia" />
          <Field label="Nombre" value={nombre} onChangeText={setNombre} />
          <Field label="Responsable" value={responsable} onChangeText={setResponsable} />
          <Field
            label="Correo electrónico"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <ActionButton
            label={
              esInstitucional
                ? 'Dependencia institucional OP-A: Sí'
                : 'Dependencia institucional OP-A: No'
            }
            onPress={() => setEsInstitucional((v) => !v)}
            variant="ghost"
            compact
          />
          <ActionButton
            label="Guardar dependencia"
            onPress={() => void handleCreate()}
            loading={busy === 'create'}
          />
        </Card>
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando dependencias..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudieron cargar las dependencias.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : filtradas.length === 0 ? (
        <EmptyState title="Sin dependencias encontradas" />
      ) : (
        filtradas.map((d) => (
          <Card key={d.id}>
            <View style={styles.header}>
              <View style={styles.flex1}>
                <Text style={styles.title}>{d.nombre}</Text>
                <Text style={styles.muted}>{d.responsable}</Text>
              </View>
              <Badge
                label={d.activa ? 'Activa' : 'Inactiva'}
                tone={d.activa ? 'green' : 'muted'}
              />
            </View>
            {d.email ? <RowItem label="Correo" value={d.email} /> : null}
            <RowItem label="Becarios asignados" value={String(d.becariosAsignadosCount)} />
            {d.esInstitucional ? <Badge label="Institucional OP-A" tone="gold" /> : null}

            {d.becariosAsignados.map((b) => (
              <View key={b.becarioId} style={styles.memberRow}>
                <Text style={styles.memberText}>
                  • {b.nombre} ({b.documento})
                </Text>
                <ActionButton
                  label="Quitar"
                  onPress={() => void handleQuitarBecario(d.id, b.becarioId)}
                  variant="ghost"
                  compact
                  loading={busy === `rm-${d.id}-${b.becarioId}`}
                />
              </View>
            ))}

            <View style={styles.actionsRow}>
              <ActionButton
                label="Asignar / Trasladar"
                onPress={() =>
                  setAssignTargetId((cur) => (cur === d.id ? null : d.id))
                }
                variant="secondary"
                compact
              />
              <ActionButton
                label="Clave"
                onPress={() => {
                  setPasswordTargetId((cur) => (cur === d.id ? null : d.id));
                  setNewPassword('');
                }}
                variant="secondary"
                compact
              />
              <ActionButton
                label={d.activa ? 'Desactivar' : 'Activar'}
                onPress={() => void handleToggleActiva(d.id, d.activa)}
                variant={d.activa ? 'danger' : 'primary'}
                compact
                loading={busy === `act-${d.id}`}
              />
            </View>

            {passwordTargetId === d.id ? (
              <View style={styles.inlineBox}>
                <Field
                  label="Nueva contraseña (mín. 8 caracteres)"
                  value={newPassword}
                  onChangeText={setNewPassword}
                  secureTextEntry
                />
                <ActionButton
                  label="Actualizar contraseña"
                  onPress={() => void handleChangePassword(d.id)}
                  loading={busy === `pw-${d.id}`}
                  compact
                />
              </View>
            ) : null}

            {assignTargetId === d.id ? (
              <View style={styles.inlineBox}>
                {becariosQuery.data ? (
                  <FilterChips<string>
                    value={assignBecarioId}
                    onChange={setAssignBecarioId}
                    options={becariosQuery.data.slice(0, 40).map((b) => ({
                      value: b.id,
                      label: `${b.nombre} (${b.documento})`,
                    }))}
                  />
                ) : (
                  <LoadingState message="Cargando becarios activos..." />
                )}
                <Field
                  label="Fecha efectiva (YYYY-MM-DD)"
                  value={assignFecha}
                  onChangeText={setAssignFecha}
                />
                <Field
                  label="Motivo de asignación / traslado (opcional)"
                  value={assignMotivo}
                  onChangeText={setAssignMotivo}
                />
                <ActionButton
                  label="Confirmar asignación"
                  onPress={() => void handleAsignar(d.id)}
                  disabled={!assignBecarioId}
                  loading={busy === `asg-${d.id}`}
                  compact
                />
              </View>
            ) : null}
          </Card>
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
    gap: 2,
  },
  title: {
    color: colors.foreground,
    fontFamily: typography.fontFamily.extraBold,
    fontSize: typography.size.base,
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
  },
  memberText: {
    flex: 1,
    color: colors.foreground,
    fontFamily: typography.fontFamily.medium,
    fontSize: typography.size.xs,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  inlineBox: {
    borderTopWidth: 1,
    borderTopColor: colors.borderLight,
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
});

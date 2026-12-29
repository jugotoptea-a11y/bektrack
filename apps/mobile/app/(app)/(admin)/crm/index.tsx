import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiClientError, apiV1 } from '../../../../src/lib/api-client';
import { formatHours } from '../../../../src/lib/dates';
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
import { colors, spacing, typography } from '../../../../src/theme/tokens';

export default function AdminCrmIndexScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');
  const [filtroActivo, setFiltroActivo] = useState<'ACTIVOS' | 'TODOS'>('ACTIVOS');
  const [showCreate, setShowCreate] = useState(false);

  const [nombre, setNombre] = useState('');
  const [email, setEmail] = useState('');
  const [documento, setDocumento] = useState('');
  const [programa, setPrograma] = useState('');
  const [promocion, setPromocion] = useState('');
  const [municipio, setMunicipio] = useState('');
  const [creating, setCreating] = useState(false);
  const [banner, setBanner] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  const query = useQuery({
    queryKey: ['admin', 'crm', search, filtroActivo],
    queryFn: async () =>
      (
        await apiV1.crmBecarios({
          q: search.trim() || undefined,
          soloActivos: filtroActivo === 'ACTIVOS',
        })
      ).data,
  });

  async function handleCreate() {
    setBanner(null);
    setCreating(true);
    try {
      const res = await apiV1.crearBecario({
        nombre: nombre.trim(),
        email: email.trim(),
        documento: documento.trim(),
        programa: programa.trim(),
        promocion: promocion.trim() || null,
        municipio: municipio.trim() || null,
        horasRequeridas: 100,
      });
      setBanner({ tone: 'ok', text: res.data.mensaje });
      setNombre('');
      setEmail('');
      setDocumento('');
      setPrograma('');
      setPromocion('');
      setMunicipio('');
      setShowCreate(false);
      await queryClient.invalidateQueries({ queryKey: ['admin', 'crm'] });
    } catch (err) {
      setBanner({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'No se pudo crear el becario.',
      });
    } finally {
      setCreating(false);
    }
  }

  return (
    <ScreenScroll refreshing={query.isFetching} onRefresh={() => void query.refetch()}>
      <SectionTitle
        title="CRM de becarios"
        subtitle="Directorio académico, avance de horas y acceso a fichas"
        right={
          <ActionButton
            label={showCreate ? 'Cerrar' : 'Nuevo'}
            onPress={() => setShowCreate((v) => !v)}
            variant={showCreate ? 'secondary' : 'primary'}
            compact
          />
        }
      />

      <Field
        label="Buscar becario"
        value={search}
        onChangeText={setSearch}
        placeholder="Nombre, documento, correo o programa..."
      />

      <FilterChips<'ACTIVOS' | 'TODOS'>
        value={filtroActivo}
        onChange={setFiltroActivo}
        options={[
          { value: 'ACTIVOS', label: 'Solo activos' },
          { value: 'TODOS', label: 'Incl. desvinculados' },
        ]}
      />

      {banner ? <StatusBanner tone={banner.tone} message={banner.text} /> : null}

      {showCreate ? (
        <Card>
          <SectionTitle title="Registrar becario" />
          <Field label="Nombre completo" value={nombre} onChangeText={setNombre} />
          <Field
            label="Correo institucional"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Field label="Documento" value={documento} onChangeText={setDocumento} />
          <Field label="Programa académico" value={programa} onChangeText={setPrograma} />
          <Field label="Promoción (opcional)" value={promocion} onChangeText={setPromocion} />
          <Field label="Municipio (opcional)" value={municipio} onChangeText={setMunicipio} />
          <ActionButton
            label="Crear becario"
            onPress={() => void handleCreate()}
            loading={creating}
          />
        </Card>
      ) : null}

      {query.isLoading ? (
        <LoadingState message="Cargando directorio CRM..." />
      ) : query.isError ? (
        <ErrorState
          message={
            query.error instanceof ApiClientError
              ? query.error.message
              : 'No se pudo cargar el CRM.'
          }
          onRetry={() => void query.refetch()}
        />
      ) : !query.data || query.data.length === 0 ? (
        <EmptyState title="Sin becarios encontrados" />
      ) : (
        query.data.map((b) => (
          <Pressable
            key={b.id}
            onPress={() => router.push(`/(app)/(admin)/crm/${encodeURIComponent(b.id)}`)}
            accessibilityRole="button"
          >
            <Card>
              <View style={styles.header}>
                <View style={styles.flex1}>
                  <Text style={styles.title}>{b.nombre}</Text>
                  <Text style={styles.muted}>
                    {b.documento} · Promo {b.promocion} · {b.programa}
                  </Text>
                </View>
                <Badge
                  label={b.activo ? `${b.porcentajeHoras}%` : 'Desvinculado'}
                  tone={!b.activo ? 'muted' : b.porcentajeHoras >= 100 ? 'green' : 'auburn'}
                />
              </View>
              <ProgressBar percentage={b.porcentajeHoras} />
              <RowItem
                label="Dependencia"
                value={b.dependenciaActiva ?? 'Sin asignar'}
              />
              <RowItem
                label="Horas"
                value={`${formatHours(b.horasRegistradas)} / ${b.horasRequeridas} h`}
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
});

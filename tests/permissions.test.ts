import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ETIQUETA_ROL, moduloDeRuta, puede } from '@/lib/permissions';

const apiMocks = vi.hoisted(() => ({
  auth: vi.fn(),
  estado: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: apiMocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: apiMocks.estado }));

import { requireApiUser } from '@/lib/api-guards';

describe('permisos por rol', () => {
  it('Directiva OP-A (ADMIN) accede a gestión y Dashboard pero no a vista exclusiva de becario', () => {
    expect(ETIQUETA_ROL.ADMIN).toBe('Directiva OP-A');
    expect(puede('ADMIN', 'dashboardMetricas')).toBe(true);
    expect(puede('ADMIN', 'crm')).toBe(true);
    expect(puede('ADMIN', 'eventos')).toBe(true);
    expect(puede('ADMIN', 'tareas')).toBe(true);
    expect(puede('ADMIN', 'apoyosStaff')).toBe(false);
  });

  it('el becario ve conteo de horas, eventos y su sección Apoyos Staff', () => {
    expect(puede('BECARIO', 'conteoHoras')).toBe(true);
    expect(puede('BECARIO', 'eventos')).toBe(true);
    expect(puede('BECARIO', 'apoyosStaff')).toBe(true);
    expect(puede('BECARIO', 'crm')).toBe(false);
    expect(puede('BECARIO', 'dashboardMetricas')).toBe(false);
    expect(puede('BECARIO', 'tareas')).toBe(false);
  });

  it('la dependencia registra horas y solicita apoyo staff', () => {
    expect(puede('DEPENDENCIA', 'registroHoras')).toBe(true);
    expect(puede('DEPENDENCIA', 'solicitudesStaff')).toBe(true);
    expect(puede('DEPENDENCIA', 'conteoHoras')).toBe(false);
    expect(puede('DEPENDENCIA', 'eventos')).toBe(true);
    expect(puede('DEPENDENCIA', 'apoyosStaff')).toBe(false);
  });

  it('traduce la URL al módulo incluyendo Dashboard, Apoyos Staff y rutas legacy', () => {
    expect(moduloDeRuta('/dashboard/metricas')).toBe('dashboardMetricas');
    expect(moduloDeRuta('/dashboard/apoyos-staff')).toBe('apoyosStaff');
    expect(moduloDeRuta('/dashboard/crm/abc')).toBe('crm');
    expect(moduloDeRuta('/dashboard/eventos/ev1/escanear')).toBe('eventos');
    expect(moduloDeRuta('/dashboard/staff')).toBe('eventos');
    expect(moduloDeRuta('/dashboard/asistencia/ev1')).toBe('eventos');
    expect(moduloDeRuta('/dashboard')).toBeNull();
  });
});

describe('autorización de actas PDF (preview y descarga)', () => {
  beforeEach(() => {
    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'ADMIN' } });
    apiMocks.estado.mockResolvedValue({ activo: true, dependenciaActiva: true });
  });

  it('preview: solo Directiva OP-A (ADMIN) puede generar la vista previa', async () => {
    const admin = await requireApiUser(['ADMIN']);
    expect(admin.ok).toBe(true);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    const becario = await requireApiUser(['ADMIN']);
    expect(becario.ok).toBe(false);
    if (!becario.ok) expect(becario.response.status).toBe(403);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'DEPENDENCIA' } });
    const dependencia = await requireApiUser(['ADMIN']);
    expect(dependencia.ok).toBe(false);
    if (!dependencia.ok) expect(dependencia.response.status).toBe(403);
  });

  it('descarga: ADMIN y BECARIO autorizados; DEPENDENCIA rechazada', async () => {
    expect((await requireApiUser(['ADMIN', 'BECARIO'])).ok).toBe(true);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    expect((await requireApiUser(['ADMIN', 'BECARIO'])).ok).toBe(true);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'DEPENDENCIA' } });
    const dependencia = await requireApiUser(['ADMIN', 'BECARIO']);
    expect(dependencia.ok).toBe(false);
    if (!dependencia.ok) expect(dependencia.response.status).toBe(403);
  });

  it('rechaza cuentas inactivas (revalidación de estado activo)', async () => {
    apiMocks.estado.mockResolvedValue({ activo: false, dependenciaActiva: true });
    const res = await requireApiUser(['ADMIN']);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.response.status).toBe(403);
  });

  it('rechaza dependencias con dependenciaActiva en false', async () => {
    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'DEPENDENCIA' } });
    apiMocks.estado.mockResolvedValue({ activo: true, dependenciaActiva: false });
    const res = await requireApiUser(['ADMIN', 'BECARIO']);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.response.status).toBe(403);
  });

  // Ownership (contrato de GET /api/disciplina/actas/[id]/pdf, validado con la
  // implementación de ACTOR 1): un BECARIO solo descarga su propia acta emitida
  // (fechaGeneracion != null y revocadaEn == null); si es de otro becario o aún no
  // está emitida/revocada, responde 403. ADMIN obtiene 409 si textoResueltoSnapshot
  // es null y 200 histórico una vez emitida/revocada.
});

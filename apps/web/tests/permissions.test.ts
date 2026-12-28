import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ETIQUETA_ROL, moduloDeRuta, puede } from '@/lib/permissions';

const apiMocks = vi.hoisted(() => ({
  auth: vi.fn(),
  estado: vi.fn(),
  db: {
    actaCompromiso: { findUnique: vi.fn() },
  },
  obtenerObjetoR2: vi.fn(),
  obtenerPeriodosVisibles: vi.fn(),
  obtenerActasAdmin: vi.fn(),
  obtenerLlamadosAdmin: vi.fn(),
  generarExcelActas: vi.fn(),
  generarExcelLlamados: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: apiMocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: apiMocks.estado }));
vi.mock('@/lib/db', () => ({ db: apiMocks.db }));
vi.mock('@/lib/r2', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/r2')>();
  return {
    ...actual,
    obtenerObjetoR2: apiMocks.obtenerObjetoR2,
  };
});
vi.mock('@/lib/periodo', () => ({
  obtenerPeriodosVisibles: apiMocks.obtenerPeriodosVisibles,
}));
vi.mock('@/modules/disciplina/queries', () => ({
  obtenerActasAdmin: apiMocks.obtenerActasAdmin,
  obtenerLlamadosAdmin: apiMocks.obtenerLlamadosAdmin,
}));
vi.mock('@/modules/disciplina/exportar', () => ({
  generarExcelActas: apiMocks.generarExcelActas,
  generarExcelLlamados: apiMocks.generarExcelLlamados,
}));

import { requireApiUser } from '@/lib/api-guards';
import { GET as pdfGet } from '@/app/api/disciplina/actas/[id]/pdf/route';
import { GET as exportarGet } from '@/app/api/disciplina/exportar/route';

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

describe('autorización de actas PDF y exportación Excel de Disciplina', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'ADMIN' } });
    apiMocks.estado.mockResolvedValue({
      activo: true,
      dependenciaActiva: true,
      debeCambiarClave: false,
      tokenVersion: 1,
      becarioId: null,
      dependenciaId: null,
    });
    apiMocks.obtenerObjetoR2.mockResolvedValue({
      body: new Uint8Array([37, 80, 68, 70]).buffer,
      contentType: 'application/pdf',
    });
    apiMocks.obtenerPeriodosVisibles.mockResolvedValue([
      { id: 'p1', codigo: '2026-2', activo: true },
    ]);
    apiMocks.obtenerActasAdmin.mockResolvedValue([]);
    apiMocks.obtenerLlamadosAdmin.mockResolvedValue([]);
    apiMocks.generarExcelActas.mockResolvedValue(new ArrayBuffer(8));
    apiMocks.generarExcelLlamados.mockResolvedValue(new ArrayBuffer(8));
  });

  it('exportación Excel: solo Directiva OP-A (ADMIN) puede descargar', async () => {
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

  it('descarga PDF: ADMIN y BECARIO autorizados; DEPENDENCIA rechazada', async () => {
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

  it('handlers reales: exportar Excel y PDF aplican RBAC, visibilidad y ownership', async () => {
    const reqExport = new Request('https://bktrack.tech/api/disciplina/exportar?tipo=actas');

    apiMocks.auth.mockResolvedValue({ user: { id: 'b1', rol: 'BECARIO' } });
    expect((await exportarGet(reqExport)).status).toBe(403);

    apiMocks.auth.mockResolvedValue({ user: { id: 'admin', rol: 'ADMIN' } });
    expect((await exportarGet(reqExport)).status).toBe(200);

    const actaVisible = {
      numeroCiclo: 1,
      estado: 'PENDIENTE',
      visibleBecario: true,
      revocadaEn: null,
      archivoStorageKey: 'actas/2026-2/b1/acta.pdf',
      archivoNombre: 'acta-ana.pdf',
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    };
    const reqPdf = new Request('https://bktrack.tech/api/disciplina/actas/a1/pdf');
    const ctxPdf = { params: Promise.resolve({ id: 'a1' }) };

    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(actaVisible);
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(200);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(actaVisible);
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(200);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      ...actaVisible,
      visibleBecario: false,
    });
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(403);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u2', rol: 'BECARIO' } });
    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(actaVisible);
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(403);

    apiMocks.auth.mockResolvedValue({ user: { id: 'dep1', rol: 'DEPENDENCIA' } });
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(403);
  });
});

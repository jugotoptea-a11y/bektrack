import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ETIQUETA_ROL, moduloDeRuta, puede } from '@/lib/permissions';

const apiMocks = vi.hoisted(() => ({
  auth: vi.fn(),
  estado: vi.fn(),
  db: {
    actaCompromiso: { findUnique: vi.fn() },
    plantillaActa: { findFirst: vi.fn() },
    llamadoAtencion: { findMany: vi.fn() },
  },
  generarPdf: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: apiMocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: apiMocks.estado }));
vi.mock('@/lib/db', () => ({ db: apiMocks.db }));
vi.mock('@/modules/disciplina/acta-pdf', async () => {
  const { ActaPdfValidacionError } = await import('@/modules/disciplina/plantillas');
  return {
    ActaPdfValidacionError,
    generarActaPdf: apiMocks.generarPdf,
    verificarCabeEnUnaPagina: vi.fn(),
  };
});

import { requireApiUser } from '@/lib/api-guards';
import { POST as previewPost } from '@/app/api/disciplina/actas/preview/route';
import { GET as pdfGet } from '@/app/api/disciplina/actas/[id]/pdf/route';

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

  it('handlers reales: preview y descarga aplican RBAC y ownership', async () => {
    apiMocks.generarPdf.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
    const bodyPreview = JSON.stringify({
      actaId: 'a1',
      plantillaId: 't1',
      llamadoIds: ['1', '2', '3'],
      fechaGeneracion: '2026-04-02',
    });

    // Preview: solo ADMIN
    apiMocks.auth.mockResolvedValue({ user: { id: 'b1', rol: 'BECARIO' } });
    expect(
      (
        await previewPost(
          new Request('https://bktrack.tech/api/disciplina/actas/preview', {
            method: 'POST',
            headers: { 'sec-fetch-site': 'same-origin' },
            body: bodyPreview,
          }),
        )
      ).status,
    ).toBe(403);

    apiMocks.auth.mockResolvedValue({ user: { id: 'admin', rol: 'ADMIN' } });
    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      estado: 'PENDIENTE',
      becarioId: 'bec1',
      periodoId: 'p1',
      fechaGeneracion: null,
      revocadaEn: null,
      becario: { documento: '123', promocion: '2026', usuario: { nombre: 'Ana' } },
    });
    apiMocks.db.plantillaActa.findFirst.mockResolvedValueOnce({ cuerpoTexto: 'Hola {nombre}' });
    apiMocks.db.llamadoAtencion.findMany.mockResolvedValueOnce(
      ['1', '2', '3'].map((id) => ({
        id,
        creadoEn: new Date('2026-04-01T12:00:00Z'),
        motivo: 'Inasistencia',
        evento: null,
        jornadaStaff: null,
        actasVinculadas: [],
      })),
    );
    expect(
      (
        await previewPost(
          new Request('https://bktrack.tech/api/disciplina/actas/preview', {
            method: 'POST',
            headers: { 'sec-fetch-site': 'same-origin' },
            body: bodyPreview,
          }),
        )
      ).status,
    ).toBe(200);

    // Descarga PDF: ADMIN, BECARIO dueño, BECARIO ajeno y DEPENDENCIA
    const actaEmitida = {
      numeroCiclo: 1,
      fechaGeneracion: new Date(),
      revocadaEn: null,
      textoResueltoSnapshot: 'Texto',
      nombreSnapshot: 'Ana',
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    };
    const reqPdf = new Request('https://bktrack.tech/api/disciplina/actas/a1/pdf');
    const ctxPdf = { params: Promise.resolve({ id: 'a1' }) };

    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(actaEmitida);
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(200);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(actaEmitida);
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(200);

    apiMocks.auth.mockResolvedValue({ user: { id: 'u2', rol: 'BECARIO' } });
    apiMocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(actaEmitida);
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(403);

    apiMocks.auth.mockResolvedValue({ user: { id: 'dep1', rol: 'DEPENDENCIA' } });
    expect((await pdfGet(reqPdf, ctxPdf)).status).toBe(403);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  estado: vi.fn(),
  inicioAdmin: vi.fn(),
  cerrarAsistencia: vi.fn(),
  disciplinaAdmin: vi.fn(),
  revisarExcusa: vi.fn(),
  gestionarProyecto: vi.fn(),
  cargaProyectos: vi.fn(),
  listarBecarios: vi.fn(),
  fichaBecario: vi.fn(),
  agregarSeguimiento: vi.fn(),
  listarPeriodos: vi.fn(),
  listarTareas: vi.fn(),
  obtenerMetricas: vi.fn(),
  disponibilidad: vi.fn(),
  exportarProyectos: vi.fn(),
  exportarEvento: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: mocks.estado }));
vi.mock('@/modules/asistencia/service', () => ({
  obtenerInicioAdminService: mocks.inicioAdmin,
}));
vi.mock('@/modules/asistencia/exportar', () => ({
  generarExcelEventoAsistenciaService: mocks.exportarEvento,
}));
vi.mock('@/modules/disciplina/service', () => ({
  cerrarAsistenciaYEmitirLlamadosService: mocks.cerrarAsistencia,
  obtenerDisciplinaAdminService: mocks.disciplinaAdmin,
  revisarExcusaService: mocks.revisarExcusa,
  emitirLlamadoManualService: vi.fn(),
  levantarLlamadoService: vi.fn(),
  crearActaUploadIntentService: vi.fn(),
  confirmarActaUploadService: vi.fn(),
  cambiarVisibilidadActaService: vi.fn(),
  marcarActaFirmadaService: vi.fn(),
  revocarActaCompromisoService: vi.fn(),
}));
vi.mock('@/modules/proyectos/service', () => ({
  gestionarProyectoService: mocks.gestionarProyecto,
  obtenerCargaProyectosService: mocks.cargaProyectos,
  vincularMiembroProyectoService: vi.fn(),
  desvincularMiembroProyectoService: vi.fn(),
  crearEtapaProyectoService: vi.fn(),
  editarEtapaProyectoService: vi.fn(),
  eliminarEtapaProyectoService: vi.fn(),
  reordenarEtapaProyectoService: vi.fn(),
  revisarEtapaProyectoService: vi.fn(),
  crearProyectoTareaService: vi.fn(),
}));
vi.mock('@/modules/proyectos/exportar', () => ({
  generarExcelProyectosService: mocks.exportarProyectos,
}));
vi.mock('@/modules/crm/service', () => ({
  listarBecariosCrmService: mocks.listarBecarios,
  crearBecarioService: vi.fn(),
  obtenerFichaBecarioService: mocks.fichaBecario,
  editarBecarioService: vi.fn(),
  cambiarEstadoBecarioService: vi.fn(),
  eliminarBecarioService: vi.fn(),
  agregarSeguimientoService: mocks.agregarSeguimiento,
  actualizarHorasRequeridasService: vi.fn(),
  actualizarServicioPeriodoService: vi.fn(),
}));
vi.mock('@/modules/periodos/service', () => ({
  listarPeriodosAdminService: mocks.listarPeriodos,
  crearPeriodoAcademicoService: vi.fn(),
  actualizarPeriodoAcademicoService: vi.fn(),
}));
vi.mock('@/modules/tareas/service', () => ({
  listarTareasAdminService: mocks.listarTareas,
  crearTareaService: vi.fn(),
  cambiarEstadoTareaService: vi.fn(),
  eliminarTareaService: vi.fn(),
}));
vi.mock('@/modules/metricas/queries', () => ({
  obtenerMetricasResumen: mocks.obtenerMetricas,
}));
vi.mock('@/modules/horario/queries', () => ({
  consultarDisponibilidadHorarioService: mocks.disponibilidad,
}));

import { firmarTokenMovil } from '@/lib/mobile-auth';
import { GET as adminInicioGet } from '@/app/api/v1/admin/inicio/route';
import { POST as cerrarAsistPost } from '@/app/api/v1/eventos/[id]/cerrar-asistencia/route';
import { GET as discAdminGet } from '@/app/api/v1/disciplina/admin/route';
import { PATCH as proyGestionPatch } from '@/app/api/v1/proyectos/[id]/gestion/route';
import { GET as crmGet } from '@/app/api/v1/crm/becarios/route';
import { POST as segPost } from '@/app/api/v1/crm/becarios/[id]/seguimientos/route';
import { GET as periodosGet } from '@/app/api/v1/periodos/route';
import { GET as tareasGet } from '@/app/api/v1/tareas/route';
import { GET as metricasGet } from '@/app/api/v1/metricas/route';
import { GET as horarioGet } from '@/app/api/v1/horario/disponibilidad/route';
import { GET as exportProyGet } from '@/app/api/v1/exportar/proyectos/route';
import { GET as exportEventoGet } from '@/app/api/v1/exportar/eventos/[id]/route';

const SECRETO = 'test-secret-api-v1-ola3-2026-32ch';

function bearer(rol: 'ADMIN' | 'BECARIO' | 'DEPENDENCIA') {
  const token = firmarTokenMovil(
    { id: `u_${rol}`, rol, name: `Usuario ${rol}`, email: `${rol.toLowerCase()}@cuc.edu.co`, tv: 1 },
    { secreto: SECRETO },
  );
  return { Authorization: `Bearer ${token}` };
}

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv('MOBILE_JWT_SECRET', SECRETO);
  mocks.estado.mockResolvedValue({
    activo: true,
    debeCambiarClave: false,
    dependenciaActiva: true,
    tokenVersion: 1,
    becarioId: 'b1',
    dependenciaId: 'd1',
  });
});

describe('API v1 Ola 3 (Fase 11)', () => {
  it('protege rutas administrativas (inicio, crm, periodos, tareas, metricas, horario, disciplina)', async () => {
    mocks.inicioAdmin.mockResolvedValue({ ok: true, data: { kpis: {} } });
    mocks.listarBecarios.mockResolvedValue({ ok: true, data: [] });
    mocks.listarPeriodos.mockResolvedValue({ ok: true, data: [] });
    mocks.listarTareas.mockResolvedValue({ ok: true, data: [] });
    mocks.obtenerMetricas.mockResolvedValue({ becariosActivos: 10 });
    mocks.disponibilidad.mockResolvedValue({ ok: true, data: { estudiantes: [] } });
    mocks.disciplinaAdmin.mockResolvedValue({ ok: true, data: { actas: [] } });

    for (const [fn, url] of [
      [adminInicioGet, 'https://bktrack.tech/api/v1/admin/inicio'],
      [crmGet, 'https://bktrack.tech/api/v1/crm/becarios'],
      [periodosGet, 'https://bktrack.tech/api/v1/periodos'],
      [tareasGet, 'https://bktrack.tech/api/v1/tareas'],
      [metricasGet, 'https://bktrack.tech/api/v1/metricas'],
      [horarioGet, 'https://bktrack.tech/api/v1/horario/disponibilidad'],
      [discAdminGet, 'https://bktrack.tech/api/v1/disciplina/admin'],
    ] as const) {
      expect((await fn(new Request(url, { headers: bearer('ADMIN') }))).status).toBe(200);
      expect((await fn(new Request(url, { headers: bearer('BECARIO') }))).status).toBe(403);
      expect((await fn(new Request(url, { headers: bearer('DEPENDENCIA') }))).status).toBe(403);
    }
  });

  it('soporta mutaciones admin y exportaciones binarias .xlsx con cabeceras privadas', async () => {
    mocks.cerrarAsistencia.mockResolvedValue({ ok: true, data: { creados: 2, mensaje: 'ok' } });
    expect(
      (
        await cerrarAsistPost(
          new Request('https://bktrack.tech/api/v1/eventos/e1/cerrar-asistencia', {
            method: 'POST',
            headers: bearer('ADMIN'),
          }),
          { params: Promise.resolve({ id: 'e1' }) },
        )
      ).status,
    ).toBe(200);

    mocks.gestionarProyecto.mockResolvedValue({ ok: true, data: { ok: true, mensaje: 'ok' } });
    expect(
      (
        await proyGestionPatch(
          new Request('https://bktrack.tech/api/v1/proyectos/p1/gestion', {
            method: 'PATCH',
            headers: { ...bearer('ADMIN'), 'Content-Type': 'application/json' },
            body: JSON.stringify({ accion: 'ARCHIVAR', archivado: true }),
          }),
          { params: Promise.resolve({ id: 'p1' }) },
        )
      ).status,
    ).toBe(200);

    mocks.agregarSeguimiento.mockResolvedValue({ ok: true, data: { ok: true, mensaje: 'ok' } });
    expect(
      (
        await segPost(
          new Request('https://bktrack.tech/api/v1/crm/becarios/b1/seguimientos', {
            method: 'POST',
            headers: { ...bearer('ADMIN'), 'Content-Type': 'application/json' },
            body: JSON.stringify({ tipo: 'llamada', nota: 'Contacto exitoso' }),
          }),
          { params: Promise.resolve({ id: 'b1' }) },
        )
      ).status,
    ).toBe(201);

    mocks.exportarProyectos.mockResolvedValue({
      ok: true,
      data: { buffer: new Uint8Array([1, 2, 3]).buffer, filename: 'proyectos.xlsx' },
    });
    const resXlsx = await exportProyGet(
      new Request('https://bktrack.tech/api/v1/exportar/proyectos', {
        headers: bearer('BECARIO'),
      }),
    );
    expect(resXlsx.status).toBe(200);
    expect(resXlsx.headers.get('content-type')).toContain('spreadsheetml.sheet');
    expect(resXlsx.headers.get('x-content-type-options')).toBe('nosniff');

    mocks.exportarEvento.mockResolvedValue({
      ok: true,
      data: { buffer: new Uint8Array([4, 5, 6]).buffer, filename: 'asistencia_ev.xlsx' },
    });
    const resEv = await exportEventoGet(
      new Request('https://bktrack.tech/api/v1/exportar/eventos/e1', {
        headers: bearer('ADMIN'),
      }),
      { params: Promise.resolve({ id: 'e1' }) },
    );
    expect(resEv.status).toBe(200);
    expect(resEv.headers.get('content-disposition')).toContain('asistencia_ev.xlsx');
  });
});

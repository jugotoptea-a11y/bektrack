import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  estado: vi.fn(),
  inicioDep: vi.fn(),
  listarRegistros: vi.fn(),
  registrarHoras: vi.fn(),
  eliminarRegistro: vi.fn(),
  conteoHoras: vi.fn(),
  listarStaff: vi.fn(),
  crearStaff: vi.fn(),
  aprobarStaff: vi.fn(),
  valoracionesStaff: vi.fn(),
  cerrarJornada: vi.fn(),
  listarDeps: vi.fn(),
  trasladarDep: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: mocks.estado }));
vi.mock('@/modules/horas/service', () => ({
  obtenerInicioDependenciaService: mocks.inicioDep,
  listarRegistrosHorasService: mocks.listarRegistros,
  registrarHorasService: mocks.registrarHoras,
  eliminarRegistroHorasService: mocks.eliminarRegistro,
  obtenerConteoHorasAdminService: mocks.conteoHoras,
}));
vi.mock('@/modules/solicitudes-staff/service', () => ({
  listarSolicitudesStaffService: mocks.listarStaff,
  crearSolicitudStaffService: mocks.crearStaff,
  aprobarSolicitudStaffService: mocks.aprobarStaff,
  guardarEvaluacionesJornadaService: mocks.valoracionesStaff,
  obtenerSolicitudStaffDetalleService: vi.fn(),
  rechazarSolicitudStaffService: vi.fn(),
  eliminarSolicitudStaffService: vi.fn(),
}));
vi.mock('@/modules/disciplina/service', () => ({
  cerrarJornadaStaffService: mocks.cerrarJornada,
}));
vi.mock('@/modules/dependencias/service', () => ({
  listarDependenciasService: mocks.listarDeps,
  guardarDependenciaService: vi.fn(),
  patchDependenciaService: vi.fn(),
  eliminarPerfilDependenciaService: vi.fn(),
  trasladarBecarioDependenciaService: mocks.trasladarDep,
  quitarBecarioDependenciaService: vi.fn(),
}));

import { firmarTokenMovil } from '@/lib/mobile-auth';
import { GET as depInicioGet } from '@/app/api/v1/dependencia/inicio/route';
import { POST as horasPost } from '@/app/api/v1/horas/registros/route';
import { GET as conteoGet } from '@/app/api/v1/horas/conteo/route';
import { POST as staffPost } from '@/app/api/v1/staff/solicitudes/route';
import { POST as aprobarPost } from '@/app/api/v1/staff/solicitudes/[id]/aprobar/route';
import { POST as valoracionesPost } from '@/app/api/v1/staff/solicitudes/[id]/valoraciones/route';
import { POST as cerrarJornadaPost } from '@/app/api/v1/staff/jornadas/[id]/cerrar/route';
import { GET as depsGet } from '@/app/api/v1/dependencias/route';
import { POST as trasladarPost } from '@/app/api/v1/dependencias/asignaciones/trasladar/route';

const SECRETO = 'test-secret-api-v1-ola2-2026-32ch';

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

describe('API v1 Ola 2 (Fase 10)', () => {
  it('restringe /dependencia/inicio a DEPENDENCIA y /horas/conteo a ADMIN', async () => {
    mocks.inicioDep.mockResolvedValue({ ok: true, data: { kpis: {} } });
    expect(
      (
        await depInicioGet(
          new Request('https://bktrack.tech/api/v1/dependencia/inicio', {
            headers: bearer('DEPENDENCIA'),
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await depInicioGet(
          new Request('https://bktrack.tech/api/v1/dependencia/inicio', {
            headers: bearer('BECARIO'),
          }),
        )
      ).status,
    ).toBe(403);

    mocks.conteoHoras.mockResolvedValue({ ok: true, data: { filas: [] } });
    expect(
      (
        await conteoGet(
          new Request('https://bktrack.tech/api/v1/horas/conteo', {
            headers: bearer('ADMIN'),
          }),
        )
      ).status,
    ).toBe(200);
    expect(
      (
        await conteoGet(
          new Request('https://bktrack.tech/api/v1/horas/conteo', {
            headers: bearer('DEPENDENCIA'),
          }),
        )
      ).status,
    ).toBe(403);
  });

  it('impide a BECARIO registrar horas o crear solicitudes Staff', async () => {
    const resHoras = await horasPost(
      new Request('https://bktrack.tech/api/v1/horas/registros', {
        method: 'POST',
        headers: { ...bearer('BECARIO'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ documento: '12345', fecha: '2026-10-10', horas: 5, actividad: 'Test actividad' }),
      }),
    );
    expect(resHoras.status).toBe(403);

    mocks.registrarHoras.mockResolvedValue({ ok: true, data: { id: 'r1', mensaje: 'ok' } });
    const resDep = await horasPost(
      new Request('https://bktrack.tech/api/v1/horas/registros', {
        method: 'POST',
        headers: { ...bearer('DEPENDENCIA'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ documento: '12345', fecha: '2026-10-10', horas: 5, actividad: 'Apoyo social' }),
      }),
    );
    expect(resDep.status).toBe(201);

    const resStaffBec = await staffPost(
      new Request('https://bktrack.tech/api/v1/staff/solicitudes', {
        method: 'POST',
        headers: { ...bearer('BECARIO'), 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    );
    expect(resStaffBec.status).toBe(403);
  });

  it('autoriza aprobar/cerrar jornada/dependencias a ADMIN y valoraciones a DEPENDENCIA/ADMIN', async () => {
    mocks.aprobarStaff.mockResolvedValue({ ok: true, data: { ok: true, mensaje: 'Aprobada' } });
    expect(
      (
        await aprobarPost(
          new Request('https://bktrack.tech/api/v1/staff/solicitudes/s1/aprobar', {
            method: 'POST',
            headers: { ...bearer('DEPENDENCIA'), 'Content-Type': 'application/json' },
            body: JSON.stringify({ asignacionesPorJornada: [] }),
          }),
          { params: Promise.resolve({ id: 's1' }) },
        )
      ).status,
    ).toBe(403);

    mocks.valoracionesStaff.mockResolvedValue({ ok: true, data: { ok: true, mensaje: 'Guardado' } });
    expect(
      (
        await valoracionesPost(
          new Request('https://bktrack.tech/api/v1/staff/solicitudes/s1/valoraciones', {
            method: 'POST',
            headers: { ...bearer('DEPENDENCIA'), 'Content-Type': 'application/json' },
            body: JSON.stringify({ jornadaId: 'j1', evaluaciones: [{ becarioId: 'b1', calificacion: 5 }] }),
          }),
          { params: Promise.resolve({ id: 's1' }) },
        )
      ).status,
    ).toBe(200);

    mocks.cerrarJornada.mockResolvedValue({ ok: true, data: { creados: 1, mensaje: 'Cerrada' } });
    expect(
      (
        await cerrarJornadaPost(
          new Request('https://bktrack.tech/api/v1/staff/jornadas/j1/cerrar', {
            method: 'POST',
            headers: { ...bearer('ADMIN'), 'Content-Type': 'application/json' },
            body: JSON.stringify({ ausentes: ['b1'] }),
          }),
          { params: Promise.resolve({ id: 'j1' }) },
        )
      ).status,
    ).toBe(200);

    mocks.listarDeps.mockResolvedValue({ ok: true, data: [] });
    expect(
      (
        await depsGet(
          new Request('https://bktrack.tech/api/v1/dependencias', {
            headers: bearer('ADMIN'),
          }),
        )
      ).status,
    ).toBe(200);

    mocks.trasladarDep.mockResolvedValue({ ok: true, data: { ok: true, mensaje: 'Trasladado' } });
    expect(
      (
        await trasladarPost(
          new Request('https://bktrack.tech/api/v1/dependencias/asignaciones/trasladar', {
            method: 'POST',
            headers: { ...bearer('ADMIN'), 'Content-Type': 'application/json' },
            body: JSON.stringify({ becarioId: 'b1', dependenciaId: 'd2', fechaEfectiva: '2026-10-10' }),
          }),
        )
      ).status,
    ).toBe(200);
  });
});

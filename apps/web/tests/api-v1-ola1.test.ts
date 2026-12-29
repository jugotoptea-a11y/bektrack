import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  estado: vi.fn(),
  obtenerLoteQr: vi.fn(),
  procesarEscaneoQr: vi.fn(),
  obtenerCalendario: vi.fn(),
  obtenerInicioBecario: vi.fn(),
  obtenerHorasBecario: vi.fn(),
  obtenerApoyosStaff: vi.fn(),
  obtenerDisciplinaBecario: vi.fn(),
  crearExcusaIntent: vi.fn(),
  confirmarExcusaUpload: vi.fn(),
  firmarActaBecario: vi.fn(),
  listarProyectos: vi.fn(),
  obtenerDetalleProyecto: vi.fn(),
  generarUrlDescarga: vi.fn(),
}));

vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: mocks.estado }));
vi.mock('@/modules/asistencia/service', () => ({
  obtenerLoteQrBecarioService: mocks.obtenerLoteQr,
  obtenerCalendarioPorRolService: mocks.obtenerCalendario,
  obtenerInicioBecarioService: mocks.obtenerInicioBecario,
  listarEventosAdminService: vi.fn(),
  crearEventoService: vi.fn(),
  obtenerDetalleEventoService: vi.fn(),
  editarOReactivarEventoService: vi.fn(),
  eliminarOCancelarEventoService: vi.fn(),
}));
vi.mock('@/modules/asistencia/procesar-escaneo', () => ({
  procesarEscaneoQr: mocks.procesarEscaneoQr,
}));
vi.mock('@/modules/horas/service', () => ({
  obtenerHorasBecarioService: mocks.obtenerHorasBecario,
}));
vi.mock('@/modules/solicitudes-staff/service', () => ({
  obtenerApoyosStaffBecarioService: mocks.obtenerApoyosStaff,
}));
vi.mock('@/modules/disciplina/service', () => ({
  obtenerDisciplinaBecarioService: mocks.obtenerDisciplinaBecario,
  crearExcusaUploadIntentService: mocks.crearExcusaIntent,
  confirmarExcusaUploadService: mocks.confirmarExcusaUpload,
  firmarActaBecarioService: mocks.firmarActaBecario,
}));
vi.mock('@/modules/proyectos/service', () => ({
  listarProyectosService: mocks.listarProyectos,
  obtenerDetalleProyectoService: mocks.obtenerDetalleProyecto,
  crearProyectoService: vi.fn(),
}));
vi.mock('@/lib/archivos-privados', () => ({
  generarUrlDescargaPrivadaService: mocks.generarUrlDescarga,
}));

import { firmarTokenMovil } from '@/lib/mobile-auth';
import { GET as qrLoteGet } from '@/app/api/v1/asistencia/qr-lote/route';
import { POST as escanearPost } from '@/app/api/v1/asistencia/escanear/route';
import { GET as calendarioGet } from '@/app/api/v1/calendario/route';
import { GET as becarioInicioGet } from '@/app/api/v1/becario/inicio/route';
import { POST as excusaIntentPost } from '@/app/api/v1/disciplina/excusas/upload-intent/route';
import { POST as firmarActaPost } from '@/app/api/v1/disciplina/actas/[id]/firmar/route';
import { GET as proyectosGet } from '@/app/api/v1/proyectos/route';
import { POST as urlDescargaPost } from '@/app/api/v1/archivos/[tipo]/[id]/url-descarga/route';

const SECRETO = 'test-secret-api-v1-ola1-2026-32ch';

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

describe('API v1 Ola 1 (Fase 9)', () => {
  it('emite lote QR solo para BECARIO y bloquea ADMIN/DEPENDENCIA', async () => {
    mocks.obtenerLoteQr.mockResolvedValue({
      ok: true,
      data: {
        serverEpochMs: 1_700_000_000_000,
        pasoMs: 30_000,
        vigenciaMs: 60_000,
        tokens: [{ token: 'b1.1.2.sig', nbfMs: 1, expMs: 2 }],
      },
    });

    const okRes = await qrLoteGet(
      new Request('https://bktrack.tech/api/v1/asistencia/qr-lote', {
        headers: bearer('BECARIO'),
      }),
    );
    expect(okRes.status).toBe(200);

    const forbidRes = await qrLoteGet(
      new Request('https://bktrack.tech/api/v1/asistencia/qr-lote', {
        headers: bearer('ADMIN'),
      }),
    );
    expect(forbidRes.status).toBe(403);
  });

  it('procesa escaneo QR solo para ADMIN y valida payload', async () => {
    mocks.procesarEscaneoQr.mockResolvedValue({
      estado: 'ok',
      nombre: 'Ana Becaria',
      documento: '100234',
    });

    const res = await escanearPost(
      new Request('https://bktrack.tech/api/v1/asistencia/escanear', {
        method: 'POST',
        headers: { ...bearer('ADMIN'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventoId: 'ev1', token: 'b1.1.2.sig', tipo: 'INICIO' }),
      }),
    );
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.data.estado).toBe('ok');

    const becRes = await escanearPost(
      new Request('https://bktrack.tech/api/v1/asistencia/escanear', {
        method: 'POST',
        headers: { ...bearer('BECARIO'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventoId: 'ev1', token: 'b1.1.2.sig', tipo: 'INICIO' }),
      }),
    );
    expect(becRes.status).toBe(403);
  });

  it('entrega calendario para los 3 roles y proyectos solo para ADMIN/BECARIO', async () => {
    mocks.obtenerCalendario.mockResolvedValue({
      ok: true,
      data: { periodo: null, periodosVisibles: [], items: [] },
    });
    const calDep = await calendarioGet(
      new Request('https://bktrack.tech/api/v1/calendario', {
        headers: bearer('DEPENDENCIA'),
      }),
    );
    expect(calDep.status).toBe(200);

    mocks.listarProyectos.mockResolvedValue({
      ok: true,
      data: { periodo: null, periodosVisibles: [], proyectos: [] },
    });
    const proyBec = await proyectosGet(
      new Request('https://bktrack.tech/api/v1/proyectos', {
        headers: bearer('BECARIO'),
      }),
    );
    expect(proyBec.status).toBe(200);

    const proyDep = await proyectosGet(
      new Request('https://bktrack.tech/api/v1/proyectos', {
        headers: bearer('DEPENDENCIA'),
      }),
    );
    expect(proyDep.status).toBe(403);
  });

  it('gestiona inicio becario, upload-intent de excusa, firma de acta y url prefirmada', async () => {
    mocks.obtenerInicioBecario.mockResolvedValue({ ok: true, data: { periodo: null } });
    const inicioRes = await becarioInicioGet(
      new Request('https://bktrack.tech/api/v1/becario/inicio', {
        headers: bearer('BECARIO'),
      }),
    );
    expect(inicioRes.status).toBe(200);

    mocks.crearExcusaIntent.mockResolvedValue({
      ok: true,
      data: {
        intentId: 'int1',
        uploadUrl: 'https://r2.example.com/put',
        expiresInSeconds: 300,
        method: 'PUT',
        headers: { 'Content-Type': 'application/pdf' },
        maxBytes: 3 * 1024 * 1024,
        storageKeyStaging: 'staging/excusas/2026-2/b1/x.pdf',
      },
    });
    const intentRes = await excusaIntentPost(
      new Request('https://bktrack.tech/api/v1/disciplina/excusas/upload-intent', {
        method: 'POST',
        headers: { ...bearer('BECARIO'), 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombreArchivo: 'soporte.pdf',
          mime: 'application/pdf',
          tamano: 1024,
        }),
      }),
    );
    expect(intentRes.status).toBe(201);

    mocks.firmarActaBecario.mockResolvedValue({
      ok: true,
      data: { ok: true, mensaje: 'Acta firmada digitalmente.' },
    });
    const firmarRes = await firmarActaPost(
      new Request('https://bktrack.tech/api/v1/disciplina/actas/a1/firmar', {
        method: 'POST',
        headers: { ...bearer('BECARIO'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ aceptacion: true, versionDocumento: 'abc123' }),
      }),
      { params: Promise.resolve({ id: 'a1' }) },
    );
    expect(firmarRes.status).toBe(200);

    mocks.generarUrlDescarga.mockResolvedValue({
      ok: true,
      data: {
        url: 'https://r2.example.com/get',
        expiresInSeconds: 60,
        nombre: 'acta.pdf',
        mime: 'application/pdf',
      },
    });
    const urlRes = await urlDescargaPost(
      new Request('https://bktrack.tech/api/v1/archivos/acta/a1/url-descarga', {
        method: 'POST',
        headers: { ...bearer('BECARIO'), 'Content-Type': 'application/json' },
        body: JSON.stringify({ modo: 'ver' }),
      }),
      { params: Promise.resolve({ tipo: 'acta', id: 'a1' }) },
    );
    expect(urlRes.status).toBe(200);

    const badTipo = await urlDescargaPost(
      new Request('https://bktrack.tech/api/v1/archivos/invalido/a1/url-descarga', {
        method: 'POST',
        headers: { ...bearer('BECARIO'), 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
      { params: Promise.resolve({ tipo: 'invalido', id: 'a1' }) },
    );
    expect(badTipo.status).toBe(400);
  });
});

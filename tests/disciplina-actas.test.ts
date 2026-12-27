import { Prisma } from '@prisma/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const db = {
    $executeRaw: vi.fn(),
    becario: { findFirst: vi.fn() },
    actaCompromiso: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    actaLlamado: { findFirst: vi.fn() },
    llamadoAtencion: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    plantillaActa: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    excusa: { findUnique: vi.fn(), updateMany: vi.fn() },
  };
  return {
    db,
    guard: vi.fn(),
    transaccion: vi.fn(),
    cabe: vi.fn(),
    generarPdf: vi.fn(),
    periodoActivo: vi.fn(),
    auth: vi.fn(),
    estado: vi.fn(),
  };
});

vi.mock('@/lib/db', () => ({ db: { ...mocks.db, $transaction: mocks.transaccion } }));
vi.mock('@/lib/guards', () => ({ requireModule: mocks.guard }));
vi.mock('@/lib/periodo', () => ({ obtenerPeriodoActivo: mocks.periodoActivo }));
vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: mocks.estado }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/modules/disciplina/acta-pdf', async () => {
  const { ActaPdfValidacionError } = await import('@/modules/disciplina/plantillas');
  return {
    ActaPdfValidacionError,
    verificarCabeEnUnaPagina: mocks.cabe,
    generarActaPdf: mocks.generarPdf,
  };
});

import {
  emitirActaCompromiso,
  emitirLlamadoManual,
  guardarPlantillaActa,
  levantarLlamado,
  marcarActaFirmada,
  prepararActaCompromiso,
  revisarExcusa,
  revocarActaCompromiso,
} from '@/modules/disciplina/actions';
import {
  ActaPdfValidacionError,
  obtenerDatosActa,
  resolverPlantilla,
  SolicitudActaSchema,
  validarPlantillaTexto,
} from '@/modules/disciplina/plantillas';
import { POST as previewPost } from '@/app/api/disciplina/actas/preview/route';
import { GET as pdfGet } from '@/app/api/disciplina/actas/[id]/pdf/route';

const envOriginal = {
  AUTH_TRUST_HOST: process.env.AUTH_TRUST_HOST,
  AUTH_URL: process.env.AUTH_URL,
  NEXTAUTH_URL: process.env.NEXTAUTH_URL,
};

function mockLlamadosLibres(motivo = 'Inasistencia') {
  mocks.db.llamadoAtencion.findMany.mockResolvedValue(
    ['1', '2', '3'].map((id) => ({
      id,
      creadoEn: new Date('2026-04-01T12:00:00Z'),
      motivo,
      evento: null,
      jornadaStaff: null,
      actasVinculadas: [],
    })),
  );
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
  mocks.periodoActivo.mockResolvedValue({ id: 'p' });
  mocks.auth.mockResolvedValue({ user: { id: 'admin', rol: 'ADMIN' } });
  mocks.estado.mockResolvedValue({ activo: true, dependenciaActiva: true });
  mocks.transaccion.mockImplementation(async (fn) => fn(mocks.db));
  mocks.generarPdf.mockResolvedValue(new Uint8Array([37, 80, 68, 70]));
  delete process.env.AUTH_TRUST_HOST;
  delete process.env.AUTH_URL;
  delete process.env.NEXTAUTH_URL;
});

afterEach(() => {
  for (const [k, v] of Object.entries(envOriginal)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

describe('Plantillas y actas', () => {
  it('acepta únicamente marcadores conocidos y balanceados', () => {
    expect(validarPlantillaTexto('Hola {nombre}\r\nSegunda línea')).toBeNull();
    for (const texto of ['{otro}', '{nombre', '{{nombre}}', '<p>hola</p>', 'hola\u0000']) {
      expect(validarPlantillaTexto(texto)).toBeTruthy();
    }
    expect(
      resolverPlantilla('Hola {nombre}', {
        nombre: 'Ana',
        documento: '1',
        promocion: '2026',
        fecha_acta: 'hoy',
        fechas_llamados: '',
        motivos_llamados: '',
      }),
    ).toBe('Hola Ana');
  });

  it('normaliza CRLF, sanitiza motivos/valores y trata cuerpoFinal vacío como fallback', async () => {
    const parsedVacio = SolicitudActaSchema.safeParse({
      actaId: 'a',
      plantillaId: 't',
      llamadoIds: ['1', '2', '3'],
      fechaGeneracion: '2026-04-02',
      cuerpoFinal: '   ',
    });
    expect(parsedVacio.success).toBe(true);
    if (parsedVacio.success) expect(parsedVacio.data.cuerpoFinal).toBeUndefined();

    const parsedOmitido = SolicitudActaSchema.safeParse({
      actaId: 'a',
      plantillaId: 't',
      llamadoIds: ['1', '2', '3'],
      fechaGeneracion: '2026-04-02',
    });
    expect(parsedOmitido.success).toBe(true);
    if (parsedOmitido.success) expect(parsedOmitido.data.cuerpoFinal).toBeUndefined();

    mocks.db.actaCompromiso.findUnique.mockResolvedValue({
      estado: 'PENDIENTE',
      becarioId: 'b',
      periodoId: 'p',
      fechaGeneracion: null,
      revocadaEn: null,
      becario: { documento: '123', promocion: '2026', usuario: { nombre: 'Ana <script>' } },
    });
    mocks.db.plantillaActa.findFirst.mockResolvedValue({
      cuerpoTexto: 'Hola {nombre}\r\nMotivos:\r\n{motivos_llamados}',
    });
    mockLlamadosLibres('Falta {inyeccion} <tag>\r\nextra');

    const datos = await obtenerDatosActa(
      mocks.db as unknown as Prisma.TransactionClient,
      {
        actaId: 'a',
        plantillaId: 't',
        llamadoIds: ['1', '2', '3'],
        fechaGeneracion: '2026-04-02',
        cuerpoFinal: undefined,
      },
      new Date('2026-04-02T12:00:00-05:00'),
    );
    expect(datos.texto).not.toContain('\r');
    expect(datos.texto).not.toContain('{');
    expect(datos.texto).not.toContain('<');
    expect(datos.nombre).toBe('Ana  script');
    expect(datos.snapshot[0].motivo).not.toContain('{');
  });

  it('guarda, edita (activa explícito / descripcion null) y maneja P2002 / P2025', async () => {
    mocks.db.plantillaActa.create.mockResolvedValue({ id: 'tpl1' });
    const creada = await guardarPlantillaActa({
      nombre: 'Inasistencia',
      descripcion: '  ',
      cuerpoTexto: 'Hola {nombre}\r\n',
    });
    expect(creada.ok).toBe(true);
    expect(mocks.db.plantillaActa.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        descripcion: null,
        activa: true,
        cuerpoTexto: 'Hola {nombre}',
        creadoPorId: 'admin',
      }),
    });

    mocks.db.plantillaActa.update.mockResolvedValue({ id: 'tpl1' });
    const sinActiva = await guardarPlantillaActa(
      { nombre: 'Inasistencia', descripcion: null, cuerpoTexto: 'Hola {nombre}' },
      'tpl1',
    );
    expect(sinActiva.ok).toBe(false);

    const editada = await guardarPlantillaActa(
      { nombre: 'Inasistencia', descripcion: null, cuerpoTexto: 'Hola {nombre}', activa: false },
      'tpl1',
    );
    expect(editada.ok).toBe(true);
    expect(mocks.db.plantillaActa.update).toHaveBeenCalledWith({
      where: { id: 'tpl1' },
      data: expect.objectContaining({ activa: false, descripcion: null }),
    });

    mocks.db.plantillaActa.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: '6.4.1' }),
    );
    expect((await guardarPlantillaActa({ nombre: 'Inasistencia', cuerpoTexto: 'Hola' })).ok).toBe(false);

    mocks.db.plantillaActa.update.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('missing', { code: 'P2025', clientVersion: '6.4.1' }),
    );
    const noExiste = await guardarPlantillaActa(
      { nombre: 'X', descripcion: null, cuerpoTexto: 'Hola', activa: true },
      'missing',
    );
    expect(noExiste).toEqual({ ok: false, mensaje: 'Plantilla no encontrada.' });
  });

  it('prepararActaCompromiso ignora cuerpoFinal y siempre resuelve desde la plantilla', async () => {
    mocks.db.actaCompromiso.findUnique.mockResolvedValue({
      estado: 'PENDIENTE',
      becarioId: 'b',
      periodoId: 'p',
      fechaGeneracion: null,
      revocadaEn: null,
      becario: { documento: '123', promocion: '2026', usuario: { nombre: 'Ana' } },
    });
    mocks.db.plantillaActa.findFirst.mockResolvedValue({ cuerpoTexto: 'Base {nombre}' });
    mockLlamadosLibres();

    const res = await prepararActaCompromiso({
      actaId: 'a',
      plantillaId: 't',
      llamadoIds: ['1', '2', '3'],
      fechaGeneracion: '2026-04-02',
      cuerpoFinal: 'Texto manipulado',
    });
    expect(res).toEqual({ ok: true, texto: 'Base Ana' });
  });

  it('impide levantar un llamado vinculado antes de modificarlo', async () => {
    mocks.db.llamadoAtencion.findUnique.mockResolvedValue({ id: 'l', becarioId: 'b', periodoId: 'p' });
    mocks.db.actaLlamado.findFirst.mockResolvedValue({ id: 'v' });
    const resultado = await levantarLlamado('l', 'Motivo válido');
    expect(resultado.ok).toBe(false);
    expect(resultado.mensaje).toContain('Revoca');
    expect(mocks.db.$executeRaw).toHaveBeenCalled();
    expect(mocks.db.llamadoAtencion.updateMany).not.toHaveBeenCalled();
  });

  it('bloquea una excusa que afectaría un acta emitida', async () => {
    mocks.db.excusa.findUnique.mockResolvedValue({ id: 'e', becarioId: 'b', periodoId: 'p', eventoId: 'ev' });
    mocks.db.actaLlamado.findFirst.mockResolvedValue({ id: 'v' });
    expect((await revisarExcusa('e', 'APROBADA')).ok).toBe(false);
    expect(mocks.db.excusa.updateMany).not.toHaveBeenCalled();
  });

  it('emite con tres llamados libres y conserva el snapshot', async () => {
    const actaBorrador = {
      estado: 'PENDIENTE',
      becarioId: 'b',
      periodoId: 'p',
      fechaGeneracion: null,
      revocadaEn: null,
      becario: { documento: '123', promocion: '2026', usuario: { nombre: 'Ana' } },
    };
    // 1.ª fuera de tx (pre-validación), 2.ª dentro de tx (referencia), 3.ª dentro de tx (obtenerDatosActa).
    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce(actaBorrador)
      .mockResolvedValueOnce({ becarioId: 'b', periodoId: 'p' })
      .mockResolvedValueOnce(actaBorrador);
    mocks.db.plantillaActa.findFirst.mockResolvedValue({ cuerpoTexto: 'Hola {nombre}' });
    mockLlamadosLibres();
    mocks.db.llamadoAtencion.count.mockResolvedValue(0);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([]);
    const resultado = await emitirActaCompromiso({
      actaId: 'a',
      plantillaId: 't',
      llamadoIds: ['1', '2', '3'],
      fechaGeneracion: '2026-04-02',
    });
    expect(resultado.ok).toBe(true);
    expect(mocks.db.actaCompromiso.findUnique).toHaveBeenCalledTimes(3);
    expect(mocks.cabe).toHaveBeenCalledWith('Hola Ana', 'Ana');
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          textoResueltoSnapshot: 'Hola Ana',
          llamadosVinculados: { create: [{ llamadoId: '1' }, { llamadoId: '2' }, { llamadoId: '3' }] },
        }),
      }),
    );
  });

  it('rechaza emitirLlamadoManual cuando el becario está inactivo', async () => {
    mocks.db.becario.findFirst.mockResolvedValue(null);
    const form = new FormData();
    form.set('becarioId', 'b-inactivo');
    form.set('motivo', 'Motivo disciplinario válido');
    const msg = await emitirLlamadoManual(undefined, form);
    expect(msg).toContain('no está activo');
    expect(mocks.db.llamadoAtencion.create).not.toHaveBeenCalled();
  });

  it('rechaza fechas inválidas y llamados repetidos', async () => {
    const datos = { actaId: 'a', plantillaId: 't', llamadoIds: ['1', '2', '3'], fechaGeneracion: '2026-02-31' };
    expect((await emitirActaCompromiso(datos)).ok).toBe(false);
    expect((await emitirActaCompromiso({ ...datos, llamadoIds: ['1', '1', '2'] })).ok).toBe(false);
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });

  it('exige emisión para firmar y motivo para revocar', async () => {
    mocks.db.actaCompromiso.updateMany.mockResolvedValue({ count: 0 });
    const firma = await marcarActaFirmada('a');
    expect(firma.ok).toBe(false);
    expect(firma.mensaje).toContain('emitidas');
    expect(mocks.db.actaCompromiso.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ fechaGeneracion: { not: null }, revocadaEn: null }),
      }),
    );
    expect((await revocarActaCompromiso('a', ' ')).ok).toBe(false);
  });

  it('revoca sin reactivar borrador por defecto y recrea borrador si recrearBorrador=true', async () => {
    mocks.db.actaCompromiso.findUnique.mockResolvedValue({ becarioId: 'b', periodoId: 'p' });
    mocks.db.actaCompromiso.updateMany.mockResolvedValue({ count: 1 });
    expect((await revocarActaCompromiso('a', 'Corrección necesaria')).ok).toBe(true);
    expect(mocks.db.actaCompromiso.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ estado: 'ANULADA', motivoRevocacion: 'Corrección necesaria' }),
      }),
    );
    expect(mocks.db.actaCompromiso.create).not.toHaveBeenCalled();

    mocks.db.llamadoAtencion.count.mockResolvedValue(3);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([]);
    expect((await revocarActaCompromiso('a', 'Reemisión', true)).ok).toBe(true);
    expect(mocks.db.actaCompromiso.create).toHaveBeenCalledWith({
      data: { becarioId: 'b', periodoId: 'p', numeroCiclo: 1, estado: 'PENDIENTE' },
    });
  });

  it('rechaza acciones administrativas de un becario', async () => {
    mocks.guard.mockResolvedValue({ id: 'b', rol: 'BECARIO' });
    await expect(revocarActaCompromiso('a', 'Motivo válido')).rejects.toThrow();
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });
});

describe('Endpoints de actas PDF', () => {
  const payloadValido = JSON.stringify({
    actaId: 'a',
    plantillaId: 't',
    llamadoIds: ['1', '2', '3'],
    fechaGeneracion: '2026-04-02',
  });

  function prepararDatosPreview() {
    mocks.db.actaCompromiso.findUnique.mockResolvedValue({
      estado: 'PENDIENTE',
      becarioId: 'b',
      periodoId: 'p',
      fechaGeneracion: null,
      revocadaEn: null,
      becario: { documento: '123', promocion: '2026', usuario: { nombre: 'Ana' } },
    });
    mocks.db.plantillaActa.findFirst.mockResolvedValue({ cuerpoTexto: 'Hola {nombre}' });
    mockLlamadosLibres();
  }

  it('POST preview: valida rol, Origin, AUTH_TRUST_HOST, 413, 400, 500 y 200', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'b', rol: 'BECARIO' } });
    const res403Rol = await previewPost(
      new Request('https://bktrack.tech/api/disciplina/actas/preview', {
        method: 'POST',
        headers: { 'sec-fetch-site': 'same-origin' },
        body: payloadValido,
      }),
    );
    expect(res403Rol.status).toBe(403);

    mocks.auth.mockResolvedValue({ user: { id: 'admin', rol: 'ADMIN' } });
    const res403Origin = await previewPost(
      new Request('https://bktrack.tech/api/disciplina/actas/preview', {
        method: 'POST',
        headers: { origin: 'https://evil.example' },
        body: payloadValido,
      }),
    );
    expect(res403Origin.status).toBe(403);

    // Con AUTH_TRUST_HOST ausente, X-Forwarded-Host no se confía.
    const resNoTrust = await previewPost(
      new Request('http://127.0.0.1:3000/api/disciplina/actas/preview', {
        method: 'POST',
        headers: {
          origin: 'https://bktrack.tech',
          'x-forwarded-host': 'bktrack.tech',
          'x-forwarded-proto': 'https',
        },
        body: payloadValido,
      }),
    );
    expect(resNoTrust.status).toBe(403);

    // Con AUTH_TRUST_HOST=true, sí acepta el Origin reenviado.
    process.env.AUTH_TRUST_HOST = 'true';
    prepararDatosPreview();
    const res200 = await previewPost(
      new Request('http://127.0.0.1:3000/api/disciplina/actas/preview', {
        method: 'POST',
        headers: {
          origin: 'https://bktrack.tech',
          'x-forwarded-host': 'bktrack.tech',
          'x-forwarded-proto': 'https',
        },
        body: payloadValido,
      }),
    );
    expect(res200.status).toBe(200);
    expect(res200.headers.get('content-disposition')).toBe('inline');
    expect(mocks.generarPdf).toHaveBeenCalledWith('Hola Ana', 'Ana', { vistaPrevia: true });

    // Payload > 20,000 bytes UTF-8 => 413
    const grande = JSON.stringify({ texto: 'ñ'.repeat(10_500) });
    const res413 = await previewPost(
      new Request('https://bktrack.tech/api/disciplina/actas/preview', {
        method: 'POST',
        headers: {
          origin: 'https://bktrack.tech',
          'x-forwarded-host': 'bktrack.tech',
          'x-forwarded-proto': 'https',
        },
        body: grande,
      }),
    );
    expect(res413.status).toBe(413);

    // ActaPdfValidacionError => 400
    prepararDatosPreview();
    mocks.generarPdf.mockRejectedValueOnce(new ActaPdfValidacionError('No cabe en una página.'));
    const res400 = await previewPost(
      new Request('https://bktrack.tech/api/disciplina/actas/preview', {
        method: 'POST',
        headers: {
          origin: 'https://bktrack.tech',
          'x-forwarded-host': 'bktrack.tech',
          'x-forwarded-proto': 'https',
        },
        body: payloadValido,
      }),
    );
    expect(res400.status).toBe(400);

    // Error inesperado (p.ej. ENOENT) => 500
    prepararDatosPreview();
    mocks.generarPdf.mockRejectedValueOnce(new Error('ENOENT asset missing'));
    const res500 = await previewPost(
      new Request('https://bktrack.tech/api/disciplina/actas/preview', {
        method: 'POST',
        headers: {
          origin: 'https://bktrack.tech',
          'x-forwarded-host': 'bktrack.tech',
          'x-forwarded-proto': 'https',
        },
        body: payloadValido,
      }),
    );
    expect(res500.status).toBe(500);
  });

  it('GET pdf: valida 404, 403 ownership/visibleBecario/borrador/revocada, 409, 500 y 200', async () => {
    const req = new Request('https://bktrack.tech/api/disciplina/actas/a1/pdf');
    const ctx = { params: Promise.resolve({ id: 'a1' }) };

    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(null);
    expect((await pdfGet(req, ctx)).status).toBe(404);

    // Becario ajeno
    mocks.auth.mockResolvedValue({ user: { id: 'u2', rol: 'BECARIO' } });
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: new Date(),
      revocadaEn: null,
      textoResueltoSnapshot: 'Texto',
      nombreSnapshot: 'Ana',
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    expect((await pdfGet(req, ctx)).status).toBe(403);

    // Periodo oculto al becario
    mocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: new Date(),
      revocadaEn: null,
      textoResueltoSnapshot: 'Texto',
      nombreSnapshot: 'Ana',
      periodo: { visibleBecario: false },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    expect((await pdfGet(req, ctx)).status).toBe(403);

    // Borrador para becario
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: null,
      revocadaEn: null,
      textoResueltoSnapshot: null,
      nombreSnapshot: null,
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    expect((await pdfGet(req, ctx)).status).toBe(403);

    // Revocada para becario
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: new Date(),
      revocadaEn: new Date(),
      textoResueltoSnapshot: 'Texto',
      nombreSnapshot: 'Ana',
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    expect((await pdfGet(req, ctx)).status).toBe(403);

    // Admin sin snapshot => 409
    mocks.auth.mockResolvedValue({ user: { id: 'admin', rol: 'ADMIN' } });
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: null,
      revocadaEn: null,
      textoResueltoSnapshot: null,
      nombreSnapshot: null,
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    expect((await pdfGet(req, ctx)).status).toBe(409);

    // Error PDF => 500
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: new Date(),
      revocadaEn: new Date(),
      textoResueltoSnapshot: 'Texto',
      nombreSnapshot: 'Ana María',
      periodo: { visibleBecario: false },
      becario: { usuario: { id: 'u1', nombre: 'Ana María' } },
    });
    mocks.generarPdf.mockRejectedValueOnce(new Error('boom'));
    expect((await pdfGet(req, ctx)).status).toBe(500);

    // Admin histórico revocada => 200
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: new Date(),
      revocadaEn: new Date(),
      textoResueltoSnapshot: 'Texto histórico',
      nombreSnapshot: 'Ana María',
      periodo: { visibleBecario: false },
      becario: { usuario: { id: 'u1', nombre: 'Ana María' } },
    });
    const resAdmin = await pdfGet(req, ctx);
    expect(resAdmin.status).toBe(200);
    expect(resAdmin.headers.get('content-disposition')).toContain('acta-Ana Maria-1.pdf');

    // Becario dueño emitido y visible => 200
    mocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      fechaGeneracion: new Date(),
      revocadaEn: null,
      textoResueltoSnapshot: 'Texto emitido',
      nombreSnapshot: 'Ana',
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    expect((await pdfGet(req, ctx)).status).toBe(200);
  });
});

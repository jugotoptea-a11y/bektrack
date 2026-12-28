import ExcelJS from 'exceljs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const db = {
    $executeRaw: vi.fn(),
    $queryRaw: vi.fn(),
    becario: { findFirst: vi.fn(), findUnique: vi.fn() },
    actaCompromiso: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      update: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
      aggregate: vi.fn(),
    },
    actaLlamado: {
      findFirst: vi.fn(),
      deleteMany: vi.fn(),
      createMany: vi.fn(),
    },
    llamadoAtencion: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      count: vi.fn(),
      updateMany: vi.fn(),
      create: vi.fn(),
    },
    excusa: { findUnique: vi.fn(), updateMany: vi.fn(), aggregate: vi.fn() },
    student: { findMany: vi.fn() },
  };
  return {
    db,
    guard: vi.fn(),
    transaccion: vi.fn(),
    periodoActivo: vi.fn(),
    periodosVisibles: vi.fn(),
    auth: vi.fn(),
    estado: vi.fn(),
    r2Configurado: vi.fn(),
    subirObjetoR2: vi.fn(),
    obtenerObjetoR2: vi.fn(),
    eliminarObjetoR2: vi.fn(),
  };
});

vi.mock('@/lib/db', () => ({ db: { ...mocks.db, $transaction: mocks.transaccion } }));
vi.mock('@/lib/guards', () => ({ requireModule: mocks.guard }));
vi.mock('@/lib/periodo', () => ({
  obtenerPeriodoActivo: mocks.periodoActivo,
  obtenerPeriodosVisibles: mocks.periodosVisibles,
}));
vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: mocks.estado }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/r2', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/r2')>();
  return {
    ...actual,
    r2Configurado: mocks.r2Configurado,
    subirObjetoR2: mocks.subirObjetoR2,
    obtenerObjetoR2: mocks.obtenerObjetoR2,
    eliminarObjetoR2: mocks.eliminarObjetoR2,
  };
});

import {
  cambiarVisibilidadActa,
  emitirActaCompromiso,
  emitirLlamadoManual,
  firmarActaBecario,
  levantarLlamado,
  marcarActaFirmada,
  revisarExcusa,
  revocarActaCompromiso,
} from '@/modules/disciplina/actions';
import {
  asegurarExtensionPdf,
  calcularVersionActa,
} from '@/modules/disciplina/reglas';
import {
  generarExcelActas,
  generarExcelLlamados,
} from '@/modules/disciplina/exportar';
import { GET as pdfGet } from '@/app/api/disciplina/actas/[id]/pdf/route';
import { GET as exportarGet } from '@/app/api/disciplina/exportar/route';

function crearFormEmision({
  actaId = 'a1',
  fechaGeneracion = '2026-04-02',
  llamadoIds = ['l1', 'l2', 'l3'],
  visibleBecario = false,
  archivo = new File([Buffer.from('%PDF-1.7\ncontenido')], 'acta-compromiso.pdf', {
    type: 'application/pdf',
  }),
}: {
  actaId?: string;
  fechaGeneracion?: string;
  llamadoIds?: string[];
  visibleBecario?: boolean;
  archivo?: File | null;
} = {}) {
  const fd = new FormData();
  fd.set('actaId', actaId);
  fd.set('fechaGeneracion', fechaGeneracion);
  fd.set('visibleBecario', visibleBecario ? 'true' : 'false');
  for (const id of llamadoIds) fd.append('llamadoIds', id);
  if (archivo) fd.set('archivo', archivo);
  return fd;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
  mocks.periodoActivo.mockResolvedValue({ id: 'p1', codigo: '2026-2' });
  mocks.periodosVisibles.mockResolvedValue([{ id: 'p1', codigo: '2026-2', activo: true }]);
  mocks.auth.mockResolvedValue({ user: { id: 'admin', rol: 'ADMIN' } });
  mocks.estado.mockResolvedValue({ activo: true, dependenciaActiva: true });
  mocks.transaccion.mockImplementation(async (fn) => fn(mocks.db));
  mocks.r2Configurado.mockReturnValue(true);
  mocks.subirObjetoR2.mockResolvedValue(undefined);
  mocks.eliminarObjetoR2.mockResolvedValue(undefined);
  mocks.obtenerObjetoR2.mockResolvedValue({
    body: new Uint8Array([37, 80, 68, 70]).buffer,
    contentType: 'application/pdf',
  });
  mocks.db.excusa.aggregate.mockResolvedValue({ _sum: { soporteTamano: 0 } });
  mocks.db.actaCompromiso.aggregate.mockResolvedValue({ _sum: { archivoTamano: 0 } });
  mocks.db.student.findMany.mockResolvedValue([]);
});

describe('Reglas puras de Disciplina (reglas.ts)', () => {
  it('normaliza extensión .pdf única sin duplicados y dentro del límite', () => {
    expect(asegurarExtensionPdf('Acta Final.PDF.pdf', 'fallback')).toBe('Acta Final.pdf');
    expect(asegurarExtensionPdf('   ', 'acta-Ana María-1')).toBe('acta-Ana Maria-1.pdf');
    const largo = asegurarExtensionPdf('a'.repeat(200) + '.pdf', 'fallback', 30);
    expect(largo.endsWith('.pdf')).toBe(true);
    expect(largo.length).toBeLessThanOrEqual(30);
  });

  it('calcula token opaco de versión que cambia al modificar storageKey o actualizadoEn', () => {
    const t1 = new Date('2026-04-01T12:00:00.000Z');
    const t2 = new Date('2026-04-01T12:05:00.000Z');
    const v1 = calcularVersionActa({ archivoStorageKey: 'actas/1.pdf', actualizadoEn: t1 });
    const v2 = calcularVersionActa({ archivoStorageKey: 'actas/2.pdf', actualizadoEn: t1 });
    const v3 = calcularVersionActa({ archivoStorageKey: 'actas/1.pdf', actualizadoEn: t2 });
    expect(v1).toHaveLength(24);
    expect(v1).not.toContain('actas/');
    expect(v1).not.toBe(v2);
    expect(v1).not.toBe(v3);
  });
});

describe('Corrección Bug #1: 3 llamados vigentes = 1 acta (partición disjunta)', () => {
  it('6 llamados con 1 acta legacy FIRMADA sin ActaLlamado produce exactamente 1 borrador (2 actas en total, anula excedente)', async () => {
    mocks.db.becario.findFirst.mockResolvedValue({ id: 'b1' });
    // 6 llamados libres porque el acta legacy FIRMADA no tiene filas en ActaLlamado.
    mocks.db.llamadoAtencion.count.mockResolvedValue(6);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([
      {
        id: 'a-legacy',
        numeroCiclo: 1,
        estado: 'FIRMADA',
        emitidaEn: null,
        archivoStorageKey: null,
        revocadaEn: null,
        _count: { llamadosVinculados: 0 },
      },
      {
        id: 'a-borr-1',
        numeroCiclo: 2,
        estado: 'PENDIENTE',
        emitidaEn: null,
        archivoStorageKey: null,
        revocadaEn: null,
        _count: { llamadosVinculados: 0 },
      },
      {
        id: 'a-borr-2-extra',
        numeroCiclo: 3,
        estado: 'PENDIENTE',
        emitidaEn: null,
        archivoStorageKey: null,
        revocadaEn: null,
        _count: { llamadosVinculados: 0 },
      },
    ]);

    const fd = new FormData();
    fd.set('becarioId', 'b1');
    fd.set('motivo', 'Sexto llamado de atención');
    const msg = await emitirLlamadoManual(undefined, fd);

    expect(msg).toContain('emitido');
    // requeridos = floor((6 - 1*3)/3) = 1 -> anula únicamente a-borr-2-extra y NO crea actas nuevas.
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledTimes(1);
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledWith({
      where: { id: 'a-borr-2-extra' },
      data: expect.objectContaining({ estado: 'ANULADA', visibleBecario: false }),
    });
    expect(mocks.db.actaCompromiso.create).not.toHaveBeenCalled();
  });

  it('6 llamados con 1 acta FIRMADA vinculada a 3 llamados (libres = 3) no descuenta doble cupoLegacy', async () => {
    mocks.db.becario.findFirst.mockResolvedValue({ id: 'b1' });
    mocks.db.llamadoAtencion.count.mockResolvedValue(3);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([
      {
        id: 'a-v13',
        numeroCiclo: 1,
        estado: 'FIRMADA',
        emitidaEn: new Date(),
        archivoStorageKey: 'actas/2026-2/b1/1.pdf',
        revocadaEn: null,
        _count: { llamadosVinculados: 3 },
      },
    ]);

    const fd = new FormData();
    fd.set('becarioId', 'b1');
    fd.set('motivo', 'Sexto llamado con acta vinculada');
    await emitirLlamadoManual(undefined, fd);

    expect(mocks.db.actaCompromiso.create).toHaveBeenCalledWith({
      data: {
        becarioId: 'b1',
        periodoId: 'p1',
        numeroCiclo: 2,
        estado: 'PENDIENTE',
        visibleBecario: false,
      },
    });
  });
});

describe('Emisión de actas PDF en R2, visibilidad, firma y revocación', () => {
  it('emite acta con PDF en R2, vincula 3 llamados libres y limpia PDF anterior tras COMMIT', async () => {
    const actaPre = {
      id: 'a1',
      becarioId: 'b1',
      periodoId: 'p1',
      numeroCiclo: 1,
      estado: 'PENDIENTE',
      emitidaEn: new Date('2026-04-01T12:00:00Z'),
      visibleBecario: false,
      revocadaEn: null,
      archivoStorageKey: 'actas/2026-2/b1/old.pdf',
      archivoTamano: 100,
      periodo: { codigo: '2026-2' },
    };
    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce(actaPre)
      .mockResolvedValueOnce({ id: 'a1', becarioId: 'b1', periodoId: 'p1' })
      .mockResolvedValueOnce(actaPre);
    mocks.db.llamadoAtencion.findMany.mockResolvedValue([
      { id: 'l1' },
      { id: 'l2' },
      { id: 'l3' },
    ]);
    mocks.db.llamadoAtencion.count.mockResolvedValue(0);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([]);

    const res = await emitirActaCompromiso(crearFormEmision({ visibleBecario: true }));

    expect(res.ok).toBe(true);
    expect(mocks.subirObjetoR2).toHaveBeenCalledTimes(1);
    expect(mocks.db.actaLlamado.deleteMany).toHaveBeenCalledWith({ where: { actaId: 'a1' } });
    expect(mocks.db.actaLlamado.createMany).toHaveBeenCalledWith({
      data: [
        { actaId: 'a1', llamadoId: 'l1' },
        { actaId: 'a1', llamadoId: 'l2' },
        { actaId: 'a1', llamadoId: 'l3' },
      ],
    });
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'a1' },
        data: expect.objectContaining({
          visibleBecario: true,
          archivoMime: 'application/pdf',
          archivoNombre: 'acta-compromiso.pdf',
        }),
      }),
    );
    expect(mocks.eliminarObjetoR2).toHaveBeenCalledWith('actas/2026-2/b1/old.pdf');
  });

  it('bloquea edición de PDF si el acta ya está visible al becario (anti-TOCTOU)', async () => {
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      id: 'a1',
      becarioId: 'b1',
      periodoId: 'p1',
      estado: 'PENDIENTE',
      visibleBecario: true,
      revocadaEn: null,
      archivoStorageKey: 'actas/2026-2/b1/1.pdf',
      periodo: { codigo: '2026-2' },
    });

    const res = await emitirActaCompromiso(crearFormEmision());
    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain('Oculta el acta');
    expect(mocks.subirObjetoR2).not.toHaveBeenCalled();
  });

  it('elimina el objeto recién subido a R2 si falla la transacción SQL (rollback limpio)', async () => {
    const actaBorrador = {
      id: 'a1',
      becarioId: 'b1',
      periodoId: 'p1',
      numeroCiclo: 1,
      estado: 'PENDIENTE',
      emitidaEn: null,
      visibleBecario: false,
      revocadaEn: null,
      archivoStorageKey: null,
      archivoTamano: null,
      periodo: { codigo: '2026-2' },
    };
    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce(actaBorrador)
      .mockResolvedValueOnce({ id: 'a1', becarioId: 'b1', periodoId: 'p1' })
      .mockResolvedValueOnce({ ...actaBorrador, visibleBecario: true }); // cambió concurrentemente
    mocks.db.llamadoAtencion.findMany.mockResolvedValue([
      { id: 'l1' },
      { id: 'l2' },
      { id: 'l3' },
    ]);

    const res = await emitirActaCompromiso(crearFormEmision());
    expect(res.ok).toBe(false);
    expect(mocks.subirObjetoR2).toHaveBeenCalledTimes(1);
    expect(mocks.eliminarObjetoR2).toHaveBeenCalledTimes(1);
  });

  it('rechaza fechas inválidas, llamados repetidos y PDF con magic bytes inválidos', async () => {
    expect(
      (await emitirActaCompromiso(crearFormEmision({ fechaGeneracion: '2026-02-31' }))).ok,
    ).toBe(false);
    expect(
      (await emitirActaCompromiso(crearFormEmision({ llamadoIds: ['l1', 'l1', 'l2'] }))).ok,
    ).toBe(false);

    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      id: 'a1',
      becarioId: 'b1',
      periodoId: 'p1',
      numeroCiclo: 1,
      estado: 'PENDIENTE',
      visibleBecario: false,
      revocadaEn: null,
      archivoStorageKey: null,
      periodo: { codigo: '2026-2' },
    });
    mocks.db.llamadoAtencion.findMany.mockResolvedValueOnce([
      { id: 'l1' },
      { id: 'l2' },
      { id: 'l3' },
    ]);
    const falsoPdf = new File([Buffer.from('NO ES PDF')], 'falso.pdf', {
      type: 'application/pdf',
    });
    const resMagic = await emitirActaCompromiso(crearFormEmision({ archivo: falsoPdf }));
    expect(resMagic.ok).toBe(false);
    expect(resMagic.mensaje).toContain('PDF válido');
    expect(mocks.subirObjetoR2).not.toHaveBeenCalled();
  });

  it('cambiarVisibilidadActa impide hacer visible un borrador sin PDF y permite en emitida/FIRMADA', async () => {
    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce({ id: 'a1', becarioId: 'b1', periodoId: 'p1' })
      .mockResolvedValueOnce({
        id: 'a1',
        estado: 'PENDIENTE',
        emitidaEn: null,
        archivoStorageKey: null,
        revocadaEn: null,
      });
    expect((await cambiarVisibilidadActa('a1', true)).ok).toBe(false);

    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce({ id: 'a2', becarioId: 'b1', periodoId: 'p1' })
      .mockResolvedValueOnce({
        id: 'a2',
        estado: 'FIRMADA',
        emitidaEn: null,
        archivoStorageKey: null,
        revocadaEn: null,
      });
    expect((await cambiarVisibilidadActa('a2', true)).ok).toBe(true);
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledWith({
      where: { id: 'a2' },
      data: { visibleBecario: true },
    });
  });

  it('firmarActaBecario valida rol, ownership, visibilidad, versionDocumento anti-TOCTOU y firma', async () => {
    const actualizadoEn = new Date('2026-04-02T15:00:00.000Z');
    const storageKey = 'actas/2026-2/b1/acta.pdf';
    const versionOk = calcularVersionActa({ archivoStorageKey: storageKey, actualizadoEn });

    mocks.guard.mockResolvedValue({ id: 'u1', rol: 'BECARIO' });
    mocks.db.becario.findUnique.mockResolvedValue({ id: 'b1' });

    // Token obsoleto => rechazo anti-TOCTOU
    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce({ id: 'a1', becarioId: 'b1', periodoId: 'p1' })
      .mockResolvedValueOnce({
        id: 'a1',
        becarioId: 'b1',
        estado: 'PENDIENTE',
        emitidaEn: new Date(),
        archivoStorageKey: storageKey,
        visibleBecario: true,
        revocadaEn: null,
        actualizadoEn,
        periodo: { visibleBecario: true },
      });
    const resStale = await firmarActaBecario('a1', true, 'version-vieja');
    expect(resStale.ok).toBe(false);
    expect(resStale.mensaje).toContain('cambió recientemente');
    expect(mocks.db.actaCompromiso.update).not.toHaveBeenCalled();

    // Token vigente => firma exitosa
    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce({ id: 'a1', becarioId: 'b1', periodoId: 'p1' })
      .mockResolvedValueOnce({
        id: 'a1',
        becarioId: 'b1',
        estado: 'PENDIENTE',
        emitidaEn: new Date(),
        archivoStorageKey: storageKey,
        visibleBecario: true,
        revocadaEn: null,
        actualizadoEn,
        periodo: { visibleBecario: true },
      });
    const resOk = await firmarActaBecario('a1', true, versionOk);
    expect(resOk.ok).toBe(true);
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledWith({
      where: { id: 'a1' },
      data: expect.objectContaining({
        estado: 'FIRMADA',
        firmadaPorId: 'u1',
        firmadaEn: expect.any(Date),
      }),
    });
  });

  it('impide levantar llamado vinculado y bloquear excusa sobre acta emitida', async () => {
    mocks.db.llamadoAtencion.findUnique.mockResolvedValue({
      id: 'l1',
      becarioId: 'b1',
      periodoId: 'p1',
    });
    mocks.db.actaLlamado.findFirst.mockResolvedValue({ id: 'v1' });
    const lev = await levantarLlamado('l1', 'Motivo válido');
    expect(lev.ok).toBe(false);
    expect(lev.mensaje).toContain('Revoca');

    mocks.db.excusa.findUnique.mockResolvedValue({
      id: 'ex1',
      becarioId: 'b1',
      periodoId: 'p1',
      eventoId: 'ev1',
    });
    expect((await revisarExcusa('ex1', 'APROBADA')).ok).toBe(false);
  });

  it('marcarActaFirmada valida observaciones <= 1000 y exige PDF emitido; revocarActaCompromiso permite legacy FIRMADA', async () => {
    expect((await marcarActaFirmada('a1', 'x'.repeat(1001))).ok).toBe(false);

    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      id: 'a1',
      becarioId: 'b1',
      periodoId: 'p1',
    });
    mocks.db.actaCompromiso.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await marcarActaFirmada('a1')).ok).toBe(false);

    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      id: 'a-legacy',
      becarioId: 'b1',
      periodoId: 'p1',
    });
    mocks.db.actaCompromiso.updateMany.mockResolvedValueOnce({ count: 1 });
    expect((await revocarActaCompromiso('a-legacy', 'Error administrativo')).ok).toBe(true);
    expect(mocks.db.actaCompromiso.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          revocadaEn: null,
          OR: expect.arrayContaining([{ estado: 'FIRMADA' }]),
        }),
        data: expect.objectContaining({ estado: 'ANULADA', visibleBecario: false }),
      }),
    );
  });
});

describe('Endpoints GET /api/disciplina/actas/[id]/pdf y /api/disciplina/exportar', () => {
  it('GET pdf: sirve desde R2, valida 404/403/409/502/200, modo=ver inline y CSP frame-ancestors none', async () => {
    const reqDescarga = new Request('https://bktrack.tech/api/disciplina/actas/a1/pdf');
    const reqVer = new Request('https://bktrack.tech/api/disciplina/actas/a1/pdf?modo=ver');
    const ctx = { params: Promise.resolve({ id: 'a1' }) };

    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce(null);
    expect((await pdfGet(reqDescarga, ctx)).status).toBe(404);

    // Admin sin PDF => 409
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      estado: 'PENDIENTE',
      visibleBecario: false,
      revocadaEn: null,
      archivoStorageKey: null,
      archivoNombre: null,
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    expect((await pdfGet(reqDescarga, ctx)).status).toBe(409);

    // Error R2 => 502
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      estado: 'PENDIENTE',
      visibleBecario: true,
      revocadaEn: null,
      archivoStorageKey: 'actas/1.pdf',
      archivoNombre: 'acta-ana.pdf',
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    mocks.obtenerObjetoR2.mockRejectedValueOnce(new Error('R2 down'));
    expect((await pdfGet(reqDescarga, ctx)).status).toBe(502);

    // Becario dueño visible con ?modo=ver => 200 inline + CSP frame-ancestors 'none'
    mocks.auth.mockResolvedValue({ user: { id: 'u1', rol: 'BECARIO' } });
    mocks.db.actaCompromiso.findUnique.mockResolvedValueOnce({
      numeroCiclo: 1,
      estado: 'PENDIENTE',
      visibleBecario: true,
      revocadaEn: null,
      archivoStorageKey: 'actas/1.pdf',
      archivoNombre: 'acta-ana.pdf.pdf',
      periodo: { visibleBecario: true },
      becario: { usuario: { id: 'u1', nombre: 'Ana' } },
    });
    const resVer = await pdfGet(reqVer, ctx);
    expect(resVer.status).toBe(200);
    expect(resVer.headers.get('content-type')).toBe('application/pdf');
    expect(resVer.headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
    expect(resVer.headers.get('content-disposition')).toBe('inline; filename="acta-ana.pdf"');
  });

  it('GET exportar: valida tipo (400), periodo estricto (404 sin fallback) y genera Excel con rótulos canónicos', async () => {
    expect(
      (await exportarGet(new Request('https://bktrack.tech/api/disciplina/exportar?tipo=otro'))).status,
    ).toBe(400);

    expect(
      (await exportarGet(new Request('https://bktrack.tech/api/disciplina/exportar?tipo=actas&periodo=2099-9'))).status,
    ).toBe(404);

    // Verificar libros generados con ExcelJS
    const bufActas = await generarExcelActas([
      {
        id: 'a1',
        becarioId: 'b1',
        numeroAparicion: 2,
        numeroCiclo: 1,
        promocion: '2025',
        documento: '1045123456',
        becarioNombre: '=FORMULA()',
        correo: 'ana@cuc.edu.co',
        semestre: 5,
        fechaIso: '2026-04-02',
        fechaGeneracionIso: '2026-04-02',
        estado: 'PENDIENTE',
        estadoEtiqueta: 'No firmada',
        emitida: true,
        tienePdf: true,
        archivoNombre: 'acta.pdf',
        visibleBecario: true,
        revocada: false,
        firmadaEnIso: null,
        observaciones: null,
        motivoAnulacion: null,
        motivoRevocacion: null,
        llamadosVinculadosIds: ['l1', 'l2', 'l3'],
        creadoEnTexto: '2/4/2026',
      },
    ]);
    const wbActas = new ExcelJS.Workbook();
    await wbActas.xlsx.load(bufActas);
    const wsActas = wbActas.getWorksheet('Actas');
    expect(wsActas?.getRow(1).values).toEqual([
      undefined,
      'N° Aparición',
      'Promoción',
      'Documento',
      'Becario',
      'Correo',
      'Semestre',
      'Fecha',
      'Estado',
    ]);
    expect(wsActas?.getRow(2).getCell(4).value).toBe("'=FORMULA()");

    const bufLlamados = await generarExcelLlamados([
      {
        id: 'l1',
        becarioId: 'b1',
        promocion: '2025',
        documento: '1045123456',
        becarioNombre: 'Ana Pérez',
        correo: 'ana@cuc.edu.co',
        semestre: 5,
        fechaIso: '2026-04-01',
        tipoEvento: 'Reunión',
        motivo: 'Asamblea General',
        motivoDetalle: 'Inasistencia a reunión: Asamblea General',
        estado: 'VIGENTE',
        motivoAnulacion: null,
        actaActivaId: null,
        vinculadoActaActiva: false,
      },
    ]);
    const wbLlamados = new ExcelJS.Workbook();
    await wbLlamados.xlsx.load(bufLlamados);
    const wsLlamados = wbLlamados.getWorksheet('Llamados');
    expect(wsLlamados?.getRow(1).values).toEqual([
      undefined,
      'Promoción',
      'Documento',
      'Becario',
      'Correo',
      'Semestre',
      'Fecha',
      'Tipo de evento',
      'Motivo',
    ]);
  });
});

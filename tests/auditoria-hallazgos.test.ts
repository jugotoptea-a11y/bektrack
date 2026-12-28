import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Prisma } from '@prisma/client';

const mocks = vi.hoisted(() => {
  const db = {
    $executeRaw: vi.fn(),
    actaLlamado: { findFirst: vi.fn() },
    becario: { findMany: vi.fn(), findUnique: vi.fn(), findFirst: vi.fn() },
    usuario: { create: vi.fn(), update: vi.fn() },
    dependencia: { findMany: vi.fn(), findFirst: vi.fn(), findUnique: vi.fn(), findUniqueOrThrow: vi.fn(), create: vi.fn(), update: vi.fn() },
    periodoAcademico: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    evento: { create: vi.fn() },
    solicitudStaff: { create: vi.fn(), findUnique: vi.fn() },
    solicitudStaffJornada: { findFirst: vi.fn() },
    solicitudStaffBecario: { updateMany: vi.fn() },
    registroHoras: { aggregate: vi.fn() },
    excusa: { findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
    llamadoAtencion: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn(), updateMany: vi.fn(), count: vi.fn() },
    actaCompromiso: { findUnique: vi.fn(), findMany: vi.fn(), create: vi.fn(), updateMany: vi.fn(), update: vi.fn() },
    seguimiento: { create: vi.fn() },
    asignacionStaff: { findMany: vi.fn() },
    $transaction: vi.fn(),
  };
  return { db, guard: vi.fn(), mobile: vi.fn(), turnos: vi.fn(), resumen: vi.fn() };
});
vi.mock('@/lib/db', () => ({ db: mocks.db }));
vi.mock('@/lib/guards', () => ({ requireModule: mocks.guard }));
vi.mock('@/lib/estado-usuario', () => ({ invalidarEstadoUsuarios: vi.fn() }));
vi.mock('@/lib/mobile-auth', () => ({ requireMobileUser: mocks.mobile }));
vi.mock('@/modules/solicitudes-staff/becario', () => ({ solicitudesAsignadasBecario: mocks.turnos }));
vi.mock('@/modules/horas/queries', () => ({ resumenHoras: mocks.resumen }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('bcryptjs', () => ({ default: { hash: vi.fn().mockResolvedValue('hash') } }));

import { crearEventoUnificado } from '@/modules/asistencia/actions';
import { crearSolicitudStaff, guardarEvaluacionesJornada } from '@/modules/solicitudes-staff/actions';
import { emitirLlamadoManual, levantarLlamado, marcarActaFirmada, revisarExcusa } from '@/modules/disciplina/actions';
import { alternarActiva, guardarDependencia } from '@/modules/dependencias/actions';
import { analizarArchivoDependencias, confirmarImportacionDependencias } from '@/modules/dependencias/importar';
import { cambiarEstadoBecario } from '@/modules/crm/actions';
import * as periodos from '@/lib/periodo';
import { GET } from '@/app/api/mobile/becario/resumen/route';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
  mocks.db.periodoAcademico.findFirst.mockResolvedValue({ id: 'p1', activo: true });
  mocks.db.$transaction.mockImplementation(async (operacion) =>
    Array.isArray(operacion) ? Promise.all(operacion) : operacion(mocks.db),
  );
});
afterEach(() => vi.useRealTimers());

function formSolicitud(fecha: string) {
  const form = new FormData();
  form.set('nombreEvento', 'Apoyo institucional');
  form.set('descripcion', 'Apoyo en biblioteca');
  form.set('dependenciaId', 'd1');
  form.set('jornadas', JSON.stringify([{ fecha, horaInicio: '08:00 AM', horaFin: '09:00 AM', cantidadRequerida: 1 }]));
  return form;
}

describe('Audiencia y fechas', () => {
  it.each([
    ['PROMOCION', '2026', 'promocion'],
    ['PROGRAMA', 'Ingeniería', 'programa'],
    ['MUNICIPIO', 'Soledad', 'municipio'],
  ])('congela convocatoria por %s', async (tipo, valor, campo) => {
    mocks.db.becario.findMany.mockResolvedValue([{ id: 'b1' }]);
    const form = new FormData();
    for (const [k, v] of Object.entries({ nombre: 'Reunión', fecha: '2026-12-24', lugar: 'Sala 1', tipoConvocatoria: tipo, filtroValor: valor })) form.set(k, v);
    await crearEventoUnificado(undefined, form);
    expect(mocks.db.becario.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { [campo]: valor, usuario: { activo: true } },
    }));
    expect(mocks.db.evento.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ convocados: { createMany: { data: [{ becarioId: 'b1' }], skipDuplicates: true } } }),
    }));
  });
  it('rechaza fechas inexistentes incluso para ADMIN', async () => {
    expect(await crearSolicitudStaff(undefined, formSolicitud('2026-02-31'))).toContain('fecha');
    expect(mocks.db.solicitudStaff.create).not.toHaveBeenCalled();
  });
  it('aplica el cambio de día de Bogotá solo a DEPENDENCIA', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-25T04:59:59Z'));
    mocks.guard.mockResolvedValue({ id: 'u1', rol: 'DEPENDENCIA' });
    mocks.db.dependencia.findFirst.mockResolvedValue({ id: 'd1' });
    await crearSolicitudStaff(undefined, formSolicitud('2026-12-24'));
    expect(mocks.db.solicitudStaff.create).toHaveBeenCalledTimes(1);
    vi.setSystemTime(new Date('2026-12-25T05:00:00Z'));
    expect(await crearSolicitudStaff(undefined, formSolicitud('2026-12-24'))).toContain('día actual');
    expect(mocks.db.solicitudStaff.create).toHaveBeenCalledTimes(1);
    mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
    await crearSolicitudStaff(undefined, formSolicitud('2026-12-24'));
    expect(mocks.db.solicitudStaff.create).toHaveBeenCalledTimes(2);
  });
});

describe('Disciplina y permisos', () => {
  it('OP-A solo valora Staff institucional', async () => {
    mocks.db.solicitudStaff.findUnique.mockResolvedValue({
      id: 's1', estado: 'APROBADA', dependencia: { usuarioId: 'u1', esInstitucional: false },
    });
    const entrada = { solicitudId: 's1', jornadaId: 'j1', evaluaciones: [{ becarioId: 'b1', calificacion: 5 }] };
    expect((await guardarEvaluacionesJornada(entrada)).ok).toBe(false);
    expect(mocks.db.solicitudStaffBecario.updateMany).not.toHaveBeenCalled();
    mocks.db.solicitudStaff.findUnique.mockResolvedValue({
      id: 's1', estado: 'APROBADA', dependencia: { usuarioId: 'u1', esInstitucional: true },
    });
    mocks.db.solicitudStaffJornada.findFirst.mockResolvedValue({ id: 'j1' });
    expect((await guardarEvaluacionesJornada(entrada)).ok).toBe(true);
  });
  it('rechazar una excusa no anula llamados ni actas', async () => {
    mocks.db.excusa.findUnique.mockResolvedValue({ id: 'ex1', becarioId: 'b1', periodoId: 'p1', eventoId: 'e1' });
    mocks.db.excusa.updateMany.mockResolvedValue({ count: 1 });
    expect((await revisarExcusa('ex1', 'RECHAZADA', 'Sin soporte suficiente')).ok).toBe(true);
    expect(mocks.db.excusa.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'ex1', estado: 'PENDIENTE' },
      data: expect.objectContaining({ estado: 'RECHAZADA' }),
    }));
    expect(mocks.db.llamadoAtencion.updateMany).not.toHaveBeenCalled();
    expect(mocks.db.actaCompromiso.updateMany).not.toHaveBeenCalled();
  });
  it('emite llamado manual y crea acta al tercer llamado vigente', async () => {
    mocks.db.becario.findFirst.mockResolvedValue({ id: 'b1' });
    mocks.db.llamadoAtencion.count.mockResolvedValue(3);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([]);
    const form = new FormData();
    form.set('becarioId', 'b1');
    form.set('motivo', 'Inasistencia justificada para revisión');
    await emitirLlamadoManual(undefined, form);
    expect(mocks.db.llamadoAtencion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ becarioId: 'b1', periodoId: 'p1', estado: 'VIGENTE' }) });
    expect(mocks.db.actaCompromiso.create).toHaveBeenCalledWith({ data: expect.objectContaining({ numeroCiclo: 1, estado: 'PENDIENTE' }) });
  });
  it('levanta un llamado y anula actas que ya no corresponden', async () => {
    mocks.db.llamadoAtencion.findUnique.mockResolvedValue({ id: 'l1', becarioId: 'b1', periodoId: 'p1' });
    mocks.db.llamadoAtencion.updateMany.mockResolvedValue({ count: 1 });
    mocks.db.llamadoAtencion.count.mockResolvedValue(2);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([{ id: 'a1', numeroCiclo: 1, estado: 'PENDIENTE', emitidaEn: null, archivoStorageKey: null, revocadaEn: null, _count: { llamadosVinculados: 0 } }]);
    expect((await levantarLlamado('l1', 'Corrección de registro')).ok).toBe(true);
    expect(mocks.db.llamadoAtencion.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'l1', estado: 'VIGENTE' },
      data: expect.objectContaining({ estado: 'ANULADO', anuladoPorId: 'admin' }),
    }));
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'ANULADA' }) }));
  });
  it('marca acta firmada solo desde PENDIENTE emitida con PDF', async () => {
    mocks.db.actaCompromiso.findUnique.mockResolvedValue({ id: 'a1', becarioId: 'b1', periodoId: 'p1' });
    mocks.db.actaCompromiso.updateMany.mockResolvedValue({ count: 1 });
    expect((await marcarActaFirmada('a1', 'Firmada en sede')).ok).toBe(true);
    expect(mocks.db.actaCompromiso.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'a1',
        estado: 'PENDIENTE',
        emitidaEn: { not: null },
        archivoStorageKey: { not: null },
        revocadaEn: null,
      },
      data: expect.objectContaining({
        estado: 'FIRMADA',
        firmadaPorId: 'admin',
        firmadaEn: expect.any(Date),
        observaciones: 'Firmada en sede',
      }),
    });
  });
});

describe('Dependencias y CRM', () => {
  it('desactiva la dependencia con motivo y permite reactivarla', async () => {
    mocks.db.dependencia.findFirst.mockResolvedValue({ id: 'd1', usuarioId: 'u1' });
    expect((await alternarActiva('d1', true, 'Cierre temporal')).ok).toBe(true);
    expect(mocks.db.dependencia.update).toHaveBeenCalledWith({ where: { id: 'd1' }, data: { activa: false } });
    expect(mocks.db.usuario.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ activo: false, motivoDesactivacion: 'Cierre temporal' }) }));
    expect((await alternarActiva('d1', false)).ok).toBe(true);
    expect(mocks.db.dependencia.update).toHaveBeenCalledWith({ where: { id: 'd1' }, data: { activa: true } });
  });
  it('registra seguimiento al desactivar un becario', async () => {
    mocks.db.becario.findUnique.mockResolvedValue({ id: 'b1', usuarioId: 'u1' });
    expect((await cambiarEstadoBecario('b1', false, 'Retiro voluntario')).ok).toBe(true);
    expect(mocks.db.usuario.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ activo: false }) }));
    expect(mocks.db.seguimiento.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ becarioId: 'b1', nota: expect.stringContaining('Retiro voluntario') }) }));
  });
  it('detecta correo de otra dependencia inactiva y duplicados del archivo', async () => {
    mocks.db.dependencia.findMany.mockResolvedValue([
      { id: 'd1', nombre: 'Biblioteca', responsable: 'Ana', email: 'ana@example.org', activa: false, esInstitucional: false },
    ]);
    const form = new FormData();
    form.set('archivo', new File(['nombre,responsable,email\nLaboratorio,Luis,ANA@EXAMPLE.ORG\nArchivo,Luisa,otro@example.org\nMuseo,Juan,OTRO@example.org\n'], 'deps.csv'));
    const res = await analizarArchivoDependencias(form);
    expect(res.invalidas).toHaveLength(2);
    expect(res.invalidas.some(f => /inactiv/i.test(f.motivo))).toBe(true);
  });
  it('convierte P2002 en error de importación y conserva la transacción atómica', async () => {
    mocks.db.$transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('Unique', {
      code: 'P2002', clientVersion: '6', meta: { target: ['email'] },
    }));
    const res = await confirmarImportacionDependencias({
      nuevas: [{ fila: 2, nombre: 'Biblioteca', responsable: 'Ana', email: ' ANA@EXAMPLE.ORG ', esInstitucional: false }],
      actualizar: [],
    });
    expect(res.ok).toBe(false);
    expect(mocks.db.$transaction).toHaveBeenCalledTimes(1);
  });
  it('informa conflicto de correo al guardar una dependencia', async () => {
    mocks.db.$transaction.mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('Unique', {
      code: 'P2002', clientVersion: '6', meta: { target: ['email'] },
    }));
    const form = new FormData();
    for (const [k, v] of Object.entries({ nombre: 'Biblioteca', responsable: 'Ana', email: 'ANA@EXAMPLE.ORG' })) form.set(k, v);
    expect(await guardarDependencia(null, undefined, form)).toMatch(/correo/i);
  });
});

describe('Periodos y API móvil', () => {
  it('no crea ni activa periodos implícitamente', async () => {
    mocks.db.periodoAcademico.findFirst.mockResolvedValue(null);
    mocks.db.periodoAcademico.findMany.mockResolvedValue([]);
    const opcional = (periodos as unknown as { obtenerPeriodoActivoOpcional: () => Promise<unknown> }).obtenerPeriodoActivoOpcional;
    expect(await opcional()).toBeNull();
    await expect(periodos.obtenerPeriodoActivo()).rejects.toThrow();
    expect(await periodos.obtenerPeriodosVisibles('ADMIN')).toEqual([]);
    expect(mocks.db.periodoAcademico.create).not.toHaveBeenCalled();
    expect(mocks.db.periodoAcademico.update).not.toHaveBeenCalled();
  });
  it('responde con turnosStaff sin consultar asignaciones legacy', async () => {
    mocks.mobile.mockResolvedValue({ ok: true, user: { id: 'u1', rol: 'BECARIO', name: 'Ana', email: null } });
    mocks.db.becario.findUnique.mockResolvedValue({ id: 'b1', documento: '12345' });
    mocks.db.registroHoras.aggregate.mockResolvedValue({ _sum: { horas: null } });
    mocks.resumen.mockResolvedValue({ horasRegistro: 10, cantidadStaff: 1, total: 10, requeridas: 100, porcentaje: 10 });
    mocks.turnos.mockResolvedValue([{ id: 's1' }]);
    const response = await GET(new Request('https://example.org/api/mobile/becario/resumen'));
    const body = await response.json();
    expect(body.turnosStaff).toEqual([{ id: 's1' }]);
    expect(body).not.toHaveProperty('eventosStaff');
    expect(mocks.db.asignacionStaff.findMany).not.toHaveBeenCalled();
  });
});

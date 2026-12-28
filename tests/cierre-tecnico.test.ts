import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HoraEventoSchema } from '@/modules/asistencia/horario';
import { filtroPeriodoPrisma } from '@/lib/periodo';
import { MAX_BYTES_ARCHIVO, MAX_BYTES_BUCKET, MIMES_PERMITIDOS_SOPORTE } from '@/lib/r2';

const mocks = vi.hoisted(() => ({
  db: {
    becario: { findMany: vi.fn(), findUnique: vi.fn() },
    evento: { create: vi.fn(), update: vi.fn(), deleteMany: vi.fn() },
    escaneo: { count: vi.fn() },
    dependencia: { findMany: vi.fn(), findFirst: vi.fn() },
    asignacionDependencia: { findUnique: vi.fn() },
    registroHoras: { create: vi.fn() },
    solicitudStaffJornada: { findUnique: vi.fn() },
    excusa: { findUnique: vi.fn(), update: vi.fn(), aggregate: vi.fn() },
    actaCompromiso: { aggregate: vi.fn() },
    $transaction: vi.fn(),
  },
  guard: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ db: mocks.db }));
vi.mock('@/lib/guards', () => ({ requireModule: mocks.guard }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/periodo', async importOriginal => ({
  ...await importOriginal<typeof import('@/lib/periodo')>(),
  obtenerPeriodoActivo: async () => ({ id: 'p1' }),
}));
import { crearEventoUnificado, eliminarEvento } from '@/modules/asistencia/actions';
import { analizarArchivoDependencias, confirmarImportacionDependencias } from '@/modules/dependencias/importar';
import { registrarHoras } from '@/modules/horas/actions';
import { editarBecario } from '@/modules/crm/actions';
import { cerrarJornadaStaff, revisarExcusa, radicarExcusa } from '@/modules/disciplina/actions';
import { calcularValoracionPendiente } from '@/modules/solicitudes-staff/queries';

beforeEach(() => {
  vi.clearAllMocks();
  mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
});

describe('Bloque A', () => {
  it('valida horas reales y permite horarios vacíos', () => {
    for (const hora of ['', '00:00', '23:59']) expect(HoraEventoSchema.safeParse(hora).success).toBe(true);
    for (const hora of ['9:00', '24:00', '12:60', 'abc']) expect(HoraEventoSchema.safeParse(hora).success).toBe(false);
  });
  it('persiste la lista de convocados al crear una reunión', async () => {
    mocks.db.becario.findMany.mockResolvedValue([{ id: 'b1' }, { id: 'b2' }]);
    const form = new FormData();
    for (const [k, v] of Object.entries({ nombre: 'Reunión', fecha: '2026-12-01', lugar: 'Sala 1', horaInicio: '09:00', horaFin: '10:00' })) form.set(k, v);
    await crearEventoUnificado(undefined, form);
    expect(mocks.db.evento.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ convocados: { createMany: { data: [{ becarioId: 'b1' }, { becarioId: 'b2' }], skipDuplicates: true } } }),
    }));
  });
  it('cancela reuniones con escaneos y elimina las vacías', async () => {
    mocks.db.escaneo.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await eliminarEvento('e1');
    expect(mocks.db.evento.update).toHaveBeenCalledWith({ where: { id: 'e1' }, data: { estado: 'CANCELADA' } });
    expect(mocks.db.evento.deleteMany).not.toHaveBeenCalled();
    await eliminarEvento('e2');
    expect(mocks.db.evento.deleteMany).toHaveBeenCalledWith({ where: { id: 'e2' } });
  });
  it('rechaza horas para becarios y valoraciones ajenas a OP-A', async () => {
    const form = new FormData();
    for (const [k, v] of Object.entries({ documento: '12345', fecha: '2020-01-01', horas: '10', actividad: 'Apoyo social', dependenciaId: 'd1', calificacion: '5' })) form.set(k, v);
    mocks.guard.mockResolvedValue({ id: 'b1', rol: 'BECARIO' });
    await expect(registrarHoras(undefined, form)).rejects.toThrow();
    mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
    mocks.db.dependencia.findFirst.mockResolvedValue({ id: 'd1', esInstitucional: false });
    mocks.db.becario.findUnique.mockResolvedValue({ id: 'b1', usuario: {} });
    expect(await registrarHoras(undefined, form)).toContain('Solo la dependencia dueña');
    expect(mocks.db.registroHoras.create).not.toHaveBeenCalled();
    mocks.db.dependencia.findFirst.mockResolvedValue({ id: 'd1', esInstitucional: true, responsable: 'Ana' });
    expect(await registrarHoras(undefined, form)).toContain('correctamente');
    expect(mocks.db.registroHoras.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ calificacion: 5, estado: 'APROBADO' }),
    }));
  });
  it('rechaza registros superiores a 500 horas', async () => {
    mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
    const form = new FormData();
    for (const [k, v] of Object.entries({ documento: '12345', fecha: '2020-01-01', horas: '501', actividad: 'Apoyo social' })) form.set(k, v);
    expect(await registrarHoras(undefined, form)).toContain('500');
  });
  it('sincroniza el municipio del CRM hacia Student', async () => {
    const tx = {
      usuario: { update: vi.fn() }, becario: { update: vi.fn() },
      student: { findUnique: vi.fn().mockResolvedValue({ id: '12345' }), update: vi.fn() },
    };
    mocks.db.becario.findUnique.mockResolvedValue({ id: 'b1', usuarioId: 'u1', documento: '12345' });
    mocks.db.$transaction.mockImplementation(async fn => fn(tx));
    const form = new FormData();
    for (const [k, v] of Object.entries({ nombre: 'Ana Pérez', email: 'ana@example.org', documento: '12345', programa: 'Ingeniería', municipio: 'Soledad', horasRequeridas: '100' })) form.set(k, v);
    await editarBecario('b1', undefined, form);
    expect(tx.student.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: '12345' }, data: expect.objectContaining({ municipio: 'Soledad' }),
    }));
  });
});

describe('Bloque B', () => {
  it('aísla estrictamente cada periodo sin arrastrar registros legacy nulos al periodo activo', () => {
    expect(filtroPeriodoPrisma({ id: 'p1', activo: true })).toEqual({ periodoId: 'p1' });
    expect(filtroPeriodoPrisma({ id: 'p0', activo: false })).toEqual({ periodoId: 'p0' });
    expect(filtroPeriodoPrisma(null)).toEqual({ periodoId: '__sin_periodo__' });
  });
  it('limita los soportes y sus tipos', () => {
    expect(MAX_BYTES_ARCHIVO).toBe(3 * 1024 * 1024);
    expect(MAX_BYTES_BUCKET).toBe(Math.floor(9.5 * 1024 ** 3));
    expect(MIMES_PERMITIDOS_SOPORTE).toContain('application/pdf');
    expect(MIMES_PERMITIDOS_SOPORTE).not.toContain('text/html');
  });
  it('rechaza soportes de tipo inválido y exceder la cuota antes de subir', async () => {
    mocks.guard.mockResolvedValue({ id: 'u1', rol: 'BECARIO' });
    mocks.db.becario.findUnique.mockResolvedValue({ id: 'b1' });
    const form = new FormData();
    form.set('motivo', 'Motivo de inasistencia');
    form.set('soporte', new File(['x'], 'archivo.html', { type: 'text/html' }));
    expect(await radicarExcusa(undefined, form)).toContain('Formato no permitido');
    form.set('soporte', new File(['x'], 'archivo.pdf', { type: 'application/pdf' }));
    expect(await radicarExcusa(undefined, form)).toContain('no coincide');
    form.set('soporte', new File(['%PDF-1.4\n'], 'archivo.pdf', { type: 'application/pdf' }));
    mocks.db.excusa.aggregate.mockResolvedValue({ _sum: { soporteTamano: MAX_BYTES_BUCKET } });
    mocks.db.actaCompromiso.aggregate.mockResolvedValue({ _sum: { archivoTamano: 0 } });
    expect(await radicarExcusa(undefined, form)).toContain('límite de almacenamiento');
  });
  it('clasifica nuevas, duplicadas e inválidas en la previsualización', async () => {
    mocks.db.dependencia.findMany.mockResolvedValue([{ id: 'd1', nombre: 'Biblioteca', responsable: 'Ana', email: 'ana@example.org', esInstitucional: false }]);
    const form = new FormData();
    form.set('archivo', new File(['nombre,responsable,email\nBiblioteca,Ana,ana@example.org\nLaboratorio,Luis,luis@example.org\nInvalida, ,mal\n'], 'deps.csv'));
    const res = await analizarArchivoDependencias(form);
    expect(res.nuevas).toHaveLength(1);
    expect(res.duplicadas).toHaveLength(1);
    expect(res.invalidas).toHaveLength(1);
  });
  it('confirma altas y actualizaciones seleccionadas en una transacción', async () => {
    const tx = {
      usuario: { create: vi.fn().mockResolvedValue({ id: 'u1' }) },
      dependencia: { create: vi.fn(), update: vi.fn() },
    };
    mocks.db.$transaction.mockImplementation(async fn => fn(tx));
    const res = await confirmarImportacionDependencias({
      nuevas: [{ fila: 2, nombre: 'Biblioteca', responsable: 'Ana', email: 'ana@example.org', esInstitucional: false }],
      actualizar: [{ dependenciaId: 'd2', responsable: 'Luis', email: 'luis@example.org', esInstitucional: true }],
    });
    expect(res.ok).toBe(true);
    expect(tx.dependencia.create).toHaveBeenCalledWith({ data: expect.objectContaining({ usuarioId: 'u1', email: 'ana@example.org' }) });
    expect(tx.dependencia.update).toHaveBeenCalledWith({ where: { id: 'd2' }, data: expect.objectContaining({ esInstitucional: true }) });
  });
  it('emite llamados de Staff solo para ausentes asignados sin excusa aprobada', async () => {
    mocks.db.solicitudStaffJornada.findUnique.mockResolvedValue({
      fecha: new Date('2020-01-01T17:00:00Z'), horaFin: '06:00 PM',
      solicitud: { estado: 'APROBADA', periodoId: 'p1', nombreEvento: 'Apoyo' },
      becarios: [{ becarioId: 'b1' }, { becarioId: 'b2' }],
    });
    const tx = {
      $executeRaw: vi.fn(),
      excusa: { findMany: vi.fn().mockResolvedValue([{ becarioId: 'b2' }]) },
      llamadoAtencion: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn(), count: vi.fn().mockResolvedValue(1) },
      actaCompromiso: { findMany: vi.fn().mockResolvedValue([]), updateMany: vi.fn() },
    };
    mocks.db.$transaction.mockImplementation(async fn => fn(tx));
    const form = new FormData();
    form.set('jornadaId', 'j1');
    form.append('ausentes', 'b1');
    form.append('ausentes', 'b2');
    expect(await cerrarJornadaStaff(undefined, form)).toContain('1 llamado');
    expect(tx.llamadoAtencion.create).toHaveBeenCalledTimes(1);
    expect(tx.llamadoAtencion.create).toHaveBeenCalledWith({ data: expect.objectContaining({ becarioId: 'b1', jornadaStaffId: 'j1' }) });
  });
  it('detecta valoración pendiente respetando horas 12 h AM/PM en Bogotá', () => {
    const fecha = new Date('2026-04-02T17:00:00Z');
    const antes = new Date('2026-04-02T09:55:00-05:00').getTime();
    const despues = new Date('2026-04-02T10:05:00-05:00').getTime();
    expect(
      calcularValoracionPendiente('APROBADA', fecha, '10:00 AM', [{ calificacion: null }], antes),
    ).toBe(false);
    expect(
      calcularValoracionPendiente('APROBADA', fecha, '10:00 AM', [{ calificacion: null }], despues),
    ).toBe(true);
  });
  it('anula llamados y actas al aprobar una excusa retroactiva', async () => {
    mocks.db.excusa.findUnique.mockResolvedValue({ id: 'ex1', becarioId: 'b1', periodoId: 'p1', eventoId: 'e1' });
    const tx = {
      $executeRaw: vi.fn(),
      actaLlamado: { findFirst: vi.fn().mockResolvedValue(null) },
      excusa: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      llamadoAtencion: { updateMany: vi.fn(), count: vi.fn().mockResolvedValue(2) },
      actaCompromiso: {
        findMany: vi.fn().mockResolvedValue([{ id: 'a', numeroCiclo: 1, estado: 'PENDIENTE', emitidaEn: null, archivoStorageKey: null, revocadaEn: null, _count: { llamadosVinculados: 0 } }]),
        update: vi.fn(),
      },
    };
    mocks.db.$transaction.mockImplementation(async fn => fn(tx));
    expect((await revisarExcusa('ex1', 'APROBADA')).ok).toBe(true);
    expect(tx.llamadoAtencion.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'ANULADO' }) }));
    expect(tx.actaCompromiso.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ estado: 'ANULADA' }) }));
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  usuario: { findUnique: vi.fn() },
  proyecto: { findUnique: vi.fn(), update: vi.fn() },
  proyectoMiembro: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
  proyectoEtapa: { findUnique: vi.fn(), findFirst: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn() },
  proyectoArchivo: { aggregate: vi.fn() },
  proyectoTarea: { create: vi.fn() },
  $transaction: vi.fn(),
  auth: vi.fn(),
}));
vi.mock('@/lib/db', () => ({ db: mocks }));
vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

import { requireProjectRole } from '@/modules/proyectos/auth';
import { progresoOficial } from '@/modules/proyectos/queries';
import { actualizarEstadoProyecto, editarEtapa, enviarEtapaARevision, finalizarProyecto, reordenarEtapa, revisarEtapa, subirEvidencia, vincularMiembro } from '@/modules/proyectos/actions';
import { crearProyectoTarea } from '@/modules/proyectos/tareas';
import { esVencida } from '@/lib/proyecto-fechas';
import { verificarMagicBytes } from '@/lib/r2';
import { reservarCuotaR2, CuotaR2ExcedidaError, MAX_BYTES_EXCUSAS, MAX_BYTES_PROYECTOS } from '@/lib/r2-quota';
import { textoExcelSeguro } from '@/lib/excel-seguro';
import { grillaCalendario, addDaysYmd } from '@/components/calendario/fechas';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import { moduloDeRuta, puede } from '@/lib/permissions';

beforeEach(() => {
  vi.resetAllMocks();
  invalidarEstadoUsuarios();
  mocks.auth.mockResolvedValue({ user: { id: 'u', rol: 'ADMIN' } });
  mocks.usuario.findUnique.mockResolvedValue({ rol: 'ADMIN', activo: true, becario: null });
  mocks.proyecto.findUnique.mockResolvedValue({ id: 'p', archivado: false, etapas: [] });
});

describe('acceso a proyectos', () => {
  it('limita módulos y respeta segmentos de ruta', () => {
    expect(puede('ADMIN', 'proyectos')).toBe(true);
    expect(puede('BECARIO', 'proyectos')).toBe(true);
    expect(puede('DEPENDENCIA', 'proyectos')).toBe(false);
    expect(moduloDeRuta('/dashboard/proyectos/abc')).toBe('proyectos');
    expect(moduloDeRuta('/dashboard/proyectos-falso')).toBeNull();
  });
  it('autoriza al administrador y rechaza a dependencia', async () => {
    expect((await requireProjectRole('u', 'p', [])).ok).toBe(true);
    mocks.usuario.findUnique.mockResolvedValue({ rol: 'DEPENDENCIA', activo: true });
    expect(await requireProjectRole('u', 'p', [])).toEqual({ ok: false, motivo: 'forbidden' });
  });
  it('exige usuario y miembro activos, proyecto no archivado y rol permitido', async () => {
    mocks.usuario.findUnique.mockResolvedValue({ rol: 'BECARIO', activo: true, becario: { id: 'b' } });
    mocks.proyectoMiembro.findFirst.mockResolvedValue(null);
    expect((await requireProjectRole('u', 'p', ['LIDER'])).ok).toBe(false);
    expect(mocks.proyectoMiembro.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { proyectoId: 'p', becarioId: 'b', activo: true },
    }));
    mocks.proyectoMiembro.findFirst.mockResolvedValue({ id: 'm', rol: 'EQUIPO_TRABAJO', becarioId: 'b' });
    expect((await requireProjectRole('u', 'p', ['LIDER'])).ok).toBe(false);
    expect((await requireProjectRole('u', 'p', ['EQUIPO_TRABAJO'])).ok).toBe(true);
    mocks.proyecto.findUnique.mockResolvedValue({ id: 'p', archivado: true });
    expect((await requireProjectRole('u', 'p', ['EQUIPO_TRABAJO'])).ok).toBe(false);
    mocks.usuario.findUnique.mockResolvedValue({ rol: 'BECARIO', activo: false });
    expect((await requireProjectRole('u', 'p', ['LIDER'])).ok).toBe(false);
  });
  it('impide cargar evidencias al equipo de trabajo', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'u', rol: 'BECARIO' } });
    mocks.usuario.findUnique.mockResolvedValue({ rol: 'BECARIO', activo: true, becario: { id: 'b' } });
    mocks.proyectoMiembro.findFirst.mockResolvedValue({ id: 'm', rol: 'EQUIPO_TRABAJO', becarioId: 'b' });
    const form = new FormData();
    form.set('proyectoId', 'p');
    form.set('urlExterna', 'https://example.com');
    expect(await subirEvidencia(undefined, form)).toMatch(/permiso/i);
  });
});

describe('etapas y cierre', () => {
  it('calcula progreso solo con aprobadas y maneja cero etapas', () => {
    expect(progresoOficial(0, 0)).toBe(0);
    expect(progresoOficial(2, 3)).toBe(67);
  });
  it('requiere observación para rechazar y revisión previa para aprobar', async () => {
    mocks.proyectoEtapa.findUnique.mockResolvedValue({ proyectoId: 'p', estado: 'EN_REVISION' });
    expect((await revisarEtapa('e', 'RECHAZADO', '  ')).ok).toBe(false);
    mocks.proyectoEtapa.findUnique.mockResolvedValue({ proyectoId: 'p', estado: 'PENDIENTE' });
    expect((await revisarEtapa('e', 'APROBADO')).ok).toBe(false);
    expect(mocks.proyectoEtapa.update).not.toHaveBeenCalled();
  });
  it('exige justificación al finalizar con etapas pendientes', async () => {
    mocks.proyecto.findUnique.mockResolvedValue({ id: 'p', etapas: [{ estado: 'PENDIENTE' }] });
    expect((await finalizarProyecto('p')).ok).toBe(false);
    expect((await finalizarProyecto('p', 'Cierre autorizado')).ok).toBe(true);
  });
  it('valida el cierre desde el cambio de estado', async () => {
    mocks.proyecto.findUnique.mockResolvedValue({ id: 'p', etapas: [{ estado: 'PENDIENTE' }] });
    const form = new FormData();
    form.set('estado', 'FINALIZADO');
    expect(await actualizarEstadoProyecto('p', undefined, form)).toMatch(/justificación/i);
    expect(mocks.proyecto.update).not.toHaveBeenCalled();
  });
  it('restringe la edición de etapas a Directiva', async () => {
    mocks.auth.mockResolvedValue({ user: { id: 'u', rol: 'BECARIO' } });
    await expect(editarEtapa('e', undefined, new FormData())).rejects.toThrow(/Directiva/);
  });
  it('permite a Directiva reordenar etapas intercambiando orden con la adyacente', async () => {
    mocks.proyectoEtapa.findUnique.mockResolvedValue({ id: 'e2', proyectoId: 'p', orden: 2 });
    mocks.proyectoEtapa.findMany.mockResolvedValue([
      { id: 'e1', orden: 1 },
      { id: 'e2', orden: 2 },
    ]);
    const tx = {
      proyectoEtapa: {
        findUnique: mocks.proyectoEtapa.findUnique,
        findMany: mocks.proyectoEtapa.findMany,
        update: vi.fn(),
      },
    };
    mocks.$transaction.mockImplementation(async (fn) => fn(tx));
    expect((await reordenarEtapa('e2', 'ARRIBA')).ok).toBe(true);
    expect(tx.proyectoEtapa.update).toHaveBeenCalledWith({ where: { id: 'e2' }, data: { orden: 1 } });
    expect(tx.proyectoEtapa.update).toHaveBeenCalledWith({ where: { id: 'e1' }, data: { orden: 2 } });
    expect((await reordenarEtapa('e2', 'ABAJO')).ok).toBe(false);
  });
  it('permite enviar una etapa cargada a revisión', async () => {
    mocks.proyectoEtapa.findUnique.mockResolvedValue({ proyectoId: 'p', estado: 'CARGADO' });
    mocks.proyectoEtapa.updateMany.mockResolvedValue({ count: 1 });
    expect((await enviarEtapaARevision('e')).ok).toBe(true);
    expect(mocks.proyectoEtapa.updateMany).toHaveBeenCalledWith({
      where: { id: 'e', estado: 'CARGADO' },
      data: { estado: 'EN_REVISION' },
    });
  });
  it.each(['PENDIENTE', 'RECHAZADO'])('no envía una etapa %s sin cargar evidencia', async (estado) => {
    mocks.proyectoEtapa.findUnique.mockResolvedValue({ proyectoId: 'p', estado });
    expect((await enviarEtapaARevision('e')).ok).toBe(false);
    expect(mocks.proyectoEtapa.update).not.toHaveBeenCalled();
  });
});

describe('archivos, cuota y exportación', () => {
  it('impide cargar evidencias en etapas aprobadas', async () => {
    mocks.proyectoEtapa.findFirst.mockResolvedValue({ id: 'e', estado: 'APROBADO' });
    const form = new FormData();
    form.set('proyectoId', 'p');
    form.set('etapaId', 'e');
    form.set('urlExterna', 'https://example.com');
    expect(await subirEvidencia(undefined, form)).toMatch(/aprobada/i);
  });
  it('valida cabeceras de archivos y rechaza contenido incompatible', () => {
    expect(verificarMagicBytes(Buffer.from('%PDF-1.7'), 'application/pdf')).toBe(true);
    expect(verificarMagicBytes(Buffer.from('not a pdf'), 'application/pdf')).toBe(false);
    expect(verificarMagicBytes(Buffer.from('<svg/>'), 'image/png')).toBe(false);
    expect(verificarMagicBytes(Buffer.from([0xff, 0xd8, 0xff]), 'image/jpeg')).toBe(true);
    const docx = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    expect(verificarMagicBytes(Buffer.from([0x50, 0x4b, 0x03, 0x04]), docx)).toBe(true);
    expect(verificarMagicBytes(Buffer.from([0x50, 0x4b, 0x05, 0x06]), docx)).toBe(true);
    expect(verificarMagicBytes(Buffer.from([0x50, 0x4b, 0x05, 0x04]), docx)).toBe(false);
  });
  it.each(['http://example.com', 'file:///tmp/a', 'https://localhost', 'https://[::1]/doc', 'https://[fc00::1]/a'])('rechaza enlace externo %s', async (url) => {
    const form = new FormData();
    form.set('proyectoId', 'p');
    form.set('urlExterna', url);
    expect(await subirEvidencia(undefined, form)).toMatch(/https|privad|host/i);
  });
  it('conserva historial al re-vincular miembro inactivo creando una fila nueva', async () => {
    mocks.proyectoMiembro.findFirst.mockResolvedValue(null);
    const form = new FormData();
    form.set('becarioId', 'b1');
    form.set('rol', 'LIDER');
    expect(await vincularMiembro('p', undefined, form)).toMatch(/vinculado/i);
    expect(mocks.proyectoMiembro.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { proyectoId: 'p', becarioId: 'b1', activo: true },
    }));
    expect(mocks.proyectoMiembro.create).toHaveBeenCalled();
    expect(mocks.proyectoMiembro.update).not.toHaveBeenCalled();
  });
  it('valida que asignadoAId y etapaId pertenezcan al proyecto al crear tarea', async () => {
    mocks.proyectoMiembro.findFirst.mockResolvedValue(null);
    const form = new FormData();
    form.set('asignadoAId', 'b-externo');
    form.set('titulo', 'Preparar informe');
    form.set('fechaLimite', '2026-12-30');
    expect(await crearProyectoTarea('p', undefined, form)).toMatch(/integrantes activos/i);
    expect(mocks.proyectoTarea.create).not.toHaveBeenCalled();

    mocks.proyectoMiembro.findFirst.mockResolvedValue({ id: 'm1' });
    mocks.proyectoEtapa.findFirst.mockResolvedValue(null);
    form.set('etapaId', 'etapa-ajena');
    expect(await crearProyectoTarea('p', undefined, form)).toMatch(/no pertenece/i);
    expect(mocks.proyectoTarea.create).not.toHaveBeenCalled();
  });
  it('pre-verifica cuota R2 antes de subir archivo de proyecto', async () => {
    mocks.proyectoArchivo.aggregate.mockResolvedValue({ _sum: { tamano: MAX_BYTES_PROYECTOS } });
    const form = new FormData();
    form.set('proyectoId', 'p');
    form.set('archivo', new File([Buffer.from('%PDF-1.7')], 'doc.pdf', { type: 'application/pdf' }));
    expect(await subirEvidencia(undefined, form)).toMatch(/7\.5 GB/i);
  });
  it('aplica particiones independientes bajo bloqueo transaccional y comparte 2 GB entre excusas y actas', async () => {
    const excusaAgg = vi.fn().mockResolvedValue({ _sum: { soporteTamano: MAX_BYTES_EXCUSAS } });
    const actaAgg = vi.fn().mockResolvedValue({ _sum: { archivoTamano: 0 } });
    const tx = {
      $queryRaw: vi.fn(),
      excusa: { aggregate: excusaAgg },
      actaCompromiso: { aggregate: actaAgg },
      proyectoArchivo: { aggregate: vi.fn().mockResolvedValue({ _sum: { tamano: MAX_BYTES_PROYECTOS - 10 } }) },
    };
    type Tx = Parameters<typeof reservarCuotaR2>[0];
    await expect(reservarCuotaR2(tx as unknown as Tx, 'EXCUSA', 1)).rejects.toBeInstanceOf(CuotaR2ExcedidaError);
    await expect(reservarCuotaR2(tx as unknown as Tx, 'PROYECTO', 10)).resolves.toBeUndefined();
    await expect(reservarCuotaR2(tx as unknown as Tx, 'PROYECTO', 11)).rejects.toBeInstanceOf(CuotaR2ExcedidaError);

    // Compartido EXCUSA + ACTA dentro de 2 GB
    excusaAgg.mockResolvedValue({ _sum: { soporteTamano: MAX_BYTES_EXCUSAS - 100 } });
    actaAgg.mockResolvedValue({ _sum: { archivoTamano: 60 } });
    await expect(reservarCuotaR2(tx as unknown as Tx, 'ACTA', 40)).resolves.toBeUndefined();
    await expect(reservarCuotaR2(tx as unknown as Tx, 'ACTA', 41)).rejects.toThrow(/límite de almacenamiento/i);
    expect(tx.$queryRaw).toHaveBeenCalledTimes(5);
  });
  it.each(['=1+1', '+1', '-1', '@SUM(A1)', '\ttexto', '\rtexto', '  =1'])('neutraliza fórmula %j', (valor) => {
    expect(textoExcelSeguro(valor)).toBe(`'${valor}`);
  });
  it('conserva texto ordinario', () => expect(textoExcelSeguro('Proyecto A')).toBe('Proyecto A'));
});

describe('calendario y tareas', () => {
  it('calcula vencimiento dinámico sin marcar completadas', () => {
    const limite = new Date('2026-12-23T12:00:00-05:00');
    const hoy = new Date('2026-12-24T12:00:00-05:00');
    expect(esVencida(limite, 'PENDIENTE', hoy)).toBe(true);
    expect(esVencida(limite, 'COMPLETADA', hoy)).toBe(false);
    expect(esVencida(hoy, 'PENDIENTE', new Date('2026-12-24T23:00:00-05:00'))).toBe(false);
  });
  it('genera semanas y cruza años sin depender de la zona del servidor', () => {
    expect(addDaysYmd('2026-12-31', 1)).toBe('2027-01-01');
    expect(grillaCalendario('2026-12-24', 'SEMANA')).toHaveLength(7);
    const mes = grillaCalendario('2026-12-24', 'MES');
    expect(mes.filter((d) => d.enMesActual)).toHaveLength(31);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  const db = {
    $executeRaw: vi.fn(),
    actaCompromiso: { findUnique: vi.fn(), findMany: vi.fn(), update: vi.fn(), updateMany: vi.fn(), create: vi.fn() },
    actaLlamado: { findFirst: vi.fn() },
    llamadoAtencion: { findMany: vi.fn(), findUnique: vi.fn(), count: vi.fn(), updateMany: vi.fn() },
    plantillaActa: { findFirst: vi.fn(), create: vi.fn(), update: vi.fn() },
    excusa: { findUnique: vi.fn(), updateMany: vi.fn() },
  };
  return { db, guard: vi.fn(), transaccion: vi.fn(), cabe: vi.fn() };
});

vi.mock('@/lib/db', () => ({ db: { ...mocks.db, $transaction: mocks.transaccion } }));
vi.mock('@/lib/guards', () => ({ requireModule: mocks.guard }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/modules/disciplina/acta-pdf', () => ({ verificarCabeEnUnaPagina: mocks.cabe }));

import {
  emitirActaCompromiso, levantarLlamado, marcarActaFirmada,
  revocarActaCompromiso, revisarExcusa,
} from '@/modules/disciplina/actions';
import { resolverPlantilla, validarPlantillaTexto } from '@/modules/disciplina/plantillas';

beforeEach(() => {
  vi.resetAllMocks();
  mocks.guard.mockResolvedValue({ id: 'admin', rol: 'ADMIN' });
  mocks.transaccion.mockImplementation(async fn => fn(mocks.db));
});

describe('Plantillas y actas', () => {
  it('acepta únicamente marcadores conocidos y balanceados', () => {
    expect(validarPlantillaTexto('Hola {nombre}')).toBeNull();
    for (const texto of ['{otro}', '{nombre', '{{nombre}}', '<p>hola</p>', 'hola\u0000']) {
      expect(validarPlantillaTexto(texto)).toBeTruthy();
    }
    expect(resolverPlantilla('Hola {nombre}', {
      nombre: 'Ana', documento: '1', promocion: '2026', fecha_acta: 'hoy',
      fechas_llamados: '', motivos_llamados: '',
    })).toBe('Hola Ana');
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
    mocks.db.actaCompromiso.findUnique
      .mockResolvedValueOnce({ becarioId: 'b', periodoId: 'p' })
      .mockResolvedValueOnce({ estado: 'PENDIENTE', becarioId: 'b', periodoId: 'p',
        becario: { documento: '123', promocion: '2026', usuario: { nombre: 'Ana' } } });
    mocks.db.plantillaActa.findFirst.mockResolvedValue({ cuerpoTexto: 'Hola {nombre}' });
    mocks.db.llamadoAtencion.findMany.mockResolvedValue(['1', '2', '3'].map(id => ({
      id, creadoEn: new Date('2026-04-01T12:00:00Z'), motivo: 'Inasistencia',
      evento: null, jornadaStaff: null, actasVinculadas: [],
    })));
    mocks.db.llamadoAtencion.count.mockResolvedValue(0);
    mocks.db.actaCompromiso.findMany.mockResolvedValue([]);
    const resultado = await emitirActaCompromiso({
      actaId: 'a', plantillaId: 't', llamadoIds: ['1', '2', '3'], fechaGeneracion: '2026-04-02',
    });
    expect(resultado.ok).toBe(true);
    expect(mocks.cabe).toHaveBeenCalledWith('Hola Ana', 'Ana');
    expect(mocks.db.actaCompromiso.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        textoResueltoSnapshot: 'Hola Ana',
        llamadosVinculados: { create: [{ llamadoId: '1' }, { llamadoId: '2' }, { llamadoId: '3' }] },
      }),
    }));
  });

  it('rechaza fechas inválidas y llamados repetidos', async () => {
    const datos = { actaId: 'a', plantillaId: 't', llamadoIds: ['1', '2', '3'], fechaGeneracion: '2026-02-31' };
    expect((await emitirActaCompromiso(datos)).ok).toBe(false);
    expect((await emitirActaCompromiso({ ...datos, llamadoIds: ['1', '1', '2'] })).ok).toBe(false);
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });

  it('exige emisión para firmar y motivo para revocar', async () => {
    mocks.db.actaCompromiso.updateMany.mockResolvedValue({ count: 0 });
    expect((await marcarActaFirmada('a')).ok).toBe(false);
    expect(mocks.db.actaCompromiso.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ fechaGeneracion: { not: null }, revocadaEn: null }),
    }));
    expect((await revocarActaCompromiso('a', ' ')).ok).toBe(false);
  });

  it('revoca sin borrar el snapshot ni reactivar el borrador', async () => {
    mocks.db.actaCompromiso.findUnique.mockResolvedValue({ becarioId: 'b', periodoId: 'p' });
    mocks.db.actaCompromiso.updateMany.mockResolvedValue({ count: 1 });
    expect((await revocarActaCompromiso('a', 'Corrección necesaria')).ok).toBe(true);
    expect(mocks.db.actaCompromiso.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ estado: 'ANULADA', motivoRevocacion: 'Corrección necesaria' }),
    }));
    expect(mocks.db.actaCompromiso.create).not.toHaveBeenCalled();
  });

  it('rechaza acciones administrativas de un becario', async () => {
    mocks.guard.mockResolvedValue({ id: 'b', rol: 'BECARIO' });
    await expect(revocarActaCompromiso('a', 'Motivo válido')).rejects.toThrow();
    expect(mocks.transaccion).not.toHaveBeenCalled();
  });
});

import { describe, expect, it, vi } from 'vitest';
import {
  agregarSeguimiento,
  cambiarEstadoBecario,
  eliminarBecario,
} from '@/modules/crm/actions';

const {
  requireModule,
  becarioFindUnique,
  becarioDelete,
  usuarioUpdate,
  usuarioDelete,
  seguimientoCreate,
  seguimientoFindFirst,
  executeRaw,
  transaction,
} = vi.hoisted(() => {
  const becarioDelete = vi.fn();
  const usuarioUpdate = vi.fn();
  const usuarioDelete = vi.fn();
  const seguimientoCreate = vi.fn();
  const seguimientoFindFirst = vi.fn();
  const executeRaw = vi.fn();
  return {
    requireModule: vi.fn(),
    becarioFindUnique: vi.fn(),
    becarioDelete,
    usuarioUpdate,
    usuarioDelete,
    seguimientoCreate,
    seguimientoFindFirst,
    executeRaw,
    transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        $executeRaw: executeRaw,
        becario: { delete: becarioDelete },
        usuario: { update: usuarioUpdate, delete: usuarioDelete },
        seguimiento: { create: seguimientoCreate, findFirst: seguimientoFindFirst },
      }),
    ),
  };
});

vi.mock('@/lib/guards', () => ({ requireModule }));
vi.mock('@/lib/estado-usuario', () => ({ invalidarEstadoUsuarios: vi.fn() }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/db', () => ({
  db: {
    becario: { findUnique: becarioFindUnique },
    $transaction: transaction,
  },
}));

describe('CRUD integral de becarios (Admin)', () => {
  it('exige motivo de al menos 3 caracteres al desactivar un becario', async () => {
    const res = await cambiarEstadoBecario('bec_1', false, '  ');
    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain('motivo');
    expect(usuarioUpdate).not.toHaveBeenCalled();
  });

  it('desactiva un becario guardando motivoDesactivacion y registrando seguimiento', async () => {
    becarioFindUnique.mockResolvedValueOnce({ id: 'bec_1', usuarioId: 'usr_1' });
    const res = await cambiarEstadoBecario('bec_1', false, 'Retiro voluntario');
    expect(res.ok).toBe(true);
    expect(usuarioUpdate).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'usr_1' },
        data: expect.objectContaining({
          activo: false,
          motivoDesactivacion: 'Retiro voluntario',
        }),
      }),
    );
    expect(seguimientoCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          becarioId: 'bec_1',
          nota: expect.stringContaining('Retiro voluntario'),
        }),
      }),
    );
  });

  it('limpia motivoDesactivacion al reactivar un becario', async () => {
    becarioFindUnique.mockResolvedValueOnce({ id: 'bec_1', usuarioId: 'usr_1' });
    const res = await cambiarEstadoBecario('bec_1', true);
    expect(res.ok).toBe(true);
    expect(usuarioUpdate).toHaveBeenCalledWith({
      where: { id: 'usr_1' },
      data: { activo: true, motivoDesactivacion: null, desactivadoEn: null },
    });
  });

  it('elimina becario y usuario en una sola transacción', async () => {
    becarioFindUnique.mockResolvedValueOnce({ id: 'bec_2', usuarioId: 'usr_2', excusas: [] });
    const res = await eliminarBecario('bec_2');
    expect(res.ok).toBe(true);
    expect(becarioDelete).toHaveBeenCalledWith({ where: { id: 'bec_2' } });
    expect(usuarioDelete).toHaveBeenCalledWith({ where: { id: 'usr_2' } });
  });

  it('rechaza seguimiento duplicado en ventana de 10 s usando lock transaccional', async () => {
    seguimientoCreate.mockClear();
    executeRaw.mockResolvedValueOnce(1);
    seguimientoFindFirst.mockResolvedValueOnce({ id: 'seg_prev' });
    const form = new FormData();
    form.set('tipo', 'observación');
    form.set('nota', 'Nota repetida');

    const res = await agregarSeguimiento('bec_1', undefined, form);

    expect(res.ok).toBe(false);
    expect(res.mensaje).toContain('segundos');
    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(seguimientoCreate).not.toHaveBeenCalled();
  });

  it('guarda seguimiento cuando no existe duplicado reciente', async () => {
    seguimientoCreate.mockClear();
    executeRaw.mockResolvedValueOnce(1);
    seguimientoFindFirst.mockResolvedValueOnce(null);
    const form = new FormData();
    form.set('tipo', 'observación');
    form.set('nota', 'Primera nota válida');

    const res = await agregarSeguimiento('bec_1', undefined, form);

    expect(res.ok).toBe(true);
    expect(seguimientoCreate).toHaveBeenCalledWith({
      data: {
        becarioId: 'bec_1',
        tipo: 'observación',
        nota: 'Primera nota válida',
      },
    });
  });

  it('rechaza seguimiento con nota vacía o demasiado corta', async () => {
    seguimientoCreate.mockClear();
    const form = new FormData();
    form.set('tipo', 'observación');
    form.set('nota', '   ');

    const res = await agregarSeguimiento('bec_1', undefined, form);

    expect(res.ok).toBe(false);
    expect(seguimientoCreate).not.toHaveBeenCalled();
  });
});

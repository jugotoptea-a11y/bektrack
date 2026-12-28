import { describe, expect, it, vi } from 'vitest';
import {
  agregarSeguimiento,
  cambiarEstadoBecario,
  eliminarBecario,
  guardarPromedioAcademico,
  eliminarPromedioAcademico,
  obtenerHitosBecario,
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
  eliminarObjetoR2,
  sesionRevokeMany,
  transaction,
} = vi.hoisted(() => {
  const becarioFindUnique = vi.fn();
  const becarioDelete = vi.fn();
  const usuarioUpdate = vi.fn();
  const usuarioDelete = vi.fn();
  const seguimientoCreate = vi.fn();
  const seguimientoFindFirst = vi.fn();
  const executeRaw = vi.fn();
  const sesionRevokeMany = vi.fn().mockResolvedValue({ count: 0 });
  const eliminarObjetoR2 = vi.fn().mockResolvedValue(undefined);
  return {
    requireModule: vi.fn(),
    becarioFindUnique,
    becarioDelete,
    usuarioUpdate,
    usuarioDelete,
    seguimientoCreate,
    seguimientoFindFirst,
    executeRaw,
    eliminarObjetoR2,
    sesionRevokeMany,
    transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        $executeRaw: executeRaw,
        becario: { findUnique: becarioFindUnique, delete: becarioDelete },
        usuario: { update: usuarioUpdate, delete: usuarioDelete },
        sesionMovil: { updateMany: sesionRevokeMany },
        seguimiento: { create: seguimientoCreate, findFirst: seguimientoFindFirst },
      }),
    ),
  };
});

vi.mock('@/lib/guards', () => ({ requireModule }));
vi.mock('@/lib/estado-usuario', () => ({ invalidarEstadoUsuarios: vi.fn() }));
vi.mock('@/lib/r2', () => ({ eliminarObjetoR2 }));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));
vi.mock('@/lib/db', () => ({
  db: {
    becario: { findUnique: becarioFindUnique },
    $transaction: transaction,
  },
}));

describe('CRUD integral de becarios (Admin)', () => {
  it('bloquea las dos mutaciones de promedios históricos', async () => {
    expect((await guardarPromedioAcademico('b', new FormData())).ok).toBe(false);
    expect((await eliminarPromedioAcademico('b', 'p')).ok).toBe(false);
    expect(requireModule).toHaveBeenCalledWith('crm');
  });

  it('ordena los hitos fechados sin consultar registros de horas e incluye Acta firmada', async () => {
    const fecha = new Date('2026-04-01T12:00:00Z');
    const firmada = new Date('2026-04-02T12:00:00Z');
    const revocada = new Date('2026-04-03T12:00:00Z');
    becarioFindUnique.mockResolvedValueOnce({
      id: 'b', creadoEn: fecha, llamados: [], proyectosMiembro: [],
      actas: [{ id: 'a', numeroCiclo: 1, creadoEn: fecha, emitidaEn: fecha, firmadaEn: firmada, revocadaEn: revocada, anuladaEn: revocada, motivoRevocacion: 'Corrección' }],
      dependenciasAsignadas: [{ id: 'd', fechaInicio: fecha, fechaFin: null, motivoCambio: null, dependencia: { nombre: 'Biblioteca' } }],
    });
    const hitos = await obtenerHitosBecario('b');
    expect(hitos[0]).toEqual(expect.objectContaining({ titulo: 'Acta revocada', fecha: '2026-04-03' }));
    expect(hitos).toContainEqual(expect.objectContaining({ id: 'acta-firmada:a', titulo: 'Acta firmada', fecha: '2026-04-02' }));
    const consulta = becarioFindUnique.mock.calls.at(-1)?.[0];
    expect(consulta.select).not.toHaveProperty('registros');
    expect(hitos.some(h => h.tipo === 'DEPENDENCIA')).toBe(true);
  });

  it('elimina al becario y borra en R2 soportes de excusas y PDFs de actas tras el COMMIT', async () => {
    eliminarObjetoR2.mockClear();
    becarioFindUnique.mockResolvedValueOnce({
      id: 'b',
      usuarioId: 'u',
      excusas: [{ soporteStorageKey: 'excusas/2026-1/b/s1.pdf' }],
      actas: [{ archivoStorageKey: 'actas/2026-1/b/a1.pdf' }, { archivoStorageKey: null }],
    });
    expect((await eliminarBecario('b')).ok).toBe(true);
    expect(becarioDelete).toHaveBeenCalledWith({ where: { id: 'b' } });
    expect(usuarioDelete).toHaveBeenCalledWith({ where: { id: 'u' } });
    expect(eliminarObjetoR2).toHaveBeenCalledWith('excusas/2026-1/b/s1.pdf');
    expect(eliminarObjetoR2).toHaveBeenCalledWith('actas/2026-1/b/a1.pdf');
    expect(eliminarObjetoR2).toHaveBeenCalledTimes(2);
  });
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

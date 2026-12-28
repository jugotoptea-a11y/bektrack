import { describe, it, expect, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import {
    cambiarClave,
    guardarDependencia,
    trasladarBecarioDependencia,
} from '@/modules/dependencias/actions';
import { calcularValoracionPendiente } from '@/modules/solicitudes-staff/queries';
import { hoyBogotaYmd } from '@/lib/fechas';

const {
    requireModule,
    updateMany,
    userFindMany,
    sesionRevokeMany,
    userCreate,
    depCreate,
    asigFindFirst,
    asigUpdateMany,
    asigCreate,
    executeRaw,
    transaction,
} = vi.hoisted(() => {
    const userCreate = vi.fn();
    const userFindMany = vi.fn().mockResolvedValue([{ id: 'u_dep_1' }]);
    const sesionRevokeMany = vi.fn().mockResolvedValue({ count: 1 });
    const updateMany = vi.fn();
    const depCreate = vi.fn();
    const asigFindFirst = vi.fn();
    const asigUpdateMany = vi.fn();
    const asigCreate = vi.fn();
    const executeRaw = vi.fn();
    return {
        requireModule: vi.fn(),
        updateMany,
        userFindMany,
        sesionRevokeMany,
        userCreate,
        depCreate,
        asigFindFirst,
        asigUpdateMany,
        asigCreate,
        executeRaw,
        transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
            fn({
                $executeRaw: executeRaw,
                usuario: { create: userCreate, findMany: userFindMany, updateMany },
                sesionMovil: { updateMany: sesionRevokeMany },
                dependencia: { create: depCreate },
                asignacionDependencia: {
                    findFirst: asigFindFirst,
                    updateMany: asigUpdateMany,
                    create: asigCreate,
                },
            }),
        ),
    };
});
vi.mock('@/lib/guards', () => ({ requireModule }));
vi.mock('@/lib/estado-usuario', () => ({ invalidarEstadoUsuarios: vi.fn() }));
vi.mock('@/lib/periodo', () => ({ obtenerPeriodoActivoOpcional: vi.fn(async () => ({ id: 'per_1' })) }));
vi.mock('@/lib/db', () => ({
    db: { usuario: { updateMany }, $transaction: transaction },
}));
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }));

describe('Contraseñas de dependencias', () => {
    it.each([null, 'perfil-elegido'])('limita el cambio al conjunto solicitado (%s)', async id => {
        updateMany.mockResolvedValue({ count: 1 });
        const form = new FormData();
        form.set('password', 'clave de prueba');
        await cambiarClave(id, undefined, form);
        expect(requireModule).toHaveBeenCalledWith('dependencias');
        const [{ where, data }] = updateMany.mock.lastCall!;
        expect(where).toEqual({ rol: 'DEPENDENCIA', dependencia: { is: id ? { id } : {} } });
        expect(await bcrypt.compare('clave de prueba', data.passwordHash)).toBe(true);
    });
    it('impide cambiar claves sin permiso', async () => {
        updateMany.mockClear();
        requireModule.mockRejectedValueOnce(new Error('Acceso denegado'));
        await expect(cambiarClave(null, undefined, new FormData())).rejects.toThrow('Acceso denegado');
        expect(updateMany).not.toHaveBeenCalled();
    });
    it('crea nuevas dependencias con contraseña inicial dependencia2026', async () => {
        userCreate.mockResolvedValueOnce({ id: 'usr_dep_1' });
        depCreate.mockResolvedValueOnce({ id: 'dep_1' });
        const form = new FormData();
        form.set('nombre', 'Bienestar Universitario');
        form.set('responsable', 'Encargado CUC');
        form.set('email', 'encargado@cuc.edu.co');

        const mensaje = await guardarDependencia(null, undefined, form);

        expect(mensaje).toContain('dependencia2026');
        const [{ data: userData }] = userCreate.mock.lastCall!;
        expect(userData.rol).toBe('DEPENDENCIA');
        expect(await bcrypt.compare('dependencia2026', userData.passwordHash)).toBe(true);
        const [{ data: depData }] = depCreate.mock.lastCall!;
        expect(depData.email).toBe('encargado@cuc.edu.co');
        expect(depData.usuarioId).toBe('usr_dep_1');
    });
});

describe('trasladarBecarioDependencia (Servicio Social temporal)', () => {
    it('rechaza fechas futuras en America/Bogota', async () => {
        transaction.mockClear();
        const res = await trasladarBecarioDependencia({
            becarioId: 'bec_1',
            dependenciaId: 'dep_b',
            fechaEfectiva: '2099-12-31',
        });
        expect(res.ok).toBe(false);
        expect(res.mensaje).toContain('futura');
        expect(transaction).not.toHaveBeenCalled();
    });

    it('rechaza traslado a la misma dependencia activa', async () => {
        asigFindFirst.mockResolvedValueOnce({
            id: 'asig_1',
            dependenciaId: 'dep_a',
            fechaInicio: new Date('2026-08-01T12:00:00-05:00'),
        });
        const res = await trasladarBecarioDependencia({
            becarioId: 'bec_1',
            dependenciaId: 'dep_a',
            fechaEfectiva: hoyBogotaYmd(),
        });
        expect(res.ok).toBe(false);
        expect(res.mensaje).toContain('ya está asignado');
    });

    it('cierra el hito activo y crea uno nuevo sin tocar otras tablas', async () => {
        executeRaw.mockClear();
        executeRaw.mockResolvedValueOnce(1);
        asigFindFirst
            .mockResolvedValueOnce({
                id: 'asig_1',
                dependenciaId: 'dep_a',
                fechaInicio: new Date('2026-08-01T12:00:00-05:00'),
                motivoCambio: null,
            })
            .mockResolvedValueOnce(null);
        asigUpdateMany.mockResolvedValueOnce({ count: 1 });
        asigCreate.mockResolvedValueOnce({ id: 'asig_2' });

        const res = await trasladarBecarioDependencia({
            becarioId: 'bec_1',
            dependenciaId: 'dep_b',
            fechaEfectiva: hoyBogotaYmd(),
            motivoCambio: 'Cambio semestral',
        });

        expect(res.ok).toBe(true);
        expect(executeRaw).toHaveBeenCalledTimes(1);
        expect(asigUpdateMany).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 'asig_1', fechaFin: null },
            }),
        );
        expect(asigCreate).toHaveBeenCalledWith(
            expect.objectContaining({
                data: expect.objectContaining({
                    dependenciaId: 'dep_b',
                    becarioId: 'bec_1',
                    fechaFin: null,
                }),
            }),
        );
    });
});

describe('calcularValoracionPendiente (Solicitudes Staff)', () => {
    it('marca pendiente solo si está APROBADA, finalizó y tiene becarios sin calificar', () => {
        const pasada = new Date('2026-10-01T12:00:00-05:00');
        const futura = new Date('2099-10-01T12:00:00-05:00');
        const ahoraMs = new Date('2026-12-26T18:00:00-05:00').getTime();

        expect(
            calcularValoracionPendiente('APROBADA', pasada, '16:00', [{ calificacion: null }], ahoraMs),
        ).toBe(true);
        expect(
            calcularValoracionPendiente('APROBADA', pasada, '16:00', [{ calificacion: 5 }], ahoraMs),
        ).toBe(false);
        expect(
            calcularValoracionPendiente('APROBADA', futura, '16:00', [{ calificacion: null }], ahoraMs),
        ).toBe(false);
        expect(
            calcularValoracionPendiente('PENDIENTE', pasada, '16:00', [{ calificacion: null }], ahoraMs),
        ).toBe(false);
    });
});

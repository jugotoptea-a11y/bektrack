import { describe, it, expect, vi } from 'vitest';
import bcrypt from 'bcryptjs';
import { cambiarClave, guardarDependencia } from '@/modules/dependencias/actions';

const { requireModule, updateMany, userCreate, depCreate, transaction } = vi.hoisted(() => {
    const userCreate = vi.fn();
    const depCreate = vi.fn();
    return {
        requireModule: vi.fn(),
        updateMany: vi.fn(),
        userCreate,
        depCreate,
        transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) =>
            fn({
                usuario: { create: userCreate },
                dependencia: { create: depCreate },
            }),
        ),
    };
});
vi.mock('@/lib/guards', () => ({ requireModule }));
vi.mock('@/lib/estado-usuario', () => ({ invalidarEstadoUsuarios: vi.fn() }));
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

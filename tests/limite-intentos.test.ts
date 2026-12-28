import { describe, expect, it } from 'vitest';
import {
  BLOQUEO_MS,
  MAX_FALLOS,
  bloqueado,
  limpiarFallos,
  registrarFallo,
  type ClienteIntentoLogin,
} from '@/lib/limite-intentos';

function crearClienteMemoria(): ClienteIntentoLogin {
  const tabla = new Map<
    string,
    { clave: string; fallos: number; ventanaInicio: Date; bloqueadoHasta: Date | null }
  >();

  return {
    intentoLogin: {
      findUnique: async ({ where }: { where: { clave: string } }) =>
        tabla.get(where.clave) ?? null,
      upsert: async ({
        where,
        create,
        update,
      }: {
        where: { clave: string };
        create: { clave: string; fallos: number; ventanaInicio: Date; bloqueadoHasta: Date | null };
        update: { fallos: number; ventanaInicio: Date; bloqueadoHasta: Date | null };
      }) => {
        const existe = tabla.get(where.clave);
        const valor = existe ? { ...existe, ...update } : { ...create };
        tabla.set(where.clave, valor);
        return valor;
      },
      update: async ({
        where,
        data,
      }: {
        where: { clave: string };
        data: { fallos: number; bloqueadoHasta: Date | null };
      }) => {
        const existe = tabla.get(where.clave);
        if (!existe) throw new Error('Not found');
        const valor = { ...existe, ...data };
        tabla.set(where.clave, valor);
        return valor;
      },
      deleteMany: async ({ where }: { where: { clave: string } }) => {
        const deleted = tabla.delete(where.clave) ? 1 : 0;
        return { count: deleted };
      },
    },
  } as unknown as ClienteIntentoLogin;
}

describe('límite de intentos de inicio de sesión persistido (IntentoLogin)', () => {
  it('bloquea tras MAX_FALLOS y libera al vencer BLOQUEO_MS', async () => {
    const client = crearClienteMemoria();
    const t = 1_000_000;
    for (let i = 0; i < MAX_FALLOS; i++) {
      await registrarFallo('Ana', t, client);
    }
    expect(await bloqueado('ana', t + 1000, client)).toBe(true);
    expect(await bloqueado('ana', t + BLOQUEO_MS + 1, client)).toBe(false);
  });

  it('un ingreso correcto limpia los fallos', async () => {
    const client = crearClienteMemoria();
    await registrarFallo('luis', 1_000, client);
    await registrarFallo('luis', 2_000, client);
    await limpiarFallos('luis', client);
    expect(await bloqueado('luis', 3_000, client)).toBe(false);
  });

  it('reinicia contador al registrar un fallo después de expirar la ventana', async () => {
    const client = crearClienteMemoria();
    const t = 2_000_000;
    for (let i = 0; i < MAX_FALLOS; i++) {
      await registrarFallo('maria', t, client);
    }
    const postExpiracion = await registrarFallo('maria', t + BLOQUEO_MS + 500, client);
    expect(postExpiracion.fallos).toBe(1);
    expect(postExpiracion.bloqueadoHasta).toBeNull();
    expect(await bloqueado('maria', t + BLOQUEO_MS + 600, client)).toBe(false);
  });
});

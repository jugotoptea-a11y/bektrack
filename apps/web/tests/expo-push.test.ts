import { describe, expect, it, vi } from 'vitest';
import { dividirEnLotes, esTokenExpoValido } from '@/lib/expo-push';
import {
  enviarPushAUsuariosAhora,
  type PushTransport,
} from '@/lib/push-transport';

describe('helper gratuito de Expo Push Service', () => {
  it('valida el formato oficial de tokens Expo Push', () => {
    expect(esTokenExpoValido('ExponentPushToken[abc123XYZ]')).toBe(true);
    expect(esTokenExpoValido('ExpoPushToken[abc123XYZ]')).toBe(true);
    expect(esTokenExpoValido('')).toBe(false);
    expect(esTokenExpoValido(null)).toBe(false);
    expect(esTokenExpoValido('token-invalido')).toBe(false);
  });

  it('divide envíos masivos en lotes de máximo 100 mensajes', () => {
    const items = Array.from({ length: 250 }, (_, i) => i);
    const lotes = dividirEnLotes(items, 100);
    expect(lotes).toHaveLength(3);
    expect(lotes[0]).toHaveLength(100);
    expect(lotes[1]).toHaveLength(100);
    expect(lotes[2]).toHaveLength(50);
  });

  it('desactiva tokens reportados como DeviceNotRegistered', async () => {
    const updateMany = vi.fn().mockResolvedValue({ count: 1 });
    const fakeClient = {
      dispositivoPush: {
        findMany: vi.fn().mockResolvedValue([
          { token: 'ExponentPushToken[ok1]' },
          { token: 'ExponentPushToken[dead2]' },
        ]),
        updateMany,
      },
    };
    const fakeTransport: PushTransport = {
      enviar: vi.fn().mockResolvedValue({
        enviados: 1,
        tokensInvalidos: ['ExponentPushToken[dead2]'],
      }),
    };

    const res = await enviarPushAUsuariosAhora(
      ['u1'],
      { title: 'Aviso', body: 'Prueba' },
      { transport: fakeTransport, client: fakeClient as never },
    );

    expect(res).toEqual({ enviados: 1, desactivados: 1 });
    expect(updateMany).toHaveBeenCalledWith({
      where: { token: { in: ['ExponentPushToken[dead2]'] }, activo: true },
      data: { activo: false },
    });
  });
});

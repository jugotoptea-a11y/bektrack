import { describe, expect, it } from 'vitest';
import { dividirEnLotes, esTokenExpoValido } from '@/lib/expo-push';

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
});

import { describe, expect, it } from 'vitest';
import { construirPeticionPusher, type PusherConfig } from '@/lib/pusher';

const CONFIG: PusherConfig = {
  appId: '2218343',
  key: 'test-key',
  secret: 'test-secret',
  cluster: 'us2',
};

describe('helper de Pusher Channels (plan Sandbox)', () => {
  it('construye URL firmada con HMAC-SHA256 y body JSON válido', () => {
    const { url, body } = construirPeticionPusher(
      CONFIG,
      'evento-abc',
      'escaneo-registrado',
      { tipo: 'INICIO', documento: '1043141110' },
      1_760_000_000,
    );

    expect(url).toContain('https://api-us2.pusher.com/apps/2218343/events?');
    expect(url).toContain('auth_key=test-key');
    expect(url).toContain('auth_timestamp=1760000000');
    expect(url).toContain('auth_version=1.0');
    expect(url).toMatch(/body_md5=[a-f0-9]{32}/);
    expect(url).toMatch(/auth_signature=[a-f0-9]{64}$/);

    const parsed = JSON.parse(body);
    expect(parsed.name).toBe('escaneo-registrado');
    expect(parsed.channel).toBe('evento-abc');
    expect(JSON.parse(parsed.data)).toEqual({
      tipo: 'INICIO',
      documento: '1043141110',
    });
  });

  it('rechaza payloads que excedan el margen seguro de 8 KB del plan Sandbox', () => {
    const gigante = 'x'.repeat(9 * 1024);
    expect(() =>
      construirPeticionPusher(CONFIG, 'evento-1', 'test', { gigante }),
    ).toThrow(/8 KB/);
  });
});

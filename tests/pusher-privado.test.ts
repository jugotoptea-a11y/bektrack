import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createHmac } from 'node:crypto';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(), estado: vi.fn(), evento: vi.fn(),
}));
vi.mock('@/auth', () => ({ auth: mocks.auth }));
vi.mock('@/lib/estado-usuario', () => ({ obtenerEstadoUsuario: mocks.estado }));
vi.mock('@/lib/db', () => ({ db: { evento: { findUnique: mocks.evento } } }));
import { POST } from '@/app/api/pusher/autorizar/route';
import { firmarCanalPrivado } from '@/lib/pusher';

const config = { appId: '1', key: 'clave', secret: 'secreto', cluster: 'us2' };
const variables = ['PUSHER_APP_ID', 'PUSHER_KEY', 'PUSHER_SECRET', 'PUSHER_CLUSTER'] as const;
const peticion = (canal = 'private-evento-abc', socket = '123.456') => new Request('http://localhost/api/pusher/autorizar', {
  method: 'POST', body: new URLSearchParams({ channel_name: canal, socket_id: socket }),
});

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv(variables[0], config.appId);
  vi.stubEnv(variables[1], config.key);
  vi.stubEnv(variables[2], config.secret);
  vi.stubEnv(variables[3], config.cluster);
  mocks.auth.mockResolvedValue({ user: { id: 'u', rol: 'ADMIN' } });
  mocks.estado.mockResolvedValue({ activo: true });
  mocks.evento.mockResolvedValue({ id: 'abc' });
});

describe('autorización de canales privados', () => {
  it('firma socket y canal con HMAC', () => {
    const firma = createHmac('sha256', config.secret).update('123.456:private-evento-abc').digest('hex');
    expect(firmarCanalPrivado(config, '123.456', 'private-evento-abc')).toBe(`clave:${firma}`);
  });
  it('rechaza sesiones inactivas y roles no autorizados', async () => {
    mocks.estado.mockResolvedValue({ activo: false });
    expect((await POST(peticion())).status).toBe(403);
    mocks.estado.mockResolvedValue({ activo: true });
    mocks.auth.mockResolvedValue({ user: { id: 'u', rol: 'BECARIO' } });
    expect((await POST(peticion())).status).toBe(403);
    expect(mocks.evento).not.toHaveBeenCalled();
  });
  it('rechaza canales y sockets inválidos', async () => {
    expect((await POST(peticion('private-otro-abc'))).status).toBe(400);
    expect((await POST(peticion(undefined, '123:456'))).status).toBe(400);
  });
  it('autoriza únicamente eventos existentes', async () => {
    const respuesta = await POST(peticion());
    expect(respuesta.status).toBe(200);
    expect(await respuesta.json()).toEqual({ auth: firmarCanalPrivado(config, '123.456', 'private-evento-abc') });
    mocks.evento.mockResolvedValue(null);
    expect((await POST(peticion())).status).toBe(404);
  });
});

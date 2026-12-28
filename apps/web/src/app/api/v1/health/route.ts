import { requireApiActor } from '@/lib/api-guards';
import { handleApiV1, jsonApiOk } from '@/lib/api-v1';
import { db } from '@/lib/db';
import { logJson } from '@/lib/logger';
import {
  MAX_BYTES_DISCIPLINA,
  MAX_BYTES_PROYECTOS,
  obtenerUsoDisciplinaR2,
  obtenerUsoProyectosR2,
} from '@/lib/r2-quota';

export const runtime = 'nodejs';

const DB_HEALTH_TIMEOUT_MS = 3_000;

async function pingDatabase(): Promise<'ok' | 'error'> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      db.$queryRaw`SELECT 1`,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('DB health timeout')), DB_HEALTH_TIMEOUT_MS);
      }),
    ]);
    return 'ok';
  } catch (err) {
    logJson('error', 'health_db_error', { error: err });
    return 'error';
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const database = await pingDatabase();
    let r2:
      | {
          disciplinaBytes: number;
          disciplinaMaxBytes: number;
          proyectosBytes: number;
          proyectosMaxBytes: number;
        }
      | undefined;

    const tieneCredenciales =
      Boolean(request.headers.get('authorization')) ||
      Boolean(request.headers.get('cookie'));

    if (database === 'ok' && tieneCredenciales) {
      const authRes = await requireApiActor(request, {
        rolesPermitidos: ['ADMIN'],
        permitirCambioClave: true,
      }).catch((err) => {
        logJson('warn', 'health_auth_error', { requestId, error: err });
        return null;
      });
      if (authRes?.ok) {
        setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
        try {
          const [disciplinaBytes, proyectosBytes] = await Promise.all([
            obtenerUsoDisciplinaR2(db),
            obtenerUsoProyectosR2(db),
          ]);
          r2 = {
            disciplinaBytes,
            disciplinaMaxBytes: MAX_BYTES_DISCIPLINA,
            proyectosBytes,
            proyectosMaxBytes: MAX_BYTES_PROYECTOS,
          };
        } catch (err) {
          logJson('warn', 'health_r2_error', { requestId, error: err });
        }
      }
    }

    const version =
      process.env.APP_VERSION?.trim() ||
      process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
      'dev';

    return jsonApiOk(
      {
        status: database === 'ok' ? 'ok' : 'degraded',
        version,
        timestamp: new Date().toISOString(),
        database,
        ...(r2 ? { r2 } : {}),
      },
      {
        status: database === 'ok' ? 200 : 503,
        requestId,
      },
    );
  });
}

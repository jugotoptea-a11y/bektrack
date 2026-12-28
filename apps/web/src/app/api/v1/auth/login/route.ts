import { verificarAccesoConContexto } from '@/lib/acceso';
import {
  handleApiV1,
  jsonApiError,
  jsonApiOk,
  leerJsonBody,
  zodFieldErrors,
} from '@/lib/api-v1';
import { LoginRequestSchema } from '@becatrack/contracts';
import { db } from '@/lib/db';
import {
  ACCESS_TOKEN_TTL_SEGUNDOS,
  crearSesionMovil,
  firmarTokenMovil,
} from '@/lib/mobile-auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const body = await leerJsonBody(request);
    if (!body.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }

    const parsed = LoginRequestSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Datos de acceso inválidos.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }

    const acceso = await verificarAccesoConContexto(
      db,
      parsed.data.email,
      parsed.data.password,
    );

    if (!acceso.ok) {
      if (acceso.motivo === 'bloqueado') {
        return jsonApiError(
          'RATE_LIMITED',
          'Demasiados intentos fallidos. Espera 15 minutos e intenta nuevamente.',
          { requestId },
        );
      }
      return jsonApiError(
        'UNAUTHORIZED',
        'Usuario/correo o contraseña incorrectos.',
        { requestId },
      );
    }

    const u = acceso.usuario;
    setActor({ id: u.id, rol: u.rol });
    const accessToken = firmarTokenMovil({
      id: u.id,
      rol: u.rol,
      email: u.email,
      name: u.name,
      tv: u.tokenVersion,
    });

    const appVersionHeader = request.headers.get('x-app-version')?.trim();
    const sesion = await crearSesionMovil(db, {
      usuarioId: u.id,
      dispositivoNombre: parsed.data.dispositivoNombre,
      plataforma: parsed.data.plataforma,
      appVersion: parsed.data.appVersion ?? appVersionHeader ?? undefined,
    });

    return jsonApiOk(
      {
        accessToken,
        accessExpiresIn: ACCESS_TOKEN_TTL_SEGUNDOS,
        refreshToken: sesion.refreshToken,
        refreshExpiresAt: sesion.refreshExpiresAt.toISOString(),
        user: {
          id: u.id,
          rol: u.rol,
          email: u.email,
          name: u.name,
          debeCambiarClave: u.debeCambiarClave,
          becarioId: u.becarioId,
          dependenciaId: u.dependenciaId,
        },
      },
      { requestId },
    );
  });
}

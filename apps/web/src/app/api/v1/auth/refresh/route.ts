import {
  handleApiV1,
  jsonApiError,
  jsonApiOk,
  leerJsonBody,
  zodFieldErrors,
} from '@/lib/api-v1';
import { RefreshRequestSchema } from '@becatrack/contracts';
import { db } from '@/lib/db';
import { rotarSesionMovil } from '@/lib/mobile-auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const body = await leerJsonBody(request);
    if (!body.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }

    const parsed = RefreshRequestSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Refresh token inválido.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }

    const appVersionHeader = request.headers.get('x-app-version')?.trim();
    const res = await rotarSesionMovil(db, {
      refreshToken: parsed.data.refreshToken,
      appVersion: parsed.data.appVersion ?? appVersionHeader ?? undefined,
    });

    if (!res.ok) {
      if (res.motivo === 'inactivo') {
        return jsonApiError(
          'FORBIDDEN',
          'Tu cuenta está inactiva o fue deshabilitada.',
          { requestId },
        );
      }
      const message =
        res.motivo === 'reuso'
          ? 'Se detectó reutilización del token. La sesión fue revocada por seguridad.'
          : res.motivo === 'vencido'
            ? 'La sesión venció. Inicia sesión nuevamente.'
            : 'Refresh token inválido o revocado.';
      return jsonApiError('UNAUTHORIZED', message, { requestId });
    }

    setActor({ id: res.user.id, rol: res.user.rol });

    return jsonApiOk(
      {
        accessToken: res.accessToken,
        accessExpiresIn: res.accessExpiresIn,
        refreshToken: res.refreshToken,
        refreshExpiresAt: res.refreshExpiresAt.toISOString(),
        user: {
          id: res.user.id,
          rol: res.user.rol,
          email: res.user.email,
          name: res.user.name,
          debeCambiarClave: res.user.debeCambiarClave,
          becarioId: res.user.becarioId,
          dependenciaId: res.user.dependenciaId,
        },
      },
      { requestId },
    );
  });
}

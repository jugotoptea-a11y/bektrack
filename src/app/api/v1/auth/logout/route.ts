import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  jsonApiOk,
  zodFieldErrors,
} from '@/lib/api-v1';
import { LogoutRequestSchema } from '@/lib/contracts-bridge';
import { db } from '@/lib/db';
import { revocarFamiliaSesionMovilPorToken } from '@/lib/mobile-auth';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const rawText = await request.text();
    let rawJson: unknown = {};
    if (rawText.trim().length > 0) {
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', {
          requestId,
        });
      }
    }

    const parsed = LogoutRequestSchema.safeParse(rawJson);
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Datos de cierre de sesión inválidos.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }

    let ownerUsuarioId: string | null = null;
    if (parsed.data.refreshToken) {
      const revocado = await revocarFamiliaSesionMovilPorToken(
        db,
        parsed.data.refreshToken,
        { pushToken: parsed.data.pushToken },
      );
      ownerUsuarioId = revocado.usuarioId;
      if (ownerUsuarioId) {
        setActor({ id: ownerUsuarioId, rol: 'UNKNOWN' });
      }
    }

    // Fallback: si no vino refreshToken válido pero sí hay sesión/JWT activa,
    // desactivar el pushToken verificando propiedad contra ese actor.
    if (!ownerUsuarioId && parsed.data.pushToken) {
      const authRes = await requireApiActor(request, { permitirCambioClave: true });
      if (authRes.ok) {
        setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
        await db.dispositivoPush.updateMany({
          where: {
            token: parsed.data.pushToken,
            usuarioId: authRes.actor.id,
            activo: true,
          },
          data: { activo: false },
        });
      }
    }

    return jsonApiOk({ ok: true as const }, { requestId });
  });
}

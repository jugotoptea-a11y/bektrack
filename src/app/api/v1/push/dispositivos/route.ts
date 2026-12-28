import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  jsonApiOk,
  leerJsonBody,
  zodFieldErrors,
} from '@/lib/api-v1';
import {
  DeletePushDeviceRequestSchema,
  RegisterPushDeviceRequestSchema,
} from '@/lib/contracts-bridge';
import { db } from '@/lib/db';

export const runtime = 'nodejs';

export async function POST(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request);
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });

    const body = await leerJsonBody(request);
    if (!body.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }

    const parsed = RegisterPushDeviceRequestSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Datos del dispositivo push inválidos.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }

    if (parsed.data.proveedor !== 'EXPO') {
      return jsonApiError(
        'VALIDATION_ERROR',
        'Por ahora solo se admite el proveedor push EXPO.',
        { fieldErrors: { proveedor: ['Proveedor aún no habilitado.'] }, requestId },
      );
    }

    const now = new Date();
    const appVersion =
      parsed.data.appVersion ?? request.headers.get('x-app-version')?.trim() ?? null;

    // En teléfonos compartidos, el token se reasigna al usuario actual para evitar fugas.
    const dispositivo = await db.dispositivoPush.upsert({
      where: { token: parsed.data.token },
      create: {
        usuarioId: authRes.actor.id,
        token: parsed.data.token,
        proveedor: parsed.data.proveedor,
        plataforma: parsed.data.plataforma ?? null,
        deviceId: parsed.data.deviceId ?? null,
        appVersion,
        activo: true,
        ultimoUsoEn: now,
      },
      update: {
        usuarioId: authRes.actor.id,
        proveedor: parsed.data.proveedor,
        plataforma: parsed.data.plataforma ?? null,
        deviceId: parsed.data.deviceId ?? null,
        appVersion,
        activo: true,
        ultimoUsoEn: now,
      },
      select: {
        id: true,
        proveedor: true,
        plataforma: true,
        activo: true,
        ultimoUsoEn: true,
      },
    });

    return jsonApiOk(
      {
        id: dispositivo.id,
        proveedor: dispositivo.proveedor,
        plataforma: dispositivo.plataforma,
        activo: dispositivo.activo,
        ultimoUsoEn: dispositivo.ultimoUsoEn.toISOString(),
      },
      { requestId },
    );
  });
}

export async function DELETE(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { permitirCambioClave: true });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });

    const body = await leerJsonBody(request);
    if (!body.ok) {
      return jsonApiError('VALIDATION_ERROR', 'Cuerpo JSON inválido.', { requestId });
    }

    const parsed = DeletePushDeviceRequestSchema.safeParse(body.data);
    if (!parsed.success) {
      return jsonApiError(
        'VALIDATION_ERROR',
        parsed.error.issues[0]?.message ?? 'Token push inválido.',
        { fieldErrors: zodFieldErrors(parsed.error.issues), requestId },
      );
    }

    const res = await db.dispositivoPush.updateMany({
      where: {
        token: parsed.data.token,
        usuarioId: authRes.actor.id,
        activo: true,
      },
      data: { activo: false },
    });

    return jsonApiOk({ ok: true, desactivados: res.count }, { requestId });
  });
}

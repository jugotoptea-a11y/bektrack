import { requireApiActor } from '@/lib/api-guards';
import { handleApiV1, jsonApiError, jsonApiOk } from '@/lib/api-v1';
import { obtenerPeriodoActivoOpcional } from '@/lib/periodo';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { permitirCambioClave: true });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }

    const { actor } = authRes;
    setActor({ id: actor.id, rol: actor.rol });
    const periodoActivo = await obtenerPeriodoActivoOpcional();

    return jsonApiOk(
      {
        user: {
          id: actor.id,
          rol: actor.rol,
          email: actor.email,
          name: actor.name,
          debeCambiarClave: actor.debeCambiarClave,
          becarioId: actor.becarioId,
          dependenciaId: actor.dependenciaId,
        },
        periodoActivo: periodoActivo
          ? {
              id: periodoActivo.id,
              codigo: periodoActivo.codigo,
              nombre: periodoActivo.nombre,
            }
          : null,
      },
      { requestId },
    );
  });
}

import { requireApiActor } from '@/lib/api-guards';
import {
  handleApiV1,
  jsonApiError,
  responderServiceResult,
} from '@/lib/api-v1';
import { consultarDisponibilidadHorarioService } from '@/modules/horario/queries';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId, setActor }) => {
    const authRes = await requireApiActor(request, { rolesPermitidos: ['ADMIN'] });
    if (!authRes.ok) {
      return jsonApiError(authRes.code, authRes.message, {
        status: authRes.status,
        requestId,
      });
    }
    setActor({ id: authRes.actor.id, rol: authRes.actor.rol });
    const sp = new URL(request.url).searchParams;
    const soloDispParam = sp.get('soloDisponibles');
    const res = await consultarDisponibilidadHorarioService(authRes.actor, {
      dia: sp.get('dia')?.trim().toUpperCase() || undefined,
      horaInicio: sp.get('horaInicio')?.trim() || undefined,
      horaFin: sp.get('horaFin')?.trim() || undefined,
      promo: sp.get('promo')?.trim() || undefined,
      q: sp.get('q')?.trim() || undefined,
      soloDisponibles:
        soloDispParam === null
          ? true
          : soloDispParam !== 'false' && soloDispParam !== '0',
    });
    return responderServiceResult(res, requestId);
  });
}

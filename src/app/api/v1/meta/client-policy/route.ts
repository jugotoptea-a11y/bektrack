import { handleApiV1, jsonApiOk, obtenerPoliticaCliente } from '@/lib/api-v1';

export const runtime = 'nodejs';

export async function GET(request: Request) {
  return handleApiV1(request, async ({ requestId }) => {
    return jsonApiOk(obtenerPoliticaCliente(), { requestId });
  });
}

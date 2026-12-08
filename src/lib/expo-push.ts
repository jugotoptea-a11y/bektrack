const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
const EXPO_TOKEN_REGEX = /^(Exponent|Expo)PushToken\[[^\]]+\]$/;
const LOTE_MAX = 100;

export interface MensajeExpoPush {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export function esTokenExpoValido(token: string | null | undefined): token is string {
  return typeof token === 'string' && EXPO_TOKEN_REGEX.test(token.trim());
}

export function dividirEnLotes<T>(items: T[], tamano = LOTE_MAX): T[][] {
  const lotes: T[][] = [];
  for (let i = 0; i < items.length; i += tamano) {
    lotes.push(items.slice(i, i + tamano));
  }
  return lotes;
}

/**
 * Envía notificaciones push gratuitas vía Expo Push Service (sin costo ni dependencias).
 * Nunca lanza excepciones para no afectar transacciones de negocio.
 */
export async function enviarNotificacionesExpo(
  mensajes: MensajeExpoPush[],
): Promise<{ enviados: number }> {
  const validos = mensajes.filter((m) => esTokenExpoValido(m.to));
  if (validos.length === 0) return { enviados: 0 };

  let enviados = 0;
  for (const lote of dividirEnLotes(validos, LOTE_MAX)) {
    try {
      const resp = await fetch(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          lote.map((m) => ({
            to: m.to.trim(),
            sound: 'default',
            title: m.title,
            body: m.body,
            data: m.data,
          })),
        ),
        signal: AbortSignal.timeout(5000),
      });
      if (resp.ok) enviados += lote.length;
    } catch {
      // No interrumpir flujo principal si Expo Push no responde
    }
  }
  return { enviados };
}

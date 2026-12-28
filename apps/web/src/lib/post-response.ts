import { after } from 'next/server';
import { logJson } from './logger';

/**
 * Ejecuta tareas secundarias (push notifications, Pusher) después de enviar la respuesta HTTP.
 * En Vercel serverless usa `after()` de `next/server` para evitar que la función se congele
 * antes de terminar el envío. En pruebas unitarias (Vitest) fuera de contexto HTTP cae a
 * ejecución asíncrona no bloqueante.
 */
export function ejecutarPostRespuesta(fn: () => Promise<unknown> | unknown): void {
  const tarea = () =>
    Promise.resolve()
      .then(fn)
      .catch((err) => {
        logJson('warn', 'post_response_error', { error: err });
      });

  try {
    after(tarea);
  } catch {
    void tarea();
  }
}

'use client';
import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/**
 * Mantiene actualizado el reporte en vivo:
 * - Si Pusher está configurado (NEXT_PUBLIC_PUSHER_KEY + CLUSTER) y se pasa `canalPusher`,
 *   usa un WebSocket nativo únicamente mientras la pestaña está visible (0 polling a Neon y
 *   respetando el límite de 100 conexiones simultáneas del plan Sandbox).
 * - Si Pusher no está disponible, cae en polling ligero cada `cadaMs`.
 */
export function AutoRefresco({
  cadaMs = 15000,
  canalPusher,
  eventoPusher = 'escaneo-registrado',
  pusherKey,
  pusherCluster,
}: {
  cadaMs?: number;
  canalPusher?: string;
  eventoPusher?: string;
  pusherKey?: string;
  pusherCluster?: string;
}) {
  const router = useRouter();

  useEffect(() => {
    const key = pusherKey?.trim();
    const cluster = pusherCluster?.trim();

    if (canalPusher && key && cluster) {
      let ws: WebSocket | null = null;
      let cerrado = false;
      let fallbackTimer: ReturnType<typeof setInterval> | null = null;

      const iniciarFallback = () => {
        if (fallbackTimer || cerrado) return;
        fallbackTimer = setInterval(() => {
          if (document.visibilityState === 'visible') router.refresh();
        }, cadaMs);
      };

      const detenerFallback = () => {
        if (!fallbackTimer) return;
        clearInterval(fallbackTimer);
        fallbackTimer = null;
      };

      const desconectar = () => {
        if (ws) {
          try {
            ws.close();
          } catch {}
          ws = null;
        }
      };

      const conectar = () => {
        if (cerrado || document.visibilityState !== 'visible') return;
        desconectar();
        try {
          const url = `wss://ws-${cluster}.pusher.com/app/${key}?protocol=7&client=becatrack&version=1.0&flash=false`;
          ws = new WebSocket(url);

          ws.onmessage = (msg) => {
            try {
              const payload = JSON.parse(String(msg.data)) as { event?: string };
              if (payload.event === 'pusher:connection_established') {
                detenerFallback();
                ws?.send(
                  JSON.stringify({
                    event: 'pusher:subscribe',
                    data: { channel: canalPusher },
                  }),
                );
              } else if (payload.event === 'pusher:ping') {
                ws?.send(JSON.stringify({ event: 'pusher:pong', data: {} }));
              } else if (payload.event === eventoPusher) {
                router.refresh();
              }
            } catch {}
          };

          ws.onerror = () => {
            iniciarFallback();
          };
        } catch {
          iniciarFallback();
        }
      };

      const alCambiarVisibilidad = () => {
        if (document.visibilityState === 'visible') {
          router.refresh();
          conectar();
        } else {
          // Liberar conexión del plan Sandbox cuando la pestaña pasa a segundo plano
          desconectar();
          detenerFallback();
        }
      };

      conectar();
      document.addEventListener('visibilitychange', alCambiarVisibilidad);

      return () => {
        cerrado = true;
        document.removeEventListener('visibilitychange', alCambiarVisibilidad);
        desconectar();
        detenerFallback();
      };
    }

    const refrescarSiVisible = () => {
      if (document.visibilityState === 'visible') {
        router.refresh();
      }
    };
    const id = setInterval(refrescarSiVisible, cadaMs);
    document.addEventListener('visibilitychange', refrescarSiVisible);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', refrescarSiVisible);
    };
  }, [router, cadaMs, canalPusher, eventoPusher, pusherKey, pusherCluster]);

  return null;
}

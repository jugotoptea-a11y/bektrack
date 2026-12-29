'use client';
import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { obtenerTokenQr } from '../actions';

const RENOVACION_MS = 25_000; // igual a RENOVACION_TOKEN_MS en token.ts

export function MiQr({
  documento,
  imagenInicial = null,
  compacto = false,
}: {
  documento: string;
  imagenInicial?: string | null;
  compacto?: boolean;
}) {
  const [imagen, setImagen] = useState<string | null>(imagenInicial);
  const [error, setError] = useState<string | null>(null);
  const [segundos, setSegundos] = useState(RENOVACION_MS / 1000);
  const qrSize = compacto ? 340 : 400;

  useEffect(() => {
    let activo = true;
    let solicitudId = 0;
    async function renovar() {
      const idActual = ++solicitudId;
      try {
        const [token, QRCode] = await Promise.all([
          obtenerTokenQr(),
          import('qrcode').then((m) => m.default),
        ]);
        const url = await QRCode.toDataURL(token, { width: qrSize, margin: 1 });
        if (activo && idActual === solicitudId) {
          setImagen(url);
          setError(null);
          setSegundos(RENOVACION_MS / 1000);
        }
      } catch {
        if (activo && idActual === solicitudId) {
          setError('No se pudo generar el código. Revisa tu conexión.');
        }
      }
    }
    if (!imagenInicial) {
      renovar();
    }
    const renovacion = setInterval(renovar, RENOVACION_MS);
    const reloj = setInterval(() => setSegundos((s) => Math.max(0, s - 1)), 1000);
    return () => {
      activo = false;
      clearInterval(renovacion);
      clearInterval(reloj);
    };
  }, [imagenInicial, qrSize]);

  return (
    <div className="flex flex-col items-center text-center">
      <div
        className={`w-full rounded-2xl border border-[#CCCCCC]/70 bg-white shadow-sm ${
          compacto
            ? 'max-w-[360px] p-2.5 sm:p-3 lg:max-w-[320px]'
            : 'max-w-[400px] p-3 sm:p-4'
        }`}
      >
        {imagen ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imagen}
            alt="Tu código QR de asistencia"
            width={qrSize}
            height={qrSize}
            className={`mx-auto aspect-square w-full h-auto ${
              compacto ? 'max-w-[340px] lg:max-w-[300px]' : 'max-w-[380px]'
            }`}
          />
        ) : (
          <div
            className={`mx-auto aspect-square w-full animate-pulse rounded-xl bg-[#F7F7F7] ${
              compacto ? 'max-w-[340px] lg:max-w-[300px]' : 'max-w-[380px]'
            }`}
          />
        )}
      </div>
      <span
        className={`rounded-full bg-[#A3161A]/10 px-4 py-1.5 text-sm font-bold text-[#A3161A] ${
          compacto ? 'mt-2.5' : 'mt-4'
        }`}
      >
        Documento: {documento}
      </span>
      <p
        className={`inline-flex items-center gap-1.5 text-xs text-[#595959] ${
          compacto ? 'mt-2' : 'mt-3'
        }`}
      >
        <RefreshCw className="h-3.5 w-3.5" />
        El código se renueva en {segundos} s. Las capturas de pantalla no sirven.
      </p>
      {error && <p className="mt-2 text-sm font-medium text-[#A3161A]">{error}</p>}
    </div>
  );
}

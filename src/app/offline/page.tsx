import Image from 'next/image';
import Link from 'next/link';

export const metadata = {
  title: 'Sin conexión · BecaTrack',
};

export default function OfflinePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-neutral-100 px-6 py-12 text-center">
      <div className="w-full max-w-md rounded-2xl border border-neutral-200 bg-white p-8 shadow-sm">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#a3161a]/10">
          <Image
            src="/icons/icon-192.png"
            alt="BecaTrack"
            width={48}
            height={48}
            unoptimized
            className="h-12 w-12 rounded-xl object-contain"
          />
        </div>
        <h1 className="text-xl font-bold text-neutral-900">
          Sin conexión a internet
        </h1>
        <p className="mt-2 text-sm text-neutral-600">
          BecaTrack requiere conexión activa para proteger tus datos académicos y
          sincronizar asistencias, horas y documentos.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center rounded-lg bg-[#a3161a] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#7a1013]"
          >
            Reintentar
          </Link>
          <Link
            href="/login"
            className="inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-700 transition hover:bg-neutral-50"
          >
            Ir al inicio de sesión
          </Link>
        </div>
      </div>
    </main>
  );
}

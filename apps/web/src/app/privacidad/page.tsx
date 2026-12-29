import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Política de Privacidad — BecaTrack CUC',
  description:
    'Política de tratamiento de datos personales y privacidad de la plataforma institucional BecaTrack de la Universidad de la Costa (CUC).',
};

export default function PrivacidadPage() {
  return (
    <main className="min-h-screen bg-[#F7F7F7] px-4 py-12 text-[#262626]">
      <article className="mx-auto max-w-3xl rounded-2xl border border-[#CCCCCC]/70 bg-white p-8 shadow-sm space-y-6">
        <header className="border-b border-[#CCCCCC]/60 pb-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#A3161A]">
            Universidad de la Costa (CUC) · Opción Atlántico
          </p>
          <h1 className="text-3xl font-extrabold text-[#262626]">
            Política de Privacidad — BecaTrack
          </h1>
          <p className="text-sm text-[#595959]">
            Última actualización: diciembre de 2026
          </p>
        </header>

        <section className="space-y-2 text-sm leading-relaxed text-[#262626]">
          <h2 className="text-lg font-extrabold">1. Responsable del tratamiento</h2>
          <p>
            <strong>BecaTrack</strong> es una plataforma institucional operada por la{' '}
            <strong>Directiva de Opción Atlántico (OP-A)</strong> de la Universidad de la
            Costa (CUC) para la gestión académica y operativa del programa de becarios,
            servicio social, apoyos Staff, asistencia a reuniones, disciplina y proyectos.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#262626]">
          <h2 className="text-lg font-extrabold">2. Datos que recopilamos</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#595959]">
            <li>
              <strong className="text-[#262626]">Identificación institucional:</strong>{' '}
              nombre completo, correo institucional, documento de identidad, promoción,
              programa académico, semestre, municipio y teléfono de contacto.
            </li>
            <li>
              <strong className="text-[#262626]">Operación del programa:</strong> registros
              de horas de servicio social, asignaciones y valoraciones de apoyos Staff,
              asistencia a reuniones mediante código QR dinámico, proyectos y seguimiento
              disciplinario (excusas, llamados de atención y actas de compromiso).
            </li>
            <li>
              <strong className="text-[#262626]">Documentos adjuntos:</strong> soportes
              de excusas, actas de compromiso en PDF y evidencias de proyectos almacenados
              de forma privada en Cloudflare R2 con acceso autenticado por rol y propietario.
            </li>
            <li>
              <strong className="text-[#262626]">Datos técnicos de la app móvil:</strong>{' '}
              token de notificaciones push (Expo / FCM v1 / APNs), plataforma del dispositivo
              y versión de la aplicación para garantizar seguridad de sesión y entrega de avisos.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#262626]">
          <h2 className="text-lg font-extrabold">3. Permisos de dispositivo (app móvil)</h2>
          <ul className="list-disc pl-5 space-y-1.5 text-[#595959]">
            <li>
              <strong className="text-[#262626]">Cámara:</strong> utilizada exclusivamente
              para escanear códigos QR dinámicos de asistencia en reuniones institucionales
              por parte de Directiva OP-A. Los soportes documentales se adjuntan desde el
              selector de archivos del dispositivo. No grabamos ni almacenamos video continuo.
            </li>
            <li>
              <strong className="text-[#262626]">Notificaciones push:</strong> usadas para
              informar nuevas horas sociales registradas y asignaciones de apoyos Staff. Se
              desvinculan automáticamente al cerrar sesión.
            </li>
          </ul>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#262626]">
          <h2 className="text-lg font-extrabold">4. Seguridad y no comercialización</h2>
          <p>
            BecaTrack <strong>no vende, alquila ni comparte</strong> datos personales con
            terceros con fines publicitarios ni realiza rastreo entre aplicaciones. Las
            contraseñas se protegen con hash criptográfico (bcrypt), las sesiones móviles
            emplean tokens rotatorios con revocación inmediata y toda la comunicación viaja
            cifrada mediante HTTPS/TLS.
          </p>
        </section>

        <section className="space-y-2 text-sm leading-relaxed text-[#262626]">
          <h2 className="text-lg font-extrabold">5. Derechos del titular y contacto</h2>
          <p>
            Las cuentas de BecaTrack son cuentas institucionales administradas por la
            Directiva OP-A CUC. Para consultas, corrección de datos, desactivación de cuenta
            o solicitudes sobre tus datos personales, visita la página de{' '}
            <Link href="/soporte" className="font-bold text-[#A3161A] underline">
              Soporte institucional
            </Link>
            .
          </p>
        </section>

        <footer className="border-t border-[#CCCCCC]/60 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#595959]">
          <span>BecaTrack · Universidad de la Costa (CUC)</span>
          <div className="flex items-center gap-4">
            <Link href="/soporte" className="font-semibold text-[#A3161A] hover:underline">
              Soporte
            </Link>
            <Link href="/" className="font-semibold text-[#262626] hover:underline">
              Volver al inicio
            </Link>
          </div>
        </footer>
      </article>
    </main>
  );
}

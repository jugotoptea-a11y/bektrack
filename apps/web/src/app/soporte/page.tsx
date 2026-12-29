import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Soporte y Administración de Cuentas — BecaTrack CUC',
  description:
    'Centro de soporte institucional de BecaTrack para becarios, dependencias y Directiva OP-A de la Universidad de la Costa (CUC).',
};

export default function SoportePage() {
  return (
    <main className="min-h-screen bg-[#F7F7F7] px-4 py-12 text-[#262626]">
      <article className="mx-auto max-w-3xl rounded-2xl border border-[#CCCCCC]/70 bg-white p-8 shadow-sm space-y-6">
        <header className="border-b border-[#CCCCCC]/60 pb-5 space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-[#A3161A]">
            Universidad de la Costa (CUC) · Opción Atlántico
          </p>
          <h1 className="text-3xl font-extrabold text-[#262626]">
            Soporte institucional — BecaTrack
          </h1>
          <p className="text-sm text-[#595959]">
            Cuenta institucional administrada por Directiva OP-A CUC.
          </p>
        </header>

        <section className="rounded-xl border border-[#A3161A]/20 bg-[#A3161A]/5 p-5 space-y-2 text-sm">
          <h2 className="font-extrabold text-[#A3161A]">
            Gestión de acceso y baja de cuentas
          </h2>
          <p className="text-[#262626] leading-relaxed">
            BecaTrack es una plataforma institucional cerrada. No existe autorregistro
            público: las cuentas de <strong>Becarios</strong> y{' '}
            <strong>Dependencias</strong> son creadas, actualizadas y desactivadas por la{' '}
            <strong>Directiva OP-A</strong> de la Universidad de la Costa (CUC).
          </p>
          <p className="text-[#595959] leading-relaxed">
            Si necesitas restablecer tu contraseña, actualizar tu correo institucional o
            solicitar la desactivación o eliminación de tu cuenta y datos asociados,
            comunícate directamente con la coordinación de Opción Atlántico indicando tu
            nombre completo y documento institucional.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed">
          <h2 className="text-lg font-extrabold">Preguntas frecuentes</h2>
          <div className="space-y-2 rounded-xl border border-[#CCCCCC]/70 p-4">
            <h3 className="font-bold text-[#262626]">
              ¿Cómo ingreso por primera vez a la aplicación?
            </h3>
            <p className="text-[#595959]">
              Usa el correo institucional registrado por Directiva OP-A y tu clave inicial
              asignada. En el primer ingreso la aplicación solicitará definir una nueva
              contraseña personal segura.
            </p>
          </div>
          <div className="space-y-2 rounded-xl border border-[#CCCCCC]/70 p-4">
            <h3 className="font-bold text-[#262626]">
              ¿Por qué la app pide actualizarse?
            </h3>
            <p className="text-[#595959]">
              Cuando se publican mejoras de seguridad en los códigos QR o en la sesión
              móvil, BecaTrack puede requerir la versión mínima vigente disponible en
              Google Play o Apple App Store.
            </p>
          </div>
          <div className="space-y-2 rounded-xl border border-[#CCCCCC]/70 p-4">
            <h3 className="font-bold text-[#262626]">
              ¿Qué funciones requieren usar la versión web de escritorio?
            </h3>
            <p className="text-[#595959]">
              La ingesta masiva de horarios académicos (CSV y lotes de PDFs) y la
              importación masiva de dependencias están reservadas exclusivamente para la
              versión web administrativa.
            </p>
          </div>
        </section>

        <section className="space-y-2 text-sm leading-relaxed">
          <h2 className="text-lg font-extrabold">Canal de atención</h2>
          <p className="text-[#595959]">
            Coordinación del Programa Opción Atlántico (OP-A) — Universidad de la Costa
            (CUC), Barranquilla, Colombia. Para atención institucional utiliza los canales
            oficiales de la coordinación de becas o acude a la oficina de OP-A.
          </p>
        </section>

        <footer className="border-t border-[#CCCCCC]/60 pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[#595959]">
          <span>BecaTrack · Universidad de la Costa (CUC)</span>
          <div className="flex items-center gap-4">
            <Link
              href="/privacidad"
              className="font-semibold text-[#A3161A] hover:underline"
            >
              Política de privacidad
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

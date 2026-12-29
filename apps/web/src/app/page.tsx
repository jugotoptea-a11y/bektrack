import Link from 'next/link';
import {
  ShieldCheck,
  Clock,
  Users,
  CalendarCheck2,
  ArrowRight,
} from 'lucide-react';
import { CucLogo } from '@/components/ui/CucLogo';

export default function Landing() {
  return (
    <main className="min-h-screen flex flex-col justify-between cuc-gradient text-white">
      {/* Encabezado Institucional con Cobranding CUC (Manual de Marca pág. 13) */}
      <header className="w-full max-w-6xl mx-auto px-6 py-6 flex flex-wrap items-center justify-between gap-4 border-b border-white/15">
        <CucLogo
          variant="white"
          className="h-11"
          showCobranding
          cobrandingSubtitle="OPCIÓN ATLÁNTICO · CUC"
        />
        <Link
          href="/login"
          className="inline-flex items-center gap-2 rounded-lg bg-white px-5 py-2.5 text-sm font-bold text-[#A3161A] shadow hover:bg-[#FCD116] hover:text-[#262626] transition-colors"
        >
          <span>Iniciar sesión</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </header>

      {/* Hero Principal BECATRACK (Paso 5.9) */}
      <section className="max-w-5xl mx-auto px-6 py-16 text-center flex flex-col items-center gap-6">
        <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-4 py-1.5 text-xs font-bold uppercase tracking-widest text-[#FCD116] border border-white/20">
          <ShieldCheck className="h-4 w-4" />
          Universidad de la Costa · CUC
        </span>

        <h1 className="text-5xl md:text-6xl font-extrabold tracking-tight">
          BECATRACK
        </h1>

        <p className="max-w-2xl text-center text-lg md:text-xl text-white/90 leading-relaxed">
          Seguimiento integral de becarios: directorio académico, horas sociales,
          apoyos Staff, proyectos y control de asistencia en un solo lugar.
        </p>

        <div className="mt-2">
          <Link
            href="/login"
            className="group inline-flex items-center gap-2 rounded-xl bg-white px-8 py-3.5 text-base font-bold text-[#A3161A] shadow-lg hover:bg-[#FCD116] hover:text-[#262626] active:scale-[0.98] transition-all"
          >
            <span>Iniciar sesión</span>
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>

        {/* Tarjetas informativas de módulos */}
        <div className="mt-12 grid w-full gap-4 text-left sm:grid-cols-2 lg:grid-cols-3">
          <div className="rounded-xl bg-white/10 p-5 backdrop-blur-sm border border-white/15 hover:bg-white/14 hover:border-white/25 hover:-translate-y-0.5 transition-[background-color,border-color,transform] duration-200">
            <Users className="h-6 w-6 text-[#FCD116] mb-2" aria-hidden="true" />
            <h2 className="text-base font-bold">Directorio y CRM de becarios</h2>
            <p className="mt-1 text-xs text-white/85">
              Ficha académica de cada becario, búsqueda por documento o nombre e historial de seguimientos.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-5 backdrop-blur-sm border border-white/15 hover:bg-white/14 hover:border-white/25 hover:-translate-y-0.5 transition-[background-color,border-color,transform] duration-200">
            <Clock className="h-6 w-6 text-[#FCD116] mb-2" aria-hidden="true" />
            <h2 className="text-base font-bold">Conteo y registro de horas</h2>
            <p className="mt-1 text-xs text-white/85">
              Las dependencias registran horas sociales directamente y cada becario consulta su progreso en tiempo real.
            </p>
          </div>
          <div className="rounded-xl bg-white/10 p-5 backdrop-blur-sm border border-white/15 hover:bg-white/14 hover:border-white/25 hover:-translate-y-0.5 transition-[background-color,border-color,transform] duration-200">
            <CalendarCheck2 className="h-6 w-6 text-[#FCD116] mb-2" aria-hidden="true" />
            <h2 className="text-base font-bold">Staff, proyectos y asistencia</h2>
            <p className="mt-1 text-xs text-white/85">
              Control de cupos en jornadas institucionales CUC, seguimiento por etapas y asistencia firmada por QR.
            </p>
          </div>
        </div>
      </section>

      {/* Pie institucional */}
      <footer className="w-full border-t border-white/15 py-5 px-6 text-center text-xs text-white/75">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-x-6 gap-y-2">
          <span>© 2026 Universidad de la Costa (CUC) · BECATRACK</span>
          <Link
            href="/privacidad"
            className="underline-offset-4 hover:text-white hover:underline transition-colors"
          >
            Política de privacidad
          </Link>
          <Link
            href="/soporte"
            className="underline-offset-4 hover:text-white hover:underline transition-colors"
          >
            Soporte institucional
          </Link>
        </div>
      </footer>
    </main>
  );
}

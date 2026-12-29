import Link from 'next/link';
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  CalendarCheck2,
  CalendarClock,
  CalendarRange,
  Clock,
  FilePlus2,
  FolderKanban,
  ListTodo,
  QrCode,
  ShieldAlert,
  Users,
} from 'lucide-react';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { filtroPeriodoPrisma, resolverPeriodoConsulta } from '@/lib/periodo';
import {
  ETIQUETA_ROL,
  MODULOS,
  nombreModulo,
  PERMISOS,
  type Modulo,
} from '@/lib/permissions';
import { resumenHorasListado } from '@/modules/horas/queries';
import { MiQr } from '@/modules/asistencia/components/MiQr';
import { BarraProgreso } from '@/components/ui/BarraProgreso';
import { CucLogo } from '@/components/ui/CucLogo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';

export const dynamic = 'force-dynamic';

const DESCRIPCIONES_MODULO: Record<Modulo, string> = {
  proyectos: 'Consulta proyectos, equipos, etapas y evidencias.',
  dashboardMetricas:
    'Indicadores clave del programa de becarios y seguimiento en tiempo real.',
  crm: 'Ficha académica del becario, filtros por columna, gestión integral y bitácora de seguimientos.',
  horario: 'Consulta de horario académico y bloques de disponibilidad de becarios.',
  eventos:
    'Reuniones y eventos institucionales con control de asistencia por QR firmado y reportes en Excel.',
  apoyosStaff:
    'Consulta tus jornadas de apoyo Staff asignadas por Directiva OP-A.',
  conteoHoras:
    'Progreso de horas sociales registradas y cantidad de apoyos Staff realizados.',
  registroHoras:
    'Registro directo de horas sociales en dependencias (hasta 500 horas por registro).',
  dependencias:
    'Gestión de unidades académicas y administrativas habilitadas en la CUC.',
  solicitudesStaff:
    'Solicitud de apoyo de becarios por jornada con asignación desde Disponibilidad y valoración 1–5.',
  disciplina:
    'Radicación y revisión de excusas con soporte privado, llamados de atención y actas de compromiso.',
  periodos:
    'Configuración del periodo académico activo y visibilidad histórica por rol.',
  tareas:
    'Tablero interno de tareas pendientes con alerta visual de semáforo por fecha y hora límite.',
};

const ICONOS_TARJETA: Record<Modulo, React.ReactNode> = {
  proyectos: <FolderKanban className="h-6 w-6 text-[#A3161A]" />,
  dashboardMetricas: <BarChart3 className="h-6 w-6 text-[#A3161A]" />,
  crm: <Users className="h-6 w-6 text-[#A3161A]" />,
  horario: <CalendarClock className="h-6 w-6 text-[#595959]" />,
  eventos: <QrCode className="h-6 w-6 text-[#A3161A]" />,
  apoyosStaff: <CalendarCheck2 className="h-6 w-6 text-[#078930]" />,
  conteoHoras: <Clock className="h-6 w-6 text-[#078930]" />,
  registroHoras: <FilePlus2 className="h-6 w-6 text-[#C9A227]" />,
  dependencias: <Building2 className="h-6 w-6 text-[#A3161A]" />,
  solicitudesStaff: <CalendarCheck2 className="h-6 w-6 text-[#A3161A]" />,
  disciplina: <ShieldAlert className="h-6 w-6 text-[#A3161A]" />,
  periodos: <CalendarRange className="h-6 w-6 text-[#A3161A]" />,
  tareas: <ListTodo className="h-6 w-6 text-[#A3161A]" />,
};

export default async function InicioPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const session = await auth();
  const usuario = session!.user;
  const modulosPermitidos = PERMISOS[usuario.rol];
  const { periodo: codigoSolicitado } = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);
  const periodoId = seleccionado?.id ?? null;

  // Datos personalizados por rol para la franja superior (aislados al periodo seleccionado)
  const [resumenAdmin, resumenBecario, resumenDep] = await Promise.all([
    usuario.rol === 'ADMIN'
      ? Promise.all([
          db.becario.count({ where: { usuario: { activo: true } } }),
          db.solicitudStaff.count({
            where: { estado: 'PENDIENTE', ...wherePeriodo },
          }),
          db.registroHoras.aggregate({
            where: { estado: { not: 'RECHAZADO' }, ...wherePeriodo },
            _sum: { horas: true },
          }),
          db.tarea.count({ where: { estado: { not: 'COMPLETADA' } } }),
        ])
      : Promise.resolve(null),
    usuario.rol === 'BECARIO'
      ? Promise.all([
          resumenHorasListado(usuario.id, periodoId).then(
            (list) => list[0] ?? null,
          ),
          db.becario.findUnique({
            where: { usuarioId: usuario.id },
            select: { documento: true },
          }),
        ])
      : Promise.resolve(null),
    usuario.rol === 'DEPENDENCIA'
      ? Promise.all([
          db.asignacionDependencia.count({
            where: { dependencia: { usuarioId: usuario.id }, fechaFin: null },
          }),
          db.registroHoras.count({
            where: {
              dependencia: { usuarioId: usuario.id },
              estado: { not: 'RECHAZADO' },
              ...wherePeriodo,
            },
          }),
          db.solicitudStaff.count({
            where: {
              dependencia: { usuarioId: usuario.id },
              ...wherePeriodo,
            },
          }),
        ])
      : Promise.resolve(null),
  ]);

  return (
    <section className="space-y-6">
      {/* Banner superior institucional */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-black/[0.08] flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <span className="inline-block rounded-full bg-[#A3161A]/10 px-3 py-1 text-xs font-bold uppercase tracking-wider text-[#A3161A]">
            Panel Institucional · {ETIQUETA_ROL[usuario.rol]}
          </span>
          <h1 className="text-2xl md:text-3xl font-extrabold text-[#262626]">
            Hola, {usuario.name}
          </h1>
          <SelectorPeriodoBarra
            rutaBase="/dashboard"
            visibles={visibles}
            seleccionadoId={seleccionado?.id}
          />
        </div>
        <div className="bg-white px-4 py-2 rounded-xl border border-[#CCCCCC]/50">
          <CucLogo variant="auburn" className="h-10" />
        </div>
      </div>

      {/* Resumen ejecutivo personalizado por rol */}
      {resumenAdmin && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl bg-white p-4 shadow-sm border border-black/[0.08] hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#595959]">Becarios activos</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#262626]">{resumenAdmin[0]}</p>
          </div>
          <div className="rounded-xl bg-white p-4 shadow-sm border border-black/[0.08] hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#595959]">Solicitudes Staff pendientes</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#A3161A]">{resumenAdmin[1]}</p>
          </div>
          <div className="rounded-xl bg-white p-4 shadow-sm border border-black/[0.08] hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#595959]">Horas sociales acumuladas</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#078930]">
              {Number(resumenAdmin[2]._sum.horas ?? 0)} h
            </p>
          </div>
          <div className="rounded-xl bg-white p-4 shadow-sm border border-black/[0.08] hover:shadow-md hover:-translate-y-0.5 transition-all duration-200">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#595959]">Tareas pendientes</p>
            <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#262626]">{resumenAdmin[3]}</p>
          </div>
        </div>
      )}

      {resumenBecario && (
        <div className="grid gap-5 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)] items-center">
          <div>
            {resumenBecario[1] ? (
              <MiQr documento={resumenBecario[1].documento} compacto />
            ) : (
              <div className="rounded-2xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 text-sm text-[#595959] min-h-[220px] flex items-center justify-center text-center">
                Tu cuenta aún no tiene una ficha de becario asociada.
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#595959]">
                  Mi avance de Servicio Social
                </p>
                {resumenBecario[0] && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#A3161A]/10 px-3 py-1 text-xs font-extrabold text-[#A3161A]">
                    <CalendarCheck2 className="h-3.5 w-3.5" />
                    Apoyos Staff: {resumenBecario[0].cantidadStaff}
                  </span>
                )}
              </div>
              <p className="text-2xl font-extrabold text-[#262626] tabular-nums">
                {resumenBecario[0]?.total ?? 0} / {resumenBecario[0]?.requeridas ?? 0} h (
                {resumenBecario[0]?.porcentaje ?? 0}%)
              </p>
              {resumenBecario[0] && (
                <BarraProgreso porcentaje={resumenBecario[0].porcentaje} />
              )}
            </div>

            <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
              <h2 className="text-base font-bold text-[#262626]">Accesos rápidos</h2>
              <div className="flex flex-wrap gap-2">
                <Link
                  href="/dashboard/conteo-horas"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7A1013] transition-colors"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Ver detalle de horas
                </Link>
                <Link
                  href="/dashboard/eventos"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] transition-colors"
                >
                  <CalendarCheck2 className="h-3.5 w-3.5" />
                  Ver calendario e historial
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {resumenDep && (
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70">
            <p className="text-[11px] font-bold uppercase text-[#595959]">Becarios asignados</p>
            <p className="mt-1 text-2xl font-extrabold text-[#262626]">{resumenDep[0]}</p>
          </div>
          <div className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70">
            <p className="text-[11px] font-bold uppercase text-[#595959]">Registros de horas enviados</p>
            <p className="mt-1 text-2xl font-extrabold text-[#078930]">{resumenDep[1]}</p>
          </div>
          <div className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70">
            <p className="text-[11px] font-bold uppercase text-[#595959]">Solicitudes de Staff</p>
            <p className="mt-1 text-2xl font-extrabold text-[#A3161A]">{resumenDep[2]}</p>
          </div>
        </div>
      )}

      {/* Grilla de módulos habilitados según PERMISOS[usuario.rol] */}
      <div>
        <h2 className="text-lg font-bold text-[#262626] mb-3">
          Módulos habilitados para tu perfil ({modulosPermitidos.length})
        </h2>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {modulosPermitidos.map((m) => (
            <Link
              key={m}
              href={MODULOS[m].ruta}
              className="group rounded-xl bg-white p-6 shadow-sm border border-black/[0.08] hover:border-[#A3161A]/50 hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2.5 rounded-lg bg-[#F7F7F7] border border-black/[0.06] group-hover:bg-[#A3161A]/[0.06] transition-colors">
                    {ICONOS_TARJETA[m]}
                  </div>
                  <ArrowUpRight
                    aria-hidden="true"
                    className="h-5 w-5 text-[#A5A5A5] group-hover:text-[#A3161A] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-[color,transform] duration-200"
                  />
                </div>
                <h3 className="text-lg font-bold text-[#262626] group-hover:text-[#A3161A] transition-colors">
                  {nombreModulo(m, usuario.rol)}
                </h3>
                <p className="mt-1.5 text-xs text-[#595959] leading-relaxed">
                  {m === 'eventos' && usuario.rol === 'DEPENDENCIA'
                    ? 'Consulta las jornadas aprobadas de tus solicitudes de Staff.'
                    : DESCRIPCIONES_MODULO[m]}
                </p>
              </div>
              <span className="mt-4 inline-block text-xs font-bold text-[#A3161A]">
                Abrir módulo →
              </span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

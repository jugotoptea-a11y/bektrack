import {
  BarChart3,
  Building2,
  CalendarCheck2,
  Clock,
  ListTodo,
  FolderKanban,
  QrCode,
  Star,
  Users,
} from 'lucide-react';
import { requireModule } from '@/lib/guards';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { obtenerMetricasResumen } from '@/modules/metricas/queries';

export const dynamic = 'force-dynamic';

export default async function DashboardMetricasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  await requireModule('dashboardMetricas');
  const { periodo: codigoSolicitado } = await searchParams;
  const metricas = await obtenerMetricasResumen(codigoSolicitado);

  const promedioEval =
    metricas.promedioEvaluacionStaff !== null
      ? metricas.promedioEvaluacionStaff.toFixed(1)
      : '—';

  const tarjetas = [
    {
      titulo: 'Proyectos activos',
      valor: String(metricas.proyectosActivos),
      detalle: `${metricas.etapasRevision} etapa(s) en revisión · ${metricas.tareasVencidas} tarea(s) vencida(s)`,
      icono: <FolderKanban className="h-5 w-5 text-[#A3161A]" />,
    },
    {
      titulo: 'Becarios activos',
      valor: String(metricas.becariosActivos),
      detalle: `${metricas.becariosInactivos} inactivo(s)`,
      icono: <Users className="h-5 w-5 text-[#A3161A]" />,
    },
    {
      titulo: 'Horas sociales registradas',
      valor: `${metricas.totalHoras} h`,
      detalle: `${metricas.registrosHorasCount} registro(s) cargados`,
      icono: <Clock className="h-5 w-5 text-[#078930]" />,
    },
    {
      titulo: 'Solicitudes Staff',
      valor: `${metricas.solicitudesPendientes} pend.`,
      detalle: `${metricas.solicitudesAprobadas} aprobada(s) · ${metricas.apoyosStaffAsignados} apoyo(s) asignados`,
      icono: <CalendarCheck2 className="h-5 w-5 text-[#A3161A]" />,
    },
    {
      titulo: 'Promedio valoración Staff',
      valor: promedioEval === '—' ? '—' : `${promedioEval} / 5`,
      detalle: `${metricas.evaluacionesStaffCount} evaluación(es) de dependencias`,
      icono: <Star className="h-5 w-5 text-[#C9A227]" />,
    },
    {
      titulo: 'Dependencias activas',
      valor: String(metricas.dependenciasActivas),
      detalle: 'Unidades habilitadas en la CUC',
      icono: <Building2 className="h-5 w-5 text-[#595959]" />,
    },
    {
      titulo: 'Reuniones / Eventos QR',
      valor: String(metricas.eventosTotal),
      detalle: `${metricas.tareasPendientes} tarea(s) internas pendientes`,
      icono: <QrCode className="h-5 w-5 text-[#A3161A]" />,
    },
  ];

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <BarChart3 className="h-7 w-7 text-[#A3161A]" />
            <span>Métricas</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Resumen ejecutivo en tiempo real del programa de becarios CUC
            {metricas.periodo ? ` (${metricas.periodo.codigo})` : ''}. Base lista para incorporar
            gráficas, tendencias y reportes avanzados.
          </p>
        </div>
        <SelectorPeriodoBarra
          rutaBase="/dashboard/metricas"
          visibles={metricas.periodosVisibles}
          seleccionadoId={metricas.periodo?.id}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {tarjetas.map((t) => (
          <article
            key={t.titulo}
            className="rounded-2xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-2"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-[#595959]">
                {t.titulo}
              </span>
              <div className="rounded-lg bg-[#F7F7F7] p-2 border border-[#CCCCCC]/50">
                {t.icono}
              </div>
            </div>
            <p className="text-3xl font-extrabold text-[#262626]">{t.valor}</p>
            <p className="text-xs text-[#595959]">{t.detalle}</p>
          </article>
        ))}
      </div>

      <div className="rounded-2xl bg-white p-6 shadow-sm border border-dashed border-[#CCCCCC] text-center space-y-1.5">
        <ListTodo className="h-6 w-6 text-[#A3161A] mx-auto" />
        <h2 className="text-sm font-extrabold text-[#262626]">
          Espacio reservado para analítica avanzada
        </h2>
        <p className="text-xs text-[#595959] max-w-lg mx-auto">
          Próximamente aquí podrás explorar gráficas de avance por promoción, ranking de
          desempeño Staff, cumplimiento por programa académico y alertas tempranas.
        </p>
      </div>
    </section>
  );
}

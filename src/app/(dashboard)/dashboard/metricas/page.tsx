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
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { hoyBogotaYmd } from '@/components/calendario/fechas';

export const dynamic = 'force-dynamic';

export default async function DashboardMetricasPage() {
  await requireModule('dashboardMetricas');

  const [
    becariosActivos,
    becariosInactivos,
    horasAgg,
    dependenciasActivas,
    solicitudesPendientes,
    solicitudesAprobadas,
    apoyosStaffAsignados,
    evaluacionesAgg,
    eventosTotal,
    tareasPendientes,
    proyectosActivos,
    etapasRevision,
    tareasVencidas,
  ] = await Promise.all([
    db.becario.count({ where: { usuario: { activo: true } } }),
    db.becario.count({ where: { usuario: { activo: false } } }),
    db.registroHoras.aggregate({
      where: { estado: { not: 'RECHAZADO' } },
      _sum: { horas: true },
      _count: { id: true },
    }),
    db.dependencia.count({ where: { activa: true } }),
    db.solicitudStaff.count({ where: { estado: 'PENDIENTE' } }),
    db.solicitudStaff.count({ where: { estado: 'APROBADA' } }),
    db.solicitudStaffBecario.count({
      where: { solicitud: { estado: 'APROBADA' } },
    }),
    db.solicitudStaffBecario.aggregate({
      where: { calificacion: { not: null } },
      _avg: { calificacion: true },
      _count: { calificacion: true },
    }),
    db.evento.count(),
    db.tarea.count({ where: { estado: { not: 'COMPLETADA' } } }),
    db.proyecto.count({ where: { archivado: false, estado: { notIn: ['FINALIZADO', 'CANCELADO'] } } }),
    db.proyectoEtapa.count({ where: { estado: 'EN_REVISION', proyecto: { archivado: false } } }),
    db.proyectoTarea.count({ where: { estado: { not: 'COMPLETADA' }, proyecto: { archivado: false }, fechaLimite: { lt: new Date(`${hoyBogotaYmd()}T00:00:00-05:00`) } } }),
  ]);

  const totalHoras = Number(horasAgg._sum.horas ?? 0);
  const promedioEval = evaluacionesAgg._avg.calificacion
    ? evaluacionesAgg._avg.calificacion.toFixed(1)
    : '—';

  const tarjetas = [
    {
      titulo: 'Proyectos activos',
      valor: String(proyectosActivos),
      detalle: `${etapasRevision} etapa(s) en revisión · ${tareasVencidas} tarea(s) vencida(s)`,
      icono: <FolderKanban className="h-5 w-5 text-[#A3161A]" />,
    },
    {
      titulo: 'Becarios activos',
      valor: String(becariosActivos),
      detalle: `${becariosInactivos} inactivo(s)`,
      icono: <Users className="h-5 w-5 text-[#A3161A]" />,
    },
    {
      titulo: 'Horas sociales registradas',
      valor: `${totalHoras} h`,
      detalle: `${horasAgg._count.id} registro(s) cargados`,
      icono: <Clock className="h-5 w-5 text-[#078930]" />,
    },
    {
      titulo: 'Solicitudes Staff',
      valor: `${solicitudesPendientes} pend.`,
      detalle: `${solicitudesAprobadas} aprobada(s) · ${apoyosStaffAsignados} apoyo(s) asignados`,
      icono: <CalendarCheck2 className="h-5 w-5 text-[#A3161A]" />,
    },
    {
      titulo: 'Promedio valoración Staff',
      valor: promedioEval === '—' ? '—' : `${promedioEval} / 5`,
      detalle: `${evaluacionesAgg._count.calificacion} evaluación(es) de dependencias`,
      icono: <Star className="h-5 w-5 text-[#C9A227]" />,
    },
    {
      titulo: 'Dependencias activas',
      valor: String(dependenciasActivas),
      detalle: 'Unidades habilitadas en la CUC',
      icono: <Building2 className="h-5 w-5 text-[#595959]" />,
    },
    {
      titulo: 'Reuniones / Eventos QR',
      valor: String(eventosTotal),
      detalle: `${tareasPendientes} tarea(s) internas pendientes`,
      icono: <QrCode className="h-5 w-5 text-[#A3161A]" />,
    },
  ];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <BarChart3 className="h-7 w-7 text-[#A3161A]" />
          <span>Dashboard · Directiva OP-A</span>
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Resumen ejecutivo en tiempo real del programa de becarios CUC. Base lista para
          incorporar gráficas, tendencias y reportes avanzados.
        </p>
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

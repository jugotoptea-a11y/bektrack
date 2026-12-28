import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Download, FolderKanban, Plus, Users } from 'lucide-react';
import { EstadoProyecto } from '@prisma/client';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { listarProyectos } from '@/modules/proyectos/queries';
import { crearProyecto } from '@/modules/proyectos/actions';
import { FormularioProyecto, ImprimirProyecto } from '@/components/proyectos/ControlesProyecto';
import { CamposProyecto } from '@/components/proyectos/CamposProyecto';
import { fechaYmdBogota, hoyBogotaYmd } from '@/lib/fechas';
import {
  CLASE_ESTADO_PROYECTO,
  ETIQUETA_ESTADO_PROYECTO,
  formatoFechaCorta,
} from '@/lib/proyectos-etiquetas';

export const dynamic = 'force-dynamic';

export default async function ProyectosPage({
  searchParams,
}: {
  searchParams: Promise<{ estado?: string; periodo?: string }>;
}) {
  const usuario = await requireModule('proyectos');
  if (usuario.rol !== 'ADMIN' && usuario.rol !== 'BECARIO') redirect('/dashboard');
  const filtros = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    filtros.periodo,
  );
  const todos = await listarProyectos(
    usuario.rol,
    usuario.id,
    seleccionado?.id ?? null,
  );
  const proyectos = todos.filter(
    (p) => !filtros.estado || p.estado === filtros.estado,
  );
  const hoy = hoyBogotaYmd();
  const vencidas = await db.proyectoTarea.groupBy({
    by: ['proyectoId'],
    where: {
      proyectoId: { in: proyectos.map((p) => p.id) },
      estado: { not: 'COMPLETADA' },
      fechaLimite: { lt: new Date(`${hoy}T00:00:00-05:00`) },
    },
    _count: { _all: true },
  });
  const vencidasPorProyecto = new Map(vencidas.map((v) => [v.proyectoId, v._count._all]));

  const selectClase =
    'w-full sm:w-auto rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-[#262626] focus:border-[#A3161A] focus:outline-none focus:ring-2 focus:ring-[#A3161A]/15';

  return (
    <section className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2.5 text-2xl font-extrabold text-[#262626]">
            <FolderKanban className="h-7 w-7 shrink-0 text-[#A3161A]" />
            <span>Proyectos</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Seguimiento de etapas, evidencias y avance oficial por proyecto
            {seleccionado ? ` (${seleccionado.codigo})` : ''}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <SelectorPeriodoBarra
            rutaBase="/dashboard/proyectos"
            visibles={visibles}
            seleccionadoId={seleccionado?.id}
          />
          <ImprimirProyecto />
          {usuario.rol === 'ADMIN' && (
            <Link
              href="/dashboard/proyectos/carga"
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-[#262626] transition-colors hover:bg-neutral-50"
            >
              <Users className="h-4 w-4 text-[#595959]" />
              <span>Carga por becario</span>
            </Link>
          )}
          <a
            href={
              seleccionado
                ? `/api/proyectos/exportar?periodo=${encodeURIComponent(seleccionado.codigo)}`
                : '/api/proyectos/exportar'
            }
            className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-[#262626] transition-colors hover:bg-neutral-50"
          >
            <Download className="h-4 w-4 text-[#078930]" />
            <span>Exportar Excel</span>
          </a>
        </div>
      </header>

      <form className="flex flex-wrap items-center gap-3 rounded-xl border border-[#CCCCCC]/70 bg-white p-4 shadow-sm print:hidden">
        {seleccionado && (
          <input type="hidden" name="periodo" value={seleccionado.codigo} />
        )}
        <select
          name="estado"
          defaultValue={filtros.estado ?? ''}
          aria-label="Estado"
          className={selectClase}
        >
          <option value="">Todos los estados</option>
          {Object.values(EstadoProyecto).map((e) => (
            <option key={e} value={e}>
              {ETIQUETA_ESTADO_PROYECTO[e]}
            </option>
          ))}
        </select>
        <button className="w-full sm:w-auto rounded-lg bg-[#A3161A] px-4 py-2 text-sm font-bold text-white transition-colors hover:bg-[#7A1013] cursor-pointer">
          Filtrar
        </button>
      </form>

      {usuario.rol === 'ADMIN' && (
        <details className="rounded-xl border border-[#CCCCCC]/70 bg-white p-4 shadow-sm print:hidden">
          <summary className="inline-flex cursor-pointer items-center gap-2 text-sm font-bold text-[#A3161A]">
            <Plus className="h-4 w-4" />
            <span>Nuevo proyecto</span>
          </summary>
          <div className="mt-4">
            <FormularioProyecto action={crearProyecto} titulo="Crear proyecto">
              <CamposProyecto />
            </FormularioProyecto>
          </div>
        </details>
      )}

      {proyectos.length === 0 ? (
        <div className="rounded-xl border border-neutral-200 bg-white p-8 text-center text-sm text-[#595959]">
          {usuario.rol === 'BECARIO' && todos.length === 0
            ? 'No participas en proyectos activos'
            : 'No hay proyectos para los filtros seleccionados'}
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {proyectos.map((p) => {
            const vencido =
              fechaYmdBogota(p.fechaFin) < hoy && !['FINALIZADO', 'CANCELADO'].includes(p.estado);
            const tareasVencidas = vencidasPorProyecto.get(p.id) ?? 0;
            return (
              <Link
                key={p.id}
                href={`/dashboard/proyectos/${p.id}`}
                prefetch={false}
                aria-label={`Abrir proyecto ${p.nombre} (${ETIQUETA_ESTADO_PROYECTO[p.estado]}, ${p.progresoOficial}%)`}
                className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3161A]"
              >
                <article className="flex h-full flex-col justify-between gap-4 rounded-xl border border-[#CCCCCC]/70 bg-white p-5 shadow-sm transition-colors group-hover:border-[#A3161A]/40">
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-base font-bold text-[#262626] transition-colors group-hover:text-[#A3161A]">
                        {p.nombre}
                      </h2>
                      <span
                        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${CLASE_ESTADO_PROYECTO[p.estado]}`}
                      >
                        {ETIQUETA_ESTADO_PROYECTO[p.estado]}
                      </span>
                    </div>

                    <p className="text-xs text-[#595959]">
                      {p.periodo ?? 'Sin periodo'} · {formatoFechaCorta(p.fechaInicio)} –{' '}
                      {formatoFechaCorta(p.fechaFin)}
                      {p.archivado && ' · Archivado'}
                    </p>

                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#595959]">Avance oficial</span>
                        <span className="font-semibold tabular-nums text-[#262626]">
                          {p.progresoOficial}%
                        </span>
                      </div>
                      <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
                        <div
                          className={`h-full rounded-full transition-colors ${
                            p.progresoOficial === 100 ? 'bg-[#078930]' : 'bg-[#A3161A]'
                          }`}
                          style={{ width: `${p.progresoOficial}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-neutral-100 pt-3 text-xs text-[#595959] tabular-nums">
                    <span>En revisión: {p.enRevision}</span>
                    <span>Rechazadas: {p.rechazadas}</span>
                    <span className={tareasVencidas > 0 ? 'font-medium text-[#A3161A]' : ''}>
                      Tareas vencidas: {tareasVencidas}
                    </span>
                    {vencido && <span className="font-medium text-[#A3161A]">Plazo vencido</span>}
                  </div>
                </article>
              </Link>
            );
          })}
        </div>
      )}
    </section>
  );
}

import Link from 'next/link';
import { requireModule } from '@/lib/guards';
import { redirect } from 'next/navigation';
import { listarProyectos } from '@/modules/proyectos/queries';
import { crearProyecto } from '@/modules/proyectos/actions';
import { FormularioProyecto, ImprimirProyecto } from '@/components/proyectos/ControlesProyecto';
import { CamposProyecto } from '@/components/proyectos/CamposProyecto';
import { EstadoProyecto } from '@prisma/client';
import { hoyBogotaYmd } from '@/components/calendario/fechas';
import { fechaYmdBogota } from '@/modules/asistencia/queries';
import { db } from '@/lib/db';

export const dynamic = 'force-dynamic';

export default async function ProyectosPage({ searchParams }: { searchParams: Promise<{ estado?: string; periodo?: string }> }) {
  const usuario = await requireModule('proyectos');
  if (usuario.rol !== 'ADMIN' && usuario.rol !== 'BECARIO') redirect('/dashboard');
  const filtros = await searchParams;
  const todos = await listarProyectos(usuario.rol, usuario.id);
  const periodos = [...new Set(todos.map((p) => p.periodo).filter((p): p is string => !!p))].sort();
  const proyectos = todos.filter((p) => (!filtros.estado || p.estado === filtros.estado) && (!filtros.periodo || p.periodo === filtros.periodo));
  const hoy = hoyBogotaYmd();
  const vencidas = await db.proyectoTarea.groupBy({
    by: ['proyectoId'],
    where: { proyectoId: { in: proyectos.map((p) => p.id) }, estado: { not: 'COMPLETADA' }, fechaLimite: { lt: new Date(`${hoy}T00:00:00-05:00`) } },
    _count: { _all: true },
  });
  const vencidasPorProyecto = new Map(vencidas.map((v) => [v.proyectoId, v._count._all]));
  return <section className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-2xl font-extrabold">Proyectos</h1>
      <div className="flex gap-2 print:hidden"><ImprimirProyecto />
        {usuario.rol === 'ADMIN' && <Link href="/dashboard/proyectos/carga" className="rounded-lg border border-[#A3161A] px-3 py-2 text-sm font-bold text-[#A3161A]">Carga por becario</Link>}
        <a href="/api/proyectos/exportar" className="rounded-lg bg-[#078930] px-3 py-2 text-sm font-bold text-white">Exportar Excel</a>
      </div>
    </header>
    <form className="flex flex-wrap gap-3 print:hidden">
      <select name="estado" defaultValue={filtros.estado ?? ''} aria-label="Estado" className="rounded border border-[#CCCCCC] p-2 text-sm">
        <option value="">Todos los estados</option>{Object.values(EstadoProyecto).map((e) => <option key={e}>{e}</option>)}
      </select>
      <select name="periodo" defaultValue={filtros.periodo ?? ''} aria-label="Periodo" className="rounded border border-[#CCCCCC] p-2 text-sm">
        <option value="">Todos los periodos</option>{periodos.map((p) => <option key={p}>{p}</option>)}
      </select>
      <button className="rounded bg-[#A3161A] px-3 py-2 text-sm font-bold text-white">Filtrar</button>
    </form>
    {usuario.rol === 'ADMIN' && <details className="print:hidden">
      <summary className="cursor-pointer font-bold text-[#A3161A]">Crear proyecto</summary>
      <FormularioProyecto action={crearProyecto} titulo="Crear proyecto"><CamposProyecto /></FormularioProyecto>
    </details>}
    {proyectos.length === 0 && <p className="rounded-xl bg-white p-5 text-sm text-[#595959]">
      {usuario.rol === 'BECARIO' && todos.length === 0 ? 'No participas en proyectos activos.' : 'No hay proyectos para estos filtros.'}
    </p>}
    <div className="grid gap-4 lg:grid-cols-2">{proyectos.map((p) => {
      const vencido = fechaYmdBogota(p.fechaFin) < hoy && !['FINALIZADO', 'CANCELADO'].includes(p.estado);
      return <article key={p.id} className="space-y-3 rounded-xl border border-[#CCCCCC]/70 bg-white p-5">
        <Link href={`/dashboard/proyectos/${p.id}`} className="text-lg font-bold text-[#A3161A]">{p.nombre}</Link>
        <p className="text-xs text-[#595959]">{p.estado} · {p.periodo ?? 'Sin periodo'} {p.archivado && '· Archivado'}</p>
        <p className="text-sm font-bold">Progreso oficial {p.progresoOficial}%</p>
        <progress value={p.progresoOficial} max={100} className="w-full" />
        <p className="text-xs text-[#595959]">En revisión {p.enRevision} · Rechazadas {p.rechazadas} · Tareas vencidas {vencidasPorProyecto.get(p.id) ?? 0} {vencido && '· Proyecto vencido'}</p>
      </article>;
    })}</div>
  </section>;
}

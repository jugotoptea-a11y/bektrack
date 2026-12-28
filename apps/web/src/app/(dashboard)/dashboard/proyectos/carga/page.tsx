import Link from 'next/link';
import { redirect } from 'next/navigation';
import { ArrowLeft, FolderKanban } from 'lucide-react';
import { requireModule } from '@/lib/guards';
import { db } from '@/lib/db';
import { fechaYmdBogota, hoyBogotaYmd } from '@/lib/fechas';
import { filtroPeriodoPrisma, resolverPeriodoConsulta } from '@/lib/periodo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';

export const dynamic = 'force-dynamic';

export default async function CargaProyectosPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const usuario = await requireModule('proyectos');
  if (usuario.rol !== 'ADMIN') redirect('/dashboard/proyectos');
  const { periodo: codigoSolicitado } = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const miembros = await db.proyectoMiembro.findMany({
    where: { activo: true, proyecto: { archivado: false, ...wherePeriodo } },
    select: {
      becarioId: true,
      proyectoId: true,
      becario: { select: { usuario: { select: { nombre: true } } } },
    },
  });
  const tareas = await db.proyectoTarea.findMany({
    where: {
      proyecto: { archivado: false, ...wherePeriodo },
      estado: { not: 'COMPLETADA' },
    },
    select: { asignadoAId: true, proyectoId: true, fechaLimite: true },
  });
  const hoy = hoyBogotaYmd();
  const carga = new Map<
    string,
    { becarioId: string; nombre: string; proyectos: Set<string>; pendientes: number; vencidas: number }
  >();
  for (const m of miembros) {
    const fila = carga.get(m.becarioId) ?? {
      becarioId: m.becarioId,
      nombre: m.becario.usuario.nombre,
      proyectos: new Set<string>(),
      pendientes: 0,
      vencidas: 0,
    };
    fila.proyectos.add(m.proyectoId);
    carga.set(m.becarioId, fila);
  }
  for (const t of tareas) {
    const fila = carga.get(t.asignadoAId);
    if (!fila?.proyectos.has(t.proyectoId)) continue;
    fila.pendientes++;
    if (fechaYmdBogota(t.fechaLimite) < hoy) fila.vencidas++;
  }
  const filas = [...carga.values()].sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));

  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <Link
          href="/dashboard/proyectos"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#595959] hover:text-[#A3161A] transition-colors"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Volver a proyectos</span>
        </Link>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
              <FolderKanban className="h-7 w-7 text-[#A3161A]" aria-hidden="true" />
              <span>Carga de proyectos por becario</span>
            </h1>
            <p className="mt-1 text-sm text-[#595959]">
              Participación en proyectos activos y tareas abiertas asignadas por becario
              {seleccionado ? ` (${seleccionado.codigo})` : ''}.
            </p>
          </div>
          <SelectorPeriodoBarra
            rutaBase="/dashboard/proyectos/carga"
            visibles={visibles}
            seleccionadoId={seleccionado?.id}
          />
        </div>
      </div>

      {filas.length === 0 ? (
        <div className="rounded-xl border border-[#CCCCCC]/70 bg-white p-8 text-center text-sm text-[#595959] shadow-sm">
          No hay integrantes vinculados a proyectos activos.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#CCCCCC]/70 bg-white shadow-sm">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#CCCCCC]/70 bg-[#F7F7F7] text-xs font-bold uppercase text-[#595959]">
              <tr>
                <th className="p-3.5">Becario</th>
                <th className="p-3.5 text-right">Proyectos activos</th>
                <th className="p-3.5 text-right">Tareas pendientes</th>
                <th className="p-3.5 text-right">Vencidas</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.becarioId} className="border-t border-[#CCCCCC]/50 hover:bg-[#F7F7F7]/50">
                  <td className="p-3.5 font-semibold text-[#262626]">{f.nombre}</td>
                  <td className="p-3.5 text-right tabular-nums text-[#262626]">{f.proyectos.size}</td>
                  <td className="p-3.5 text-right tabular-nums text-[#262626]">{f.pendientes}</td>
                  <td className="p-3.5 text-right tabular-nums">
                    <span
                      className={
                        f.vencidas > 0
                          ? 'inline-block rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-semibold text-[#A3161A]'
                          : 'text-[#595959]'
                      }
                    >
                      {f.vencidas}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

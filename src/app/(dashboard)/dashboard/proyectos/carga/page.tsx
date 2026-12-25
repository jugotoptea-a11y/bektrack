import Link from 'next/link';
import { redirect } from 'next/navigation';
import { requireModule } from '@/lib/guards';
import { db } from '@/lib/db';
import { hoyBogotaYmd } from '@/components/calendario/fechas';
import { fechaYmdBogota } from '@/modules/asistencia/queries';

export const dynamic = 'force-dynamic';

export default async function CargaProyectosPage() {
  const usuario = await requireModule('proyectos');
  if (usuario.rol !== 'ADMIN') redirect('/dashboard/proyectos');
  const miembros = await db.proyectoMiembro.findMany({
    where: { activo: true, proyecto: { archivado: false } },
    select: { becarioId: true, proyectoId: true, becario: { select: { usuario: { select: { nombre: true } } } } },
  });
  const tareas = await db.proyectoTarea.findMany({
    where: { proyecto: { archivado: false }, estado: { not: 'COMPLETADA' } },
    select: { asignadoAId: true, proyectoId: true, fechaLimite: true },
  });
  const hoy = hoyBogotaYmd();
  const carga = new Map<string, { nombre: string; proyectos: Set<string>; pendientes: number; vencidas: number }>();
  for (const m of miembros) {
    const fila = carga.get(m.becarioId) ?? { nombre: m.becario.usuario.nombre, proyectos: new Set<string>(), pendientes: 0, vencidas: 0 };
    fila.proyectos.add(m.proyectoId);
    carga.set(m.becarioId, fila);
  }
  for (const t of tareas) {
    const fila = carga.get(t.asignadoAId);
    if (!fila?.proyectos.has(t.proyectoId)) continue;
    fila.pendientes++;
    if (fechaYmdBogota(t.fechaLimite) < hoy) fila.vencidas++;
  }
  return <section className="space-y-4">
    <Link href="/dashboard/proyectos" className="text-sm font-bold text-[#A3161A]">Volver a proyectos</Link>
    <h1 className="text-2xl font-extrabold">Carga de proyectos por becario</h1>
    <div className="overflow-x-auto rounded-xl bg-white p-4"><table className="w-full text-left text-sm">
      <thead><tr><th className="p-2">Becario</th><th>Proyectos</th><th>Tareas pendientes</th><th>Vencidas</th></tr></thead>
      <tbody>{[...carga.values()].sort((a, b) => a.nombre.localeCompare(b.nombre)).map((f, i) =>
        <tr key={i} className="border-t border-[#CCCCCC]"><td className="p-2">{f.nombre}</td><td>{f.proyectos.size}</td><td>{f.pendientes}</td><td>{f.vencidas}</td></tr>
      )}</tbody>
    </table></div>
    {!carga.size && <p>No hay integrantes en proyectos activos.</p>}
  </section>;
}

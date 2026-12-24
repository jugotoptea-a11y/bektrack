import { CalendarRange } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { obtenerPeriodoActivoOpcional } from '@/lib/periodo';
import { GestorPeriodos } from './GestorPeriodos';

export const dynamic = 'force-dynamic';

export default async function PeriodosPage() {
  await requireModule('periodos');
  // No auto-crea ni auto-activa: permite que Directiva OP-A cree/active el primer periodo
  // incluso cuando aún no existe ningún periodo activo.
  await obtenerPeriodoActivoOpcional();

  const periodos = await db.periodoAcademico.findMany({
    orderBy: [{ activo: 'desc' }, { codigo: 'desc' }],
    include: {
      _count: {
        select: {
          eventos: true,
          excusas: true,
          llamados: true,
          actas: true,
        },
      },
    },
  });

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <CalendarRange className="h-7 w-7 text-[#A3161A]" />
          <span>Periodos académicos · Configuración global</span>
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Define el periodo académico activo del sistema (ej. 2026-2, 2027-1) y controla
          qué periodos son visibles para cada rol. El conteo de llamados de atención se
          reinicia automáticamente en cada periodo.
        </p>
      </div>

      <GestorPeriodos
        periodos={periodos.map((p) => ({
          id: p.id,
          codigo: p.codigo,
          nombre: p.nombre,
          activo: p.activo,
          visibleAdmin: p.visibleAdmin,
          visibleBecario: p.visibleBecario,
          visibleDependencia: p.visibleDependencia,
          conteos: p._count,
        }))}
      />
    </section>
  );
}

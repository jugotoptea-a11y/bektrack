import { CalendarCheck2 } from 'lucide-react';
import { requireModule } from '@/lib/guards';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { solicitudesAsignadasBecario } from '@/modules/solicitudes-staff/becario';
import { MisSolicitudesStaff } from './MisSolicitudesStaff';

export const dynamic = 'force-dynamic';

export default async function ApoyosStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const usuario = await requireModule('apoyosStaff');
  const { periodo: codigoSolicitado } = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );
  const solicitudesStaff = await solicitudesAsignadasBecario(
    usuario.id,
    seleccionado?.id ?? null,
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
            <span>Mis Apoyos Staff</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Consulta las jornadas de apoyo Staff asignadas por Directiva OP-A a las
            dependencias institucionales
            {seleccionado ? ` en el periodo ${seleccionado.codigo}` : ''}.
          </p>
        </div>
        <SelectorPeriodoBarra
          rutaBase="/dashboard/apoyos-staff"
          visibles={visibles}
          seleccionadoId={seleccionado?.id}
        />
      </div>

      <MisSolicitudesStaff solicitudes={solicitudesStaff} />
    </section>
  );
}

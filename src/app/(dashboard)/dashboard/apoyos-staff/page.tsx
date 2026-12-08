import { CalendarCheck2 } from 'lucide-react';
import { requireModule } from '@/lib/guards';
import { solicitudesAsignadasBecario } from '@/modules/solicitudes-staff/becario';
import { MisSolicitudesStaff } from '@/app/(dashboard)/dashboard/staff/MisSolicitudesStaff';

export const dynamic = 'force-dynamic';

export default async function ApoyosStaffPage() {
  const usuario = await requireModule('apoyosStaff');
  const solicitudesStaff = await solicitudesAsignadasBecario(usuario.id);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
          <span>Mis Apoyos Staff</span>
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Consulta las jornadas de apoyo Staff asignadas por Directiva OP-A a las
          dependencias institucionales.
        </p>
      </div>

      <MisSolicitudesStaff solicitudes={solicitudesStaff} />
    </section>
  );
}

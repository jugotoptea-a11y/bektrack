import { CalendarCheck2, PlusCircle } from 'lucide-react';
import { requireModule } from '@/lib/guards';
import { filtroPeriodoPrisma, resolverPeriodoConsulta } from '@/lib/periodo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { obtenerDatosSolicitudesStaff } from '@/modules/solicitudes-staff/queries';
import { FormSolicitudStaff } from './FormSolicitudStaff';
import { BandejaSolicitudesStaff } from './BandejaSolicitudesStaff';

export const dynamic = 'force-dynamic';

export default async function SolicitudesStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const usuario = await requireModule('solicitudesStaff');
  const esAdmin = usuario.rol === 'ADMIN';
  const { periodo: codigoSolicitado } = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );

  const { solicitudes, catalogoBecarios, dependencias } =
    await obtenerDatosSolicitudesStaff(
      usuario.rol,
      usuario.id,
      filtroPeriodoPrisma(seleccionado),
    );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
            <span>
              {esAdmin
                ? 'Bandeja de Solicitudes Staff · Directiva OP-A'
                : 'Solicitar Apoyo Staff'}
            </span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            {esAdmin
              ? 'Despliega cada solicitud para revisar jornadas, abrir Horario y Disponibilidad prefiltrado y asignar becarios.'
              : 'Crea una solicitud de apoyo Staff por jornada y, una vez aprobada, despliega la tarjeta para valorar (1–5) el desempeño de cada becario.'}
          </p>
        </div>
        <SelectorPeriodoBarra
          rutaBase="/dashboard/solicitudes-staff"
          visibles={visibles}
          seleccionadoId={seleccionado?.id}
        />
      </div>

      {/* Vista personalizada por rol: Dependencia ve el formulario arriba; Directiva OP-A prioriza la bandeja */}
      {!esAdmin ? (
        <>
          <FormSolicitudStaff />
          <BandejaSolicitudesStaff
            solicitudes={solicitudes}
            esAdmin={false}
            catalogoBecarios={[]}
          />
        </>
      ) : (
        <>
          <BandejaSolicitudesStaff
            solicitudes={solicitudes}
            esAdmin
            catalogoBecarios={catalogoBecarios}
          />

          <details className="rounded-xl border border-[#CCCCCC]/80 bg-white p-4 shadow-sm">
            <summary className="cursor-pointer text-xs font-bold text-[#A3161A] inline-flex items-center gap-1.5 hover:underline">
              <PlusCircle className="h-4 w-4" />
              <span>Crear solicitud en nombre de una dependencia</span>
            </summary>
            <div className="mt-4">
              <FormSolicitudStaff dependencias={dependencias} />
            </div>
          </details>
        </>
      )}
    </section>
  );
}

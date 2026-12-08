import { CalendarCheck2 } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { formatoFecha } from '@/modules/asistencia/resumen';
import { solicitudesAsignadasBecario } from '@/modules/solicitudes-staff/becario';
import { MisSolicitudesStaff } from '@/app/(dashboard)/dashboard/staff/MisSolicitudesStaff';

export const dynamic = 'force-dynamic';

export default async function ApoyosStaffPage() {
  const usuario = await requireModule('apoyosStaff');

  const [becario, solicitudesStaff] = await Promise.all([
    db.becario.findUnique({
      where: { usuarioId: usuario.id },
      select: {
        id: true,
        asignaciones: {
          orderBy: { evento: { fecha: 'desc' } },
          select: {
            id: true,
            funcion: true,
            horas: true,
            evento: {
              select: {
                id: true,
                nombre: true,
                fecha: true,
                horaInicio: true,
                lugar: true,
              },
            },
          },
        },
      },
    }),
    solicitudesAsignadasBecario(usuario.id),
  ]);

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
          <span>Mis Apoyos Staff</span>
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Consulta las jornadas de apoyo Staff asignadas por Directiva OP-A y los eventos
          institucionales donde participas como apoyo.
        </p>
      </div>

      <MisSolicitudesStaff solicitudes={solicitudesStaff} />

      {becario && becario.asignaciones.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-lg font-bold text-[#262626]">
            Eventos institucionales con Staff asignado ({becario.asignaciones.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {becario.asignaciones.map((a) => (
              <div
                key={a.id}
                className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70"
              >
                <p className="font-bold text-[#262626]">{a.evento.nombre}</p>
                <p className="text-xs text-[#595959]">
                  {formatoFecha(a.evento.fecha)}
                  {a.evento.lugar ? ` · ${a.evento.lugar}` : ''}
                </p>
                <p className="mt-1 text-xs font-semibold text-[#A3161A]">
                  Función: {a.funcion} · {Number(a.horas)} h
                </p>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}

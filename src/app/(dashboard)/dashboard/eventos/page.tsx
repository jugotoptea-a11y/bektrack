import Link from 'next/link';
import {
  CalendarCheck2,
  ClipboardList,
  Download,
  MapPin,
  QrCode,
  ScanLine,
} from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { historialBecario } from '@/modules/asistencia/queries';
import {
  ETIQUETA_ESTADO,
  formatoFecha,
  type EstadoAsistencia,
} from '@/modules/asistencia/resumen';
import { MiQr } from '@/modules/asistencia/components/MiQr';
import { BotonEliminar } from '@/modules/asistencia/components/BotonEliminar';
import { solicitudesAsignadasBecario } from '@/modules/solicitudes-staff/becario';
import { MisSolicitudesStaff } from '@/app/(dashboard)/dashboard/staff/MisSolicitudesStaff';
import { FormEvento } from './FormEvento';

export const dynamic = 'force-dynamic';

const CLASE_ESTADO: Record<EstadoAsistencia, string> = {
  COMPLETA: 'bg-[#078930]/15 text-[#078930]',
  PARCIAL: 'bg-[#FCD116]/30 text-[#595959]',
  AUSENTE: 'bg-[#A3161A]/15 text-[#A3161A]',
};

export default async function EventosPage() {
  const usuario = await requireModule('eventos');

  if (usuario.rol === 'BECARIO') {
    const [becario, historial, solicitudesStaff] = await Promise.all([
      db.becario.findUnique({
        where: { usuarioId: usuario.id },
        select: {
          id: true,
          documento: true,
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
      historialBecario(usuario.id),
      solicitudesAsignadasBecario(usuario.id),
    ]);

    return (
      <section className="space-y-8">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
            <span>Eventos y Asistencia QR</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Muestra tu código QR para registrar asistencia en eventos y consulta tus
            asignaciones de Staff aprobadas.
          </p>
        </div>

        {/* Sección 1: Mi QR de Asistencia e Historial de Eventos */}
        <div className="grid gap-6 lg:grid-cols-5">
          <div className="lg:col-span-2">
            {becario ? (
              <MiQr documento={becario.documento} />
            ) : (
              <div className="rounded-xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 text-sm text-[#595959]">
                Tu cuenta aún no tiene una ficha de becario asociada.
              </div>
            )}
          </div>

          <div className="lg:col-span-3 space-y-3">
            <h2 className="text-lg font-bold text-[#262626] flex items-center gap-2">
              <QrCode className="h-5 w-5 text-[#A3161A]" />
              <span>Historial de asistencia a eventos ({historial.length})</span>
            </h2>
            <div className="overflow-x-auto rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#F7F7F7] text-xs font-bold uppercase text-[#595959]">
                  <tr>
                    <th className="p-3">Evento</th>
                    <th className="p-3">Fecha</th>
                    <th className="p-3">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {historial.map((e) => (
                    <tr key={e.id} className="border-t border-[#CCCCCC]/50">
                      <td className="p-3">
                        <p className="font-bold text-[#262626]">{e.nombre}</p>
                        {e.lugar && (
                          <p className="text-xs text-[#595959]">
                            {e.lugar}
                            {e.horaInicio ? ` · ${e.horaInicio}` : ''}
                          </p>
                        )}
                      </td>
                      <td className="p-3 text-xs text-[#595959]">
                        {formatoFecha(e.fecha)}
                      </td>
                      <td className="p-3">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${CLASE_ESTADO[e.estado]}`}
                        >
                          {ETIQUETA_ESTADO[e.estado]}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {historial.length === 0 && (
                    <tr>
                      <td colSpan={3} className="p-4 text-[#595959]">
                        Aún no hay eventos registrados.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Sección 2: Mis Asignaciones de Staff */}
        <div className="space-y-4">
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
        </div>
      </section>
    );
  }

  // Vista ADMIN: 2 secciones claras (Crear Eventos + Control de Asistencia y QR)
  const eventos = await db.evento.findMany({
    orderBy: { fecha: 'desc' },
    include: {
      _count: { select: { escaneos: true, asignaciones: true } },
    },
  });

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
          <span>Eventos y Asistencia QR</span>
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Cada evento creado habilita automáticamente su espacio de escaneo QR (INICIO /
          FIN), reporte en vivo y exportación a Excel.
        </p>
      </div>

      {/* Sección 1: Crear y Gestionar Eventos */}
      <FormEvento />

      {/* Sección 2: Control de Asistencia y QR */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#262626] flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#A3161A]" />
            <span>Control de Asistencia y QR ({eventos.length})</span>
          </h2>
        </div>

        {eventos.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center text-sm text-[#595959] shadow-sm border border-[#CCCCCC]/70">
            Aún no hay eventos. Crea el primero con el formulario superior.
          </div>
        ) : (
          <div className="space-y-3">
            {eventos.map((e) => (
              <article
                key={e.id}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-extrabold text-[#262626]">
                      {e.nombre}
                    </h3>
                    <span className="rounded-full bg-[#F7F7F7] border border-[#CCCCCC]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#595959]">
                      {e._count.escaneos} escaneos QR
                    </span>
                  </div>
                  <p className="text-xs text-[#595959] flex flex-wrap items-center gap-2">
                    <span>
                      {e.fecha.toLocaleDateString('es-CO', {
                        dateStyle: 'medium',
                        timeZone: 'America/Bogota',
                      })}
                      {e.horaInicio ? ` · ${e.horaInicio}` : ''}
                    </span>
                    {e.lugar && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-[#A3161A]" />
                        {e.lugar}
                      </span>
                    )}
                  </p>
                  {e.notas && (
                    <p className="text-xs text-[#595959] italic">{e.notas}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                  <Link
                    href={`/dashboard/eventos/${e.id}/escanear`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-2 text-white hover:bg-[#7A1013]"
                  >
                    <ScanLine className="h-4 w-4" />
                    <span>Escanear QR</span>
                  </Link>
                  <Link
                    href={`/dashboard/eventos/${e.id}`}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 py-2 text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                  >
                    <ClipboardList className="h-4 w-4" />
                    <span>Ver Reporte</span>
                  </Link>
                  <a
                    href={`/dashboard/eventos/${e.id}/exportar`}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-3 py-2 text-white hover:opacity-90"
                  >
                    <Download className="h-4 w-4" />
                    <span>Excel</span>
                  </a>
                  <BotonEliminar id={e.id} nombre={e.nombre} />
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

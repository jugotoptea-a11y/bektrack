import Link from 'next/link';
import { redirect } from 'next/navigation';
import {
  CalendarCheck2,
  ClipboardList,
  Download,
  MapPin,
  QrCode,
  RotateCcw,
  ScanLine,
  Users,
} from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { filtroPeriodoPrisma, resolverPeriodoConsulta } from '@/lib/periodo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import {
  fechaYmdBogota,
  historialBecario,
  itemsCalendarioAdmin,
  itemsCalendarioBecario,
  itemsCalendarioDependencia,
} from '@/modules/asistencia/queries';
import { reactivarEvento } from '@/modules/asistencia/actions';
import {
  ETIQUETA_ESTADO,
  formatoFecha,
  type EstadoAsistencia,
} from '@/modules/asistencia/resumen';
import { MiQr } from '@/modules/asistencia/components/MiQr';
import { BotonEliminar } from '@/modules/asistencia/components/BotonEliminar';
import { CalendarioEventos } from './CalendarioEventos';
import { FormEvento } from './FormEvento';
import { BotonEditarEvento } from './BotonEditarEvento';
import { VistaEventosBecario } from './VistaEventosBecario';

export const dynamic = 'force-dynamic';

const CLASE_ESTADO: Record<EstadoAsistencia, string> = {
  COMPLETA: 'bg-[#078930]/15 text-[#078930]',
  PARCIAL: 'bg-[#FCD116]/30 text-[#595959]',
  AUSENTE: 'bg-[#A3161A]/15 text-[#A3161A]',
};

export default async function EventosPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; proyecto?: string }>;
}) {
  const usuario = await requireModule('eventos');
  const { periodo: codigoSolicitado, proyecto } = await searchParams;
  if (usuario.rol === 'DEPENDENCIA') {
    const { visibles: visDep, seleccionado: selDep } =
      await resolverPeriodoConsulta('DEPENDENCIA', codigoSolicitado);
    const items = await itemsCalendarioDependencia(
      usuario.id,
      selDep?.id ?? null,
    );
    return (
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#262626]">
              Calendario de Staff
            </h1>
            <p className="text-sm text-[#595959]">
              Consulta las jornadas aprobadas de tu dependencia.
            </p>
          </div>
          <SelectorPeriodoBarra
            rutaBase="/dashboard/eventos"
            visibles={visDep}
            seleccionadoId={selDep?.id}
          />
        </div>
        <CalendarioEventos items={items} esAdmin={false} esDependencia />
      </section>
    );
  }
  if (usuario.rol !== 'ADMIN' && usuario.rol !== 'BECARIO') redirect('/dashboard');
  const filtrarProyecto = (items: Awaited<ReturnType<typeof itemsCalendarioAdmin>>) =>
    proyecto ? items.filter((i) => i.tipo === 'PROYECTO' && i.proyectoId === proyecto) : items;
  const avisoProyecto = proyecto && <div className="flex items-center gap-3 rounded-lg bg-white p-3 text-sm">
    <span>Calendario filtrado por proyecto</span>
    <Link href="/dashboard/eventos" className="font-bold text-[#A3161A]">Quitar filtro</Link>
  </div>;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);
  const periodoId = seleccionado?.id ?? null;

  if (usuario.rol === 'BECARIO') {
    const [becario, historial, itemsCalendario] = await Promise.all([
      db.becario.findUnique({
        where: { usuarioId: usuario.id },
        select: { id: true, documento: true },
      }),
      historialBecario(usuario.id, periodoId),
      itemsCalendarioBecario(usuario.id, periodoId),
    ]);

    return (
      <section className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
              <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
              <span>Reuniones, Eventos y QR</span>
            </h1>
            <p className="mt-1 text-sm text-[#595959]">
              Consulta tu calendario de reuniones y apoyos Staff aprobados, o revisa tu
              código QR e historial de asistencia
              {seleccionado ? ` (${seleccionado.codigo})` : ''}.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <SelectorPeriodoBarra
              rutaBase="/dashboard/eventos"
              visibles={visibles}
              seleccionadoId={seleccionado?.id}
            />
            <Link
              href={
                seleccionado
                  ? `/dashboard/apoyos-staff?periodo=${encodeURIComponent(seleccionado.codigo)}`
                  : '/dashboard/apoyos-staff'
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] bg-white px-3.5 py-2 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white transition-colors"
            >
              <CalendarCheck2 className="h-4 w-4" />
              <span>Ver mis Apoyos Staff</span>
            </Link>
          </div>
        </div>

        <VistaEventosBecario
          cantidadHistorial={historial.length}
          calendario={
            <div className="space-y-3">
              {avisoProyecto}
              <CalendarioEventos items={filtrarProyecto(itemsCalendario)} esAdmin={false} />
            </div>
          }
          historial={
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
                  <span>Historial de asistencia a reuniones ({historial.length})</span>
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
                            <p
                              className={`font-bold ${
                                e.estadoEvento === 'CANCELADA'
                                  ? 'line-through text-[#595959]'
                                  : 'text-[#262626]'
                              }`}
                            >
                              {e.nombre}
                            </p>
                            {e.lugar && (
                              <p className="text-xs text-[#595959]">
                                {e.lugar}
                                {e.horaInicio ? ` · ${e.horaInicio}` : ''}
                                {e.horaFin ? ` - ${e.horaFin}` : ''}
                              </p>
                            )}
                          </td>
                          <td className="p-3 text-xs text-[#595959]">
                            {formatoFecha(e.fecha)}
                          </td>
                          <td className="p-3">
                            {e.estadoEvento === 'CANCELADA' ? (
                              <span className="inline-block rounded-full bg-[#EAEAEA] px-2.5 py-0.5 text-xs font-bold text-[#595959]">
                                Cancelada
                              </span>
                            ) : (
                              <span
                                className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${CLASE_ESTADO[e.estado]}`}
                              >
                                {ETIQUETA_ESTADO[e.estado]}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                      {historial.length === 0 && (
                        <tr>
                          <td colSpan={3} className="p-4 text-[#595959]">
                            Aún no hay reuniones registradas para ti.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          }
        />
      </section>
    );
  }

  // Vista Directiva OP-A: Calendario + Crear Reuniones + Control de Asistencia y QR
  const [eventos, itemsCalendario, becariosActivos] = await Promise.all([
    db.evento.findMany({
      where: wherePeriodo,
      orderBy: { fecha: 'desc' },
      include: {
        _count: { select: { escaneos: true, convocados: true } },
      },
    }),
    itemsCalendarioAdmin(periodoId),
    db.becario.findMany({
      where: { usuario: { activo: true } },
      orderBy: { usuario: { nombre: 'asc' } },
      select: {
        id: true,
        documento: true,
        promocion: true,
        programa: true,
        municipio: true,
        usuario: { select: { nombre: true } },
      },
    }),
  ]);

  const opcionesConvocatoria = {
    promociones: Array.from(
      new Set(becariosActivos.map((b) => b.promocion).filter((v): v is string => Boolean(v))),
    ).sort(),
    programas: Array.from(
      new Set(becariosActivos.map((b) => b.programa).filter(Boolean)),
    ).sort(),
    municipios: Array.from(
      new Set(becariosActivos.map((b) => b.municipio).filter((v): v is string => Boolean(v))),
    ).sort(),
    becarios: becariosActivos.map((b) => ({
      id: b.id,
      nombre: b.usuario.nombre,
      documento: b.documento,
      programa: b.programa,
    })),
  };

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <CalendarCheck2 className="h-7 w-7 text-[#A3161A]" />
            <span>Reuniones, Eventos y QR</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Gestiona reuniones con convocatoria congelada, visualiza el calendario junto
            con las jornadas de Apoyo Staff aprobadas y controla la asistencia QR.
          </p>
        </div>
        <SelectorPeriodoBarra
          rutaBase="/dashboard/eventos"
          visibles={visibles}
          seleccionadoId={seleccionado?.id}
        />
      </div>

      {/* Jerarquía ADMIN: 1. Crear → 2. Calendario → 3. Reuniones activas */}
      <FormEvento opciones={opcionesConvocatoria} />

      {avisoProyecto}
      <CalendarioEventos
        items={filtrarProyecto(itemsCalendario)}
        esAdmin
        opcionesConvocatoria={opcionesConvocatoria}
      />

      {/* Sección 3: Reuniones activas y Control de Asistencia QR */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#262626] flex items-center gap-2">
            <QrCode className="h-5 w-5 text-[#A3161A]" />
            <span>Reuniones activas y control QR ({eventos.length})</span>
          </h2>
        </div>

        {eventos.length === 0 ? (
          <div className="rounded-xl bg-white p-8 text-center text-sm text-[#595959] shadow-sm border border-[#CCCCCC]/70">
            Aún no hay reuniones. Crea la primera con el formulario superior.
          </div>
        ) : (
          <div className="space-y-3">
            {eventos.map((e) => (
              <article
                key={e.id}
                className={`flex flex-wrap items-center justify-between gap-4 rounded-xl bg-white p-5 shadow-sm border ${
                  e.estado === 'CANCELADA'
                    ? 'border-[#CCCCCC] opacity-80'
                    : 'border-[#CCCCCC]/70'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3
                      className={`text-base font-extrabold ${
                        e.estado === 'CANCELADA'
                          ? 'line-through text-[#595959]'
                          : 'text-[#262626]'
                      }`}
                    >
                      {e.nombre}
                    </h3>
                    {e.estado === 'CANCELADA' && (
                      <span className="rounded-full bg-[#EAEAEA] px-2.5 py-0.5 text-[11px] font-bold text-[#595959]">
                        CANCELADA
                      </span>
                    )}
                    <span className="rounded-full bg-[#F7F7F7] border border-[#CCCCCC]/70 px-2.5 py-0.5 text-[11px] font-bold text-[#595959]">
                      {e._count.escaneos} escaneos QR
                    </span>
                    {e.criterioConvocatoria && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#A3161A]/10 px-2.5 py-0.5 text-[11px] font-bold text-[#A3161A]">
                        <Users className="h-3 w-3" />
                        {e.criterioConvocatoria}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#595959] flex flex-wrap items-center gap-2">
                    <span>
                      {e.fecha.toLocaleDateString('es-CO', {
                        dateStyle: 'medium',
                        timeZone: 'America/Bogota',
                      })}
                      {e.horaInicio ? ` · ${e.horaInicio}` : ''}
                      {e.horaFin ? ` - ${e.horaFin}` : ''}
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
                  {e.estado === 'ACTIVA' ? (
                    <Link
                      href={`/dashboard/eventos/${e.id}/escanear`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-2 text-white hover:bg-[#7A1013]"
                    >
                      <ScanLine className="h-4 w-4" />
                      <span>Escanear QR</span>
                    </Link>
                  ) : (
                    <form action={reactivarEvento.bind(null, e.id)}>
                      <button className="inline-flex items-center gap-1.5 rounded-lg border border-[#078930] bg-white px-3 py-2 text-[#078930] hover:bg-[#078930] hover:text-white cursor-pointer">
                        <RotateCcw className="h-4 w-4" />
                        <span>Reactivar</span>
                      </button>
                    </form>
                  )}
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
                  <BotonEditarEvento
                    evento={{
                      id: e.id,
                      tipo: 'EVENTO',
                      titulo: e.nombre,
                      fechaIso: fechaYmdBogota(e.fecha),
                      horaInicio: e.horaInicio,
                      horaFin: e.horaFin,
                      lugar: e.lugar,
                      notas: e.notas,
                      estado: e.estado,
                      criterioConvocatoria: e.criterioConvocatoria,
                    }}
                    opciones={opcionesConvocatoria}
                  />
                  {e.estado === 'ACTIVA' && (
                    <BotonEliminar
                      id={e.id}
                      nombre={e.nombre}
                      tieneEscaneos={e._count.escaneos > 0}
                    />
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

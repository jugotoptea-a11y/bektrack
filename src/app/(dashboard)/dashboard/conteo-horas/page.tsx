import Link from 'next/link';
import {
  CalendarCheck2,
  CheckCircle2,
  Clock,
  QrCode,
} from 'lucide-react';
import { requireModule } from '@/lib/guards';
import { resumenHorasListado } from '@/modules/horas/queries';
import { BarraProgreso } from '@/components/ui/BarraProgreso';

export default async function ConteoHorasPage() {
  const usuario = await requireModule('conteoHoras');
  const esBecario = usuario.rol === 'BECARIO';

  const resumenes = await resumenHorasListado(esBecario ? usuario.id : undefined);

  if (esBecario) {
    const mio = resumenes[0];
    return (
      <section className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <Clock className="h-7 w-7 text-[#A3161A]" />
            <span>Mi progreso de horas sociales</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Seguimiento personal de tus horas de servicio social registradas y cantidad de
            apoyos Staff realizados.
          </p>
        </div>

        {!mio ? (
          <div className="rounded-xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 text-sm text-[#595959]">
            Tu cuenta aún no tiene ficha de becario asociada.
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-[#262626]">
                  {mio.becario.usuario.nombre}
                </h2>
                <p className="text-xs text-[#595959]">
                  Doc: <strong className="font-mono">{mio.becario.documento}</strong> ·{' '}
                  {mio.becario.programa || 'Sin programa registrado'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-extrabold text-[#A3161A]">
                  {mio.porcentaje}%
                </p>
                <p className="text-xs font-bold text-[#595959]">
                  {mio.total} / {mio.requeridas} horas sociales
                </p>
              </div>
            </div>

            <BarraProgreso porcentaje={mio.porcentaje} />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#078930]/5 border border-[#078930]/25 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#078930] flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Horas de Servicio Social
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#262626]">
                  {mio.horasRegistro} h
                </p>
                <p className="text-xs text-[#595959]">
                  Faltan {Math.max(0, mio.requeridas - mio.total)} h para tu meta
                </p>
              </div>

              <div className="rounded-xl bg-[#A3161A]/5 border border-[#A3161A]/25 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#A3161A] flex items-center gap-1.5">
                  <CalendarCheck2 className="h-4 w-4" />
                  Apoyos Staff realizados
                </p>
                <p className="mt-1 text-2xl font-extrabold text-[#262626]">
                  {mio.cantidadStaff}
                </p>
                <p className="text-xs text-[#595959]">
                  Jornadas de apoyo Staff asignadas
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pt-2 border-t border-[#CCCCCC]/60">
              <Link
                href="/dashboard/eventos"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7A1013]"
              >
                <QrCode className="h-4 w-4" />
                Ver mi QR de asistencia
              </Link>
              <Link
                href="/dashboard/apoyos-staff"
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] px-3.5 py-2 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white"
              >
                <CalendarCheck2 className="h-4 w-4" />
                Ver mis Apoyos Staff
              </Link>
            </div>
          </div>
        )}
      </section>
    );
  }

  // Vista Directiva OP-A: tabla institucional consolidada
  return (
    <section className="space-y-4">
      <div>
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <Clock className="h-7 w-7 text-[#A3161A]" />
          <span>Conteo consolidado de horas · Directiva OP-A</span>
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Avance de horas de servicio social registradas por becario y cantidad de apoyos
          Staff asignados.
        </p>
      </div>

      {resumenes.length === 0 ? (
        <div className="rounded-xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 text-sm text-[#595959]">
          No hay becarios registrados aún.
        </div>
      ) : (
        <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70 text-xs font-bold uppercase text-[#595959]">
              <tr>
                <th className="p-3.5">Becario</th>
                <th className="p-3.5">Programa</th>
                <th className="p-3.5 min-w-[200px]">Avance Servicio Social</th>
                <th className="p-3.5 text-center">Apoyos Staff</th>
              </tr>
            </thead>
            <tbody>
              {resumenes.map((r) => (
                <tr
                  key={r.becario.id}
                  className="border-t border-[#CCCCCC]/50 hover:bg-[#F7F7F7]/50"
                >
                  <td className="p-3.5">
                    <Link
                      href={`/dashboard/crm/${r.becario.id}`}
                      className="font-bold text-[#262626] hover:text-[#A3161A]"
                    >
                      {r.becario.usuario.nombre}
                    </Link>
                    <p className="text-xs font-mono text-[#595959]">
                      Doc: {r.becario.documento}
                    </p>
                  </td>
                  <td className="p-3.5 text-xs text-[#595959]">
                    {r.becario.programa || 'Sin programa registrado'}
                  </td>
                  <td className="p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-[#078930]">{r.horasRegistro} h</span>
                      <span className="text-[#595959]">
                        Meta: {r.requeridas} h ({r.porcentaje}%)
                      </span>
                    </div>
                    <BarraProgreso porcentaje={r.porcentaje} />
                  </td>
                  <td className="p-3.5 text-center">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#A3161A]/10 px-3 py-1 text-xs font-extrabold text-[#A3161A]">
                      <CalendarCheck2 className="h-3.5 w-3.5" />
                      {r.cantidadStaff}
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

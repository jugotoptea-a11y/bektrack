import { FilePlus2, PlusCircle, Star, Trash2 } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { filtroPeriodoPrisma, resolverPeriodoConsulta } from '@/lib/periodo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { eliminarRegistroHoras } from '@/modules/horas/actions';
import { FormRegistro } from './FormRegistro';

export default async function RegistroHorasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const usuario = await requireModule('registroHoras');
  const esAdmin = usuario.rol === 'ADMIN';
  const { periodo: codigoSolicitado } = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [registros, dependencias, asignacionesDep, becariosActivos] =
    await Promise.all([
      db.registroHoras.findMany({
        where: esAdmin
          ? { estado: { not: 'RECHAZADO' }, ...wherePeriodo }
          : {
              dependencia: { usuarioId: usuario.id },
              estado: { not: 'RECHAZADO' },
              ...wherePeriodo,
            },
        select: {
          id: true,
          fecha: true,
          horas: true,
          actividad: true,
          diasSemana: true,
          responsable: true,
          calificacion: true,
          comentario: true,
          becario: {
            select: {
              documento: true,
              usuario: { select: { nombre: true } },
            },
          },
          dependencia: { select: { nombre: true, responsable: true } },
        },
        orderBy: { creadoEn: 'desc' },
      }),
      esAdmin
        ? db.dependencia.findMany({
            where: { activa: true },
            orderBy: { nombre: 'asc' },
          })
        : Promise.resolve(undefined),
      !esAdmin
        ? db.asignacionDependencia.findMany({
            where: { dependencia: { usuarioId: usuario.id, activa: true } },
            select: {
              becario: {
                select: {
                  id: true,
                  documento: true,
                  programa: true,
                  usuario: { select: { nombre: true } },
                },
              },
            },
            orderBy: { becario: { usuario: { nombre: 'asc' } } },
          })
        : Promise.resolve(undefined),
      esAdmin
        ? db.becario.findMany({
            where: { usuario: { activo: true } },
            select: {
              id: true,
              documento: true,
              programa: true,
              usuario: { select: { nombre: true } },
            },
            orderBy: { usuario: { nombre: 'asc' } },
          })
        : Promise.resolve(undefined),
    ]);

  const becariosSeleccionables = esAdmin
    ? (becariosActivos ?? []).map((b) => ({
        id: b.id,
        documento: b.documento,
        nombre: b.usuario.nombre,
        programa: b.programa,
      }))
    : (asignacionesDep ?? []).map((a) => ({
        id: a.becario.id,
        documento: a.becario.documento,
        nombre: a.becario.usuario.nombre,
        programa: a.becario.programa,
      }));

  const tablaRegistros = (
    <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70 text-xs font-bold uppercase text-[#595959]">
          <tr>
            <th className="p-3.5">Becario</th>
            {esAdmin && <th className="p-3.5">Dependencia</th>}
            <th className="p-3.5">Fecha</th>
            <th className="p-3.5">Actividad y Días</th>
            <th className="p-3.5">Valoración</th>
            <th className="p-3.5">Horas</th>
            {esAdmin && <th className="p-3.5 text-right">Acción</th>}
          </tr>
        </thead>
        <tbody>
          {registros.map((r) => (
            <tr
              key={r.id}
              className="border-t border-[#CCCCCC]/50 hover:bg-[#F7F7F7]/50"
            >
              <td className="p-3.5">
                <p className="font-bold text-[#262626]">
                  {r.becario.usuario.nombre}
                </p>
                <p className="text-xs text-[#595959]">Doc: {r.becario.documento}</p>
              </td>
              {esAdmin && (
                <td className="p-3.5">
                  <p className="font-medium text-[#262626]">{r.dependencia.nombre}</p>
                  <p className="text-[11px] text-[#595959]">
                    Resp: {r.responsable || r.dependencia.responsable}
                  </p>
                </td>
              )}
              <td className="p-3.5 text-xs text-[#595959] whitespace-nowrap">
                {r.fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}
              </td>
              <td className="p-3.5 text-xs text-[#595959] max-w-xs space-y-1">
                <p className="text-[#262626]">{r.actividad}</p>
                {r.diasSemana && (
                  <p className="text-[11px] font-semibold text-[#A3161A]">
                    Días: {r.diasSemana}
                  </p>
                )}
                {!esAdmin && r.responsable && (
                  <p className="text-[11px] text-[#595959]">
                    Resp: {r.responsable}
                  </p>
                )}
              </td>
              <td className="p-3.5 text-xs max-w-xs space-y-1">
                {r.calificacion ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#FCD116]/30 px-2 py-0.5 text-[11px] font-extrabold text-[#262626]">
                    <Star className="h-3 w-3 text-[#C9A227] fill-[#C9A227]" />
                    {r.calificacion} / 5
                  </span>
                ) : (
                  <span className="text-[#A5A5A5]">Sin calificar</span>
                )}
                {r.comentario && (
                  <p className="text-[11px] text-[#595959] italic">{r.comentario}</p>
                )}
              </td>
              <td className="p-3.5 font-bold text-[#078930] whitespace-nowrap">
                {Number(r.horas)} h
              </td>
              {esAdmin && (
                <td className="p-3.5 text-right whitespace-nowrap">
                  <form action={eliminarRegistroHoras.bind(null, r.id)}>
                    <button
                      type="submit"
                      title="Eliminar registro"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-2.5 py-1 text-xs font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </form>
                </td>
              )}
            </tr>
          ))}
          {registros.length === 0 && (
            <tr>
              <td
                colSpan={esAdmin ? 7 : 5}
                className="p-6 text-center text-sm text-[#595959]"
              >
                Aún no hay horas registradas.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <FilePlus2 className="h-7 w-7 text-[#A3161A]" />
            <span>
              {esAdmin
                ? 'Historial de horas sociales · Directiva OP-A'
                : 'Registro de horas sociales'}
            </span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            {esAdmin
              ? 'Consulta las horas registradas por las dependencias (y registra las asignaciones propias de OP-A). Se suman directamente sin aprobación.'
              : 'Registra las horas sociales cumplidas por los becarios asignados a tu dependencia (máximo 500 h por registro), junto con días, responsable y valoración.'}
          </p>
        </div>
        <SelectorPeriodoBarra
          rutaBase="/dashboard/registro-horas"
          visibles={visibles}
          seleccionadoId={seleccionado?.id}
        />
      </div>

      {!esAdmin ? (
        <>
          <FormRegistro becarios={becariosSeleccionables} esAdmin={false} />
          {tablaRegistros}
        </>
      ) : (
        <>
          <details className="rounded-xl border border-[#CCCCCC]/80 bg-white p-4 shadow-sm">
            <summary className="cursor-pointer text-xs font-bold text-[#A3161A] inline-flex items-center gap-1.5 hover:underline">
              <PlusCircle className="h-4 w-4" />
              <span>Registrar horas manualmente (OP-A o en nombre de una dependencia)</span>
            </summary>
            <div className="mt-4">
              <FormRegistro
                dependencias={dependencias}
                becarios={becariosSeleccionables}
                esAdmin
              />
            </div>
          </details>
          {tablaRegistros}
        </>
      )}
    </section>
  );
}

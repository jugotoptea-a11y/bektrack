import { FilePlus2, PlusCircle, Trash2 } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { eliminarRegistroHoras } from '@/modules/horas/actions';
import { FormRegistro } from './FormRegistro';

export default async function RegistroHorasPage() {
  const usuario = await requireModule('registroHoras');
  const esAdmin = usuario.rol === 'ADMIN';

  const [registros, dependencias, asignacionesDep, becariosActivos] =
    await Promise.all([
      db.registroHoras.findMany({
        where: esAdmin
          ? { estado: { not: 'RECHAZADO' } }
          : {
              dependencia: { usuarioId: usuario.id },
              estado: { not: 'RECHAZADO' },
            },
        select: {
          id: true,
          fecha: true,
          horas: true,
          actividad: true,
          becario: {
            select: {
              documento: true,
              usuario: { select: { nombre: true } },
            },
          },
          dependencia: { select: { nombre: true } },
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
            <th className="p-3.5">Actividad</th>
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
              {esAdmin && <td className="p-3.5 font-medium">{r.dependencia.nombre}</td>}
              <td className="p-3.5 text-[#595959]">
                {r.fecha.toLocaleDateString('es-CO')}
              </td>
              <td className="p-3.5 text-xs text-[#595959] max-w-xs">
                {r.actividad}
              </td>
              <td className="p-3.5 font-bold text-[#078930]">{Number(r.horas)} h</td>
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
                colSpan={esAdmin ? 6 : 4}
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
            ? 'Consulta todas las horas registradas por las dependencias (se suman directamente al avance del becario, sin requerir aprobación).'
            : 'Registra las horas sociales cumplidas por los becarios asignados a tu dependencia. Se acreditan de inmediato y sin límite fijo por registro.'}
        </p>
      </div>

      {/* Vista personalizada por rol */}
      {!esAdmin ? (
        <>
          <FormRegistro
            becarios={becariosSeleccionables}
            esAdmin={false}
          />
          {tablaRegistros}
        </>
      ) : (
        <>
          <details className="rounded-xl border border-[#CCCCCC]/80 bg-white p-4 shadow-sm">
            <summary className="cursor-pointer text-xs font-bold text-[#A3161A] inline-flex items-center gap-1.5 hover:underline">
              <PlusCircle className="h-4 w-4" />
              <span>Registrar horas manualmente en nombre de una dependencia</span>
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

'use client';
import { useActionState } from 'react';
import { registrarHoras } from '@/modules/horas/actions';

type BecarioOpcion = {
  id: string;
  documento: string;
  nombre: string;
  programa: string;
};

type Props = {
  dependencias?: { id: string; nombre: string }[]; // solo para el admin
  becarios: BecarioOpcion[];
  esAdmin: boolean;
};

export function FormRegistro({ dependencias, becarios, esAdmin }: Props) {
  const [mensaje, accion, cargando] = useActionState(registrarHoras, undefined);
  const sinBecarios = becarios.length === 0;
  const sinDependencias = esAdmin && (!dependencias || dependencias.length === 0);
  const deshabilitado = sinBecarios || sinDependencias;

  return (
    <form
      action={accion}
      className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-2"
    >
      <div className="md:col-span-2">
        <h2 className="text-base font-bold text-[#262626]">
          Registrar nuevas horas sociales
        </h2>
        <p className="text-xs text-[#595959]">
          {esAdmin
            ? 'Selecciona el becario activo, la dependencia, la fecha, las horas (0.5 a 12) y la actividad realizada.'
            : 'Selecciona el becario asignado a tu dependencia, fecha, horas (0.5 a 12) y actividad realizada.'}
        </p>
      </div>

      <select
        name="documento"
        required
        disabled={sinBecarios}
        defaultValue=""
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm bg-white focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7] disabled:text-[#595959]"
      >
        <option value="" disabled>
          {sinBecarios
            ? esAdmin
              ? 'No hay becarios activos registrados'
              : 'No tienes becarios asignados aún'
            : esAdmin
              ? 'Selecciona un becario activo...'
              : 'Selecciona un becario asignado...'}
        </option>
        {becarios.map((b) => (
          <option key={b.id} value={b.documento}>
            {b.nombre} — Doc: {b.documento}
            {b.programa ? ` (${b.programa})` : ''}
          </option>
        ))}
      </select>

      <input
        name="fecha"
        type="date"
        required
        disabled={deshabilitado}
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
      />
      <input
        name="horas"
        type="number"
        step="0.5"
        min="0.5"
        max="12"
        placeholder="Horas"
        required
        disabled={deshabilitado}
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
      />
      {dependencias && (
        <select
          name="dependenciaId"
          required
          disabled={sinDependencias}
          className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm bg-white focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
        >
          {dependencias.length === 0 ? (
            <option value="">No hay dependencias activas</option>
          ) : (
            dependencias.map((d) => (
              <option key={d.id} value={d.id}>
                {d.nombre}
              </option>
            ))
          )}
        </select>
      )}
      <textarea
        name="actividad"
        placeholder="Actividad realizada"
        required
        disabled={deshabilitado}
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-2 focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
      />
      {sinBecarios && !esAdmin && (
        <p className="text-xs font-medium text-[#A3161A] md:col-span-2">
          Aún no tienes estudiantes asignados por el administrador para el servicio social.
        </p>
      )}
      {sinDependencias && (
        <p className="text-xs font-medium text-[#A3161A] md:col-span-2">
          Crea primero al menos una dependencia activa en el módulo Dependencias.
        </p>
      )}
      <button
        disabled={cargando || deshabilitado}
        className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] transition-colors md:col-span-2 cursor-pointer disabled:opacity-50"
      >
        {cargando ? 'Registrando...' : 'Registrar horas'}
      </button>
      {mensaje && (
        <p
          className={`text-sm font-medium md:col-span-2 ${
            mensaje.includes('guardado') ? 'text-[#078930]' : 'text-[#A3161A]'
          }`}
        >
          {mensaje}
        </p>
      )}
    </form>
  );
}

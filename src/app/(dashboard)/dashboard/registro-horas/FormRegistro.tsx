'use client';
import { useActionState, useMemo, useState } from 'react';
import { registrarHoras } from '@/modules/horas/actions';
import { SelectorBecario } from '@/components/ui/SelectorBecario';
import { SelectorSimple } from '@/components/ui/SelectorSimple';

type BecarioOpcion = {
  id: string;
  documento: string;
  nombre: string;
  programa: string;
};

type Props = {
  dependencias?: { id: string; nombre: string }[]; // solo para Directiva OP-A
  becarios: BecarioOpcion[];
  esAdmin: boolean;
};

export function FormRegistro({ dependencias, becarios, esAdmin }: Props) {
  const [mensaje, accion, cargando] = useActionState(registrarHoras, undefined);
  const [documentoSel, setDocumentoSel] = useState('');
  const [dependenciaSel, setDependenciaSel] = useState(
    dependencias?.[0]?.id ?? '',
  );
  const sinBecarios = becarios.length === 0;
  const sinDependencias = esAdmin && (!dependencias || dependencias.length === 0);
  const deshabilitado = sinBecarios || sinDependencias;

  const opcionesBecario = useMemo(
    () =>
      becarios.map((b) => ({
        id: b.id,
        valor: b.documento,
        nombre: b.nombre,
        documento: b.documento,
        programa: b.programa,
      })),
    [becarios],
  );

  const opcionesDependencia = useMemo(
    () => (dependencias ?? []).map((d) => ({ value: d.id, label: d.nombre })),
    [dependencias],
  );

  return (
    <form
      action={accion}
      className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-2"
    >
      <div className="md:col-span-2">
        <h2 className="text-base font-bold text-[#262626]">
          Registrar horas sociales
        </h2>
        <p className="text-xs text-[#595959]">
          {esAdmin
            ? 'Busca y selecciona el becario, la dependencia, fecha, cantidad de horas y actividad realizada. Las horas se suman directamente sin aprobación.'
            : 'Busca y selecciona el becario asignado a tu dependencia, fecha, cantidad de horas y actividad realizada. Se suman directamente al historial del becario.'}
        </p>
      </div>

      <SelectorBecario
        name="documento"
        required
        disabled={sinBecarios}
        value={documentoSel}
        onChange={setDocumentoSel}
        opciones={opcionesBecario}
        ariaLabel="Seleccionar becario"
        placeholder={
          sinBecarios
            ? esAdmin
              ? 'No hay becarios activos registrados'
              : 'No tienes becarios asignados aún'
            : esAdmin
              ? 'Buscar y seleccionar becario activo...'
              : 'Buscar y seleccionar becario asignado...'
        }
      />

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
        step="any"
        min="0.1"
        placeholder="Cantidad de horas (ej. 4, 8.5, 20)"
        required
        disabled={deshabilitado}
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
      />
      {dependencias && (
        <SelectorSimple
          name="dependenciaId"
          required
          searchable
          disabled={sinDependencias}
          value={dependenciaSel}
          onChange={setDependenciaSel}
          opciones={opcionesDependencia}
          placeholder="Seleccionar dependencia..."
          ariaLabel="Seleccionar dependencia"
        />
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
          Aún no tienes estudiantes asignados por Directiva OP-A para el servicio social.
        </p>
      )}
      {sinDependencias && (
        <p className="text-xs font-medium text-[#A3161A] md:col-span-2">
          Crea primero al menos una dependencia activa en el módulo Dependencias.
        </p>
      )}
      <button
        disabled={cargando || deshabilitado || !documentoSel}
        className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] transition-colors md:col-span-2 cursor-pointer disabled:opacity-50"
      >
        {cargando ? 'Registrando...' : 'Registrar horas'}
      </button>
      {mensaje && (
        <p
          className={`text-sm font-medium md:col-span-2 ${
            mensaje.includes('correctamente') ? 'text-[#078930]' : 'text-[#A3161A]'
          }`}
        >
          {mensaje}
        </p>
      )}
    </form>
  );
}

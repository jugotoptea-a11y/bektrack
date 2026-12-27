'use client';
import { useActionState, useState } from 'react';
import { FileUp } from 'lucide-react';
import { radicarExcusa } from '@/modules/disciplina/actions';

export function FormExcusa({
  eventos,
  jornadasStaff = [],
  r2Listo,
}: {
  eventos: { id: string; nombre: string; fechaTexto: string }[];
  jornadasStaff?: { id: string; titulo: string; fechaTexto: string }[];
  r2Listo: boolean;
}) {
  const [mensaje, accion, cargando] = useActionState(radicarExcusa, undefined);
  const [tipoActividad, setTipoActividad] = useState<'GENERAL' | 'EVENTO' | 'STAFF'>('GENERAL');
  const [eventoId, setEventoId] = useState('');
  const [jornadaStaffId, setJornadaStaffId] = useState('');

  function cambiarTipo(nuevo: 'GENERAL' | 'EVENTO' | 'STAFF') {
    setTipoActividad(nuevo);
    if (nuevo !== 'EVENTO') setEventoId('');
    if (nuevo !== 'STAFF') setJornadaStaffId('');
  }

  return (
    <form
      action={accion}
      className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-2"
    >
      <div className="md:col-span-2">
        <h2 className="text-base font-bold text-[#262626] flex items-center gap-2">
          <FileUp className="h-5 w-5 text-[#A3161A]" />
          <span>Radicar excusa (EX) con soporte</span>
        </h2>
        <p className="text-xs text-[#595959]">
          Adjunta tu soporte privado (PDF, JPG, PNG o WEBP, máx. 3 MB). Directiva OP-A
          revisará la excusa y, si la aprueba, anulará el llamado asociado y recalculará tus
          actas de compromiso, salvo si el llamado ya está vinculado a un acta emitida vigente
          (Directiva debe revocarla primero).
        </p>
      </div>

      <label className="space-y-1 text-xs font-bold text-[#595959]">
        <span>1. Tipo de excusa</span>
        <select
          value={tipoActividad}
          onChange={(e) =>
            cambiarTipo(e.target.value as 'GENERAL' | 'EVENTO' | 'STAFF')
          }
          className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
        >
          <option value="GENERAL">General / Sin actividad específica</option>
          <option value="EVENTO">Reunión / evento convocado</option>
          {jornadasStaff.length > 0 && (
            <option value="STAFF">Jornada de Apoyo Staff</option>
          )}
        </select>
      </label>

      {tipoActividad === 'EVENTO' && (
        <label className="space-y-1 text-xs font-bold text-[#595959]">
          <span>2. Selecciona la reunión / evento</span>
          <select
            name="eventoId"
            value={eventoId}
            onChange={(e) => setEventoId(e.target.value)}
            required
            className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
          >
            <option value="">Selecciona una reunión...</option>
            {eventos.map((e) => (
              <option key={e.id} value={e.id}>
                {e.nombre} ({e.fechaTexto})
              </option>
            ))}
          </select>
        </label>
      )}

      {tipoActividad === 'STAFF' && jornadasStaff.length > 0 && (
        <label className="space-y-1 text-xs font-bold text-[#595959]">
          <span>2. Selecciona la jornada de Apoyo Staff</span>
          <select
            name="jornadaStaffId"
            value={jornadaStaffId}
            onChange={(e) => setJornadaStaffId(e.target.value)}
            required
            className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
          >
            <option value="">Selecciona una jornada...</option>
            {jornadasStaff.map((j) => (
              <option key={j.id} value={j.id}>
                {j.titulo} ({j.fechaTexto})
              </option>
            ))}
          </select>
        </label>
      )}

      <label className="space-y-1 text-xs font-bold text-[#595959]">
        <span>Archivo de soporte (obligatorio, máx. 3 MB)</span>
        <input
          name="soporte"
          type="file"
          accept=".pdf,image/jpeg,image/png,image/webp"
          required
          disabled={!r2Listo}
          className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2 text-xs text-[#262626] file:mr-3 file:rounded-md file:border-0 file:bg-[#A3161A] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-[#7A1013]"
        />
      </label>

      <textarea
        name="motivo"
        rows={3}
        required
        minLength={10}
        placeholder="Explica el motivo de la inasistencia o justificación..."
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-2 focus:border-[#A3161A] focus:outline-none"
      />

      {!r2Listo && (
        <p className="md:col-span-2 text-xs font-bold text-[#A3161A]">
          El almacenamiento de soportes (Cloudflare R2) aún no tiene variables configuradas en el servidor.
        </p>
      )}

      <button
        disabled={cargando || !r2Listo}
        className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 md:col-span-2 cursor-pointer"
      >
        {cargando ? 'Subiendo soporte y radicando...' : 'Radicar excusa'}
      </button>

      {mensaje && (
        <p
          className={`md:col-span-2 text-xs font-bold ${
            mensaje.includes('correctamente') ? 'text-[#078930]' : 'text-[#A3161A]'
          }`}
        >
          {mensaje}
        </p>
      )}
    </form>
  );
}

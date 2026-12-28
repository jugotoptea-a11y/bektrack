'use client';
import { useActionState, useEffect, useMemo, useState } from 'react';
import { Star } from 'lucide-react';
import { registrarHoras } from '@/modules/horas/actions';
import { hoyBogotaYmd } from '@/lib/fechas';
import { SelectorBecario } from '@/components/ui/SelectorBecario';
import { SelectorSimple } from '@/components/ui/SelectorSimple';

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

type BecarioOpcion = {
  id: string;
  documento: string;
  nombre: string;
  programa: string;
};

type Props = {
  dependencias?: { id: string; nombre: string; responsable?: string }[];
  becarios: BecarioOpcion[];
  esAdmin: boolean;
  enModal?: boolean;
  onExito?: () => void;
};

export function FormRegistro({
  dependencias,
  becarios,
  esAdmin,
  enModal = false,
  onExito,
}: Props) {
  const [mensaje, accion, cargando] = useActionState(registrarHoras, undefined);
  const [documentoSel, setDocumentoSel] = useState('');
  const [fecha, setFecha] = useState('');
  const [dependenciaSel, setDependenciaSel] = useState(
    dependencias?.[0]?.id ?? '',
  );
  const [diasSeleccionados, setDiasSeleccionados] = useState<string[]>([]);
  const [calificacion, setCalificacion] = useState<string>('');

  useEffect(() => {
    if (mensaje?.includes('correctamente')) {
      onExito?.();
    }
  }, [mensaje, onExito]);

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

  const toggleDia = (dia: string) => {
    setDiasSeleccionados((prev) =>
      prev.includes(dia) ? prev.filter((d) => d !== dia) : [...prev, dia],
    );
  };

  return (
    <form
      action={accion}
      className={
        enModal
          ? 'grid gap-3 p-5 md:grid-cols-2'
          : 'grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-2'
      }
    >
      <input type="hidden" name="diasSemana" value={diasSeleccionados.join(', ')} />
      <input type="hidden" name="calificacion" value={calificacion} />

      {!enModal && (
        <div className="md:col-span-2">
          <h2 className="text-base font-bold text-[#262626]">
            Registrar horas sociales
          </h2>
          <p className="text-xs text-[#595959]">
            {esAdmin
              ? 'Selecciona el becario, la dependencia, fecha, horas, días, responsable y valoración. Se suman directamente sin aprobación.'
              : 'Selecciona el becario asignado a tu dependencia, fecha, horas, días, responsable y valoración. Se acreditan de inmediato.'}
          </p>
        </div>
      )}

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

      <label className="space-y-1 text-xs font-bold text-[#595959]">
        <span>Fecha del servicio social</span>
        <div className="flex items-center gap-2">
          <input
            name="fecha"
            type="date"
            required
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            disabled={deshabilitado}
            className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
          />
          <button
            type="button"
            disabled={deshabilitado}
            onClick={() => setFecha(hoyBogotaYmd())}
            className="shrink-0 rounded-lg border border-[#CCCCCC] bg-[#F7F7F7] px-3 py-2.5 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] transition-colors cursor-pointer disabled:opacity-50"
          >
            Hoy
          </button>
        </div>
      </label>
      <label className="space-y-1 text-xs font-bold text-[#595959]">
        <span>Cantidad de horas realizadas</span>
        <input
          name="horas"
          type="number"
          step="0.1"
          min="0.1"
          max="500"
          placeholder="Ej. 4"
          required
          disabled={deshabilitado}
          className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
        />
      </label>
      {dependencias ? (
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
      ) : (
        <input
          name="responsable"
          placeholder="Responsable / supervisor directo (opcional)"
          disabled={deshabilitado}
          className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
        />
      )}

      {dependencias && (
        <input
          name="responsable"
          placeholder="Responsable / supervisor directo (opcional; usa el de la dependencia por defecto)"
          disabled={deshabilitado}
          className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-2 focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
        />
      )}

      {/* Días de la semana */}
      <div className="md:col-span-2 space-y-1.5">
        <span className="text-xs font-bold text-[#595959]">
          Días de la semana en que prestó el servicio (opcional)
        </span>
        <div className="flex flex-wrap gap-1.5">
          {DIAS.map((dia) => {
            const activo = diasSeleccionados.includes(dia);
            return (
              <button
                key={dia}
                type="button"
                disabled={deshabilitado}
                onClick={() => toggleDia(dia)}
                className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  activo
                    ? 'border-[#A3161A] bg-[#A3161A] text-white'
                    : 'border-[#CCCCCC] bg-white text-[#595959] hover:border-[#A3161A]'
                }`}
              >
                {dia}
              </button>
            );
          })}
        </div>
      </div>

      <textarea
        name="actividad"
        placeholder="Actividad realizada"
        required
        disabled={deshabilitado}
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-2 focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
      />

      {/* Calificación 1-5 y comentario */}
      <div className="space-y-1.5">
        <span className="text-xs font-bold text-[#595959] inline-flex items-center gap-1">
          <Star className="h-3.5 w-3.5 text-[#C9A227]" />
          Calificación del desempeño (1 a 5, opcional)
        </span>
        <div className="flex items-center gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => {
            const activo = calificacion === String(n);
            return (
              <button
                key={n}
                type="button"
                disabled={deshabilitado}
                onClick={() => setCalificacion(activo ? '' : String(n))}
                className={`h-8 w-8 rounded-lg border text-xs font-extrabold cursor-pointer ${
                  activo
                    ? 'border-[#C9A227] bg-[#FCD116]/30 text-[#262626]'
                    : 'border-[#CCCCCC] bg-white text-[#595959] hover:border-[#C9A227]'
                }`}
              >
                {n}
              </button>
            );
          })}
        </div>
      </div>

      <input
        name="comentario"
        placeholder="Comentario / observación cualitativa (opcional)"
        disabled={deshabilitado}
        className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none disabled:bg-[#F7F7F7]"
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

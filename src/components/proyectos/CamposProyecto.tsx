export function CamposProyecto({
  proyecto,
}: {
  proyecto?: {
    nombre: string;
    fechaInicio: Date;
    fechaFin: Date;
    objetivo: string;
    alcance: string;
    observaciones: string | null;
  };
}) {
  const fecha = (d?: Date) =>
    d?.toLocaleDateString('en-CA', {
      timeZone: 'America/Bogota',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }) ?? '';

  const input =
    'mt-1.5 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-[#262626] placeholder:text-neutral-400 transition-colors focus:border-[#A3161A] focus:outline-none focus:ring-2 focus:ring-[#A3161A]/15';

  return (
    <div className="space-y-4">
      <label className="block text-sm font-medium text-[#262626]">
        Nombre del proyecto
        <input
          className={input}
          name="nombre"
          required
          placeholder="Ej. Club de lectura universitaria"
          defaultValue={proyecto?.nombre}
        />
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block text-sm font-medium text-[#262626]">
          Fecha de inicio
          <input
            className={input}
            type="date"
            name="fechaInicio"
            required
            defaultValue={fecha(proyecto?.fechaInicio)}
          />
        </label>
        <label className="block text-sm font-medium text-[#262626]">
          Fecha de finalización
          <input
            className={input}
            type="date"
            name="fechaFin"
            required
            defaultValue={fecha(proyecto?.fechaFin)}
          />
        </label>
      </div>
      <label className="block text-sm font-medium text-[#262626]">
        Objetivo general
        <textarea
          className={input}
          rows={2}
          name="objetivo"
          required
          placeholder="Qué busca lograr el proyecto"
          defaultValue={proyecto?.objetivo}
        />
      </label>
      <label className="block text-sm font-medium text-[#262626]">
        Descripción y alcance
        <textarea
          className={input}
          rows={2}
          name="alcance"
          required
          placeholder="Entregables esperados y población beneficiaria"
          defaultValue={proyecto?.alcance}
        />
      </label>
      <label className="block text-sm font-medium text-[#262626]">
        Observaciones de Dirección
        <textarea
          className={input}
          rows={2}
          name="observaciones"
          placeholder="Notas opcionales"
          defaultValue={proyecto?.observaciones ?? ''}
        />
      </label>
    </div>
  );
}

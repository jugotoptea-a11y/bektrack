export function CamposProyecto({ proyecto }: {
  proyecto?: { nombre: string; fechaInicio: Date; fechaFin: Date; objetivo: string; alcance: string; observaciones: string | null };
}) {
  const fecha = (d?: Date) => d?.toLocaleDateString('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' }) ?? '';
  const clase = 'block w-full rounded-lg border border-[#CCCCCC] p-2 text-sm';
  return <>
    <label className="block text-sm font-bold">Nombre<input className={clase} name="nombre" required defaultValue={proyecto?.nombre} /></label>
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="text-sm font-bold">Inicio<input className={clase} type="date" name="fechaInicio" required defaultValue={fecha(proyecto?.fechaInicio)} /></label>
      <label className="text-sm font-bold">Fin<input className={clase} type="date" name="fechaFin" required defaultValue={fecha(proyecto?.fechaFin)} /></label>
    </div>
    <label className="block text-sm font-bold">Objetivo<textarea className={clase} name="objetivo" required defaultValue={proyecto?.objetivo} /></label>
    <label className="block text-sm font-bold">Alcance<textarea className={clase} name="alcance" required defaultValue={proyecto?.alcance} /></label>
    <label className="block text-sm font-bold">Observaciones<textarea className={clase} name="observaciones" defaultValue={proyecto?.observaciones ?? ''} /></label>
  </>;
}

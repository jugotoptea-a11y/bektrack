'use client';

import { useActionState } from 'react';
import { cerrarJornadaStaff } from '@/modules/disciplina/actions';

export function CerrarJornada({ id, becarios }: {
  id: string;
  becarios: { id: string; nombre: string }[];
}) {
  const [mensaje, action, pendiente] = useActionState(cerrarJornadaStaff, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="jornadaId" value={id} />
      <p>Marca únicamente a quienes estuvieron ausentes. Las excusas aprobadas se excluyen.</p>
      {becarios.map(b => (
        <label key={b.id} className="flex items-center gap-3">
          <input type="checkbox" name="ausentes" value={b.id} /> {b.nombre}
        </label>
      ))}
      <button disabled={pendiente} className="rounded bg-[#A3161A] px-4 py-2 text-white">
        Confirmar ausencias y emitir llamados
      </button>
      {mensaje && <p role="status">{mensaje}</p>}
    </form>
  );
}

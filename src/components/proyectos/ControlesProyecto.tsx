'use client';

import { useActionState, useState, useTransition, type ReactNode } from 'react';

export function FormularioProyecto({ action, children, titulo }: {
  action: (prev: string | undefined, datos: FormData) => Promise<string>;
  children: ReactNode;
  titulo: string;
}) {
  const [mensaje, enviar, pendiente] = useActionState(action, undefined);
  return (
    <form action={enviar} className="space-y-3 rounded-xl border border-[#CCCCCC]/70 bg-white p-4 print:hidden">
      {children}
      <button disabled={pendiente} className="rounded-lg bg-[#A3161A] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">
        {pendiente ? 'Guardando…' : titulo}
      </button>
      {mensaje && <p role="status" className="text-sm text-[#595959]">{mensaje}</p>}
    </form>
  );
}

export function OperacionProyecto({ action, titulo, pedirTexto = false }: {
  action: (texto?: string) => Promise<{ ok: boolean; mensaje: string }>;
  titulo: string;
  pedirTexto?: boolean;
}) {
  const [texto, setTexto] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [pendiente, iniciar] = useTransition();
  return (
    <div className="space-y-1 print:hidden">
      <form className="flex flex-wrap items-center gap-2" onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          try { setMensaje((await action(texto || undefined)).mensaje); }
          catch { setMensaje('No se pudo completar la operación.'); }
        });
      }}>
        {pedirTexto && <input value={texto} onChange={(e) => setTexto(e.target.value)} aria-label="Justificación u observación" placeholder="Justificación u observación" className="rounded border border-[#CCCCCC] p-2 text-sm" />}
        <button disabled={pendiente} className="rounded-lg border border-[#A3161A] px-3 py-1.5 text-xs font-bold text-[#A3161A] disabled:opacity-50">{titulo}</button>
      </form>
      {mensaje && <p role="status" className="text-xs text-[#595959]">{mensaje}</p>}
    </div>
  );
}

export function PestañasProyecto({ resumen, etapas, tareas }: { resumen: ReactNode; etapas: ReactNode; tareas: ReactNode }) {
  const [pestana, setPestana] = useState<'resumen' | 'etapas' | 'tareas'>('resumen');
  return <>
    <div className="flex flex-wrap gap-2 border-b border-[#CCCCCC] pb-2 print:hidden">
      {([['resumen', 'Resumen y Equipo'], ['etapas', 'Etapas y Evidencias'], ['tareas', 'Tareas']] as const).map(([id, nombre]) =>
        <button key={id} onClick={() => setPestana(id)} aria-pressed={pestana === id}
          className={`rounded-lg px-3 py-2 text-sm font-bold ${pestana === id ? 'bg-[#A3161A] text-white' : 'bg-[#F7F7F7] text-[#595959]'}`}>{nombre}</button>
      )}
    </div>
    <div className={pestana === 'resumen' ? '' : 'hidden print:block'}>{resumen}</div>
    <div className={pestana === 'etapas' ? '' : 'hidden print:block'}>{etapas}</div>
    <div className={pestana === 'tareas' ? '' : 'hidden print:block'}>{tareas}</div>
  </>;
}

export function ImprimirProyecto() {
  return <>
    <style media="print">{'body:has([data-proyecto-imprimir]) aside, body:has([data-proyecto-imprimir]) header.fixed { display: none !important; }'}</style>
    <button data-proyecto-imprimir onClick={() => window.print()} className="rounded-lg border border-[#A3161A] px-3 py-2 text-sm font-bold text-[#A3161A] print:hidden">Imprimir</button>
  </>;
}

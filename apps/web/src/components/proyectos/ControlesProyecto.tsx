'use client';

import { useActionState, useState, useTransition, type ReactNode } from 'react';
import { Printer } from 'lucide-react';

export function FormularioProyecto({
  action,
  children,
  titulo,
}: {
  action: (prev: string | undefined, datos: FormData) => Promise<string>;
  children: ReactNode;
  titulo: string;
}) {
  const [mensaje, enviar, pendiente] = useActionState(action, undefined);
  return (
    <form
      action={enviar}
      className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5 print:hidden"
    >
      {children}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          disabled={pendiente}
          className="rounded-lg bg-[#A3161A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#8a1216] disabled:opacity-50 cursor-pointer"
        >
          {pendiente ? 'Guardando…' : titulo}
        </button>
        {mensaje && (
          <p role="status" className="text-sm text-[#595959]">
            {mensaje}
          </p>
        )}
      </div>
    </form>
  );
}

export function OperacionProyecto({
  action,
  titulo,
  pedirTexto = false,
  variante = 'secundario',
  deshabilitado = false,
}: {
  action: (texto?: string) => Promise<{ ok: boolean; mensaje: string }>;
  titulo: string;
  pedirTexto?: boolean;
  variante?: 'primario' | 'secundario' | 'peligro' | 'sutil';
  deshabilitado?: boolean;
}) {
  const [texto, setTexto] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [pendiente, iniciar] = useTransition();

  const clasesBoton =
    variante === 'primario'
      ? 'bg-[#A3161A] text-white border-[#A3161A] hover:bg-[#8a1216]'
      : variante === 'peligro'
        ? 'bg-white text-[#A3161A] border-red-200 hover:bg-red-50'
        : variante === 'sutil'
          ? 'bg-white text-[#595959] border-neutral-200 hover:bg-neutral-50 hover:text-[#262626]'
          : 'bg-white text-[#A3161A] border-[#A3161A]/40 hover:bg-[#A3161A]/5';

  return (
    <div className="space-y-1 print:hidden">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          iniciar(async () => {
            try {
              setMensaje((await action(texto || undefined)).mensaje);
            } catch {
              setMensaje('No se pudo completar la operación.');
            }
          });
        }}
      >
        {pedirTexto && (
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            aria-label="Motivo u observación"
            placeholder="Motivo u observación"
            className="w-full sm:w-56 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-sm text-[#262626] placeholder:text-neutral-400 focus:border-[#A3161A] focus:outline-none focus:ring-2 focus:ring-[#A3161A]/15"
          />
        )}
        <button
          disabled={pendiente || deshabilitado}
          className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer whitespace-nowrap ${clasesBoton}`}
        >
          {pendiente ? 'Procesando…' : titulo}
        </button>
      </form>
      {mensaje && (
        <p role="status" className="text-xs text-[#595959]">
          {mensaje}
        </p>
      )}
    </div>
  );
}

export function PestañasProyecto({
  resumen,
  etapas,
  tareas,
  gestion,
}: {
  resumen: ReactNode;
  etapas: ReactNode;
  tareas: ReactNode;
  gestion?: ReactNode;
}) {
  const [pestana, setPestana] = useState<'resumen' | 'etapas' | 'tareas' | 'gestion'>('resumen');
  const lista = [
    ['resumen', 'Resumen y equipo'] as const,
    ['etapas', 'Etapas y evidencias'] as const,
    ['tareas', 'Tareas'] as const,
    ...(gestion ? [['gestion', 'Gestión'] as const] : []),
  ];
  return (
    <div className="space-y-5">
      <div
        role="tablist"
        aria-label="Secciones del proyecto"
        className="flex overflow-x-auto overflow-y-hidden whitespace-nowrap gap-1 shadow-[inset_0_-1px_0_0_var(--color-neutral-200)] scrollbar-subtle print:hidden"
      >
        {lista.map(([id, nombre]) => (
          <button
            key={id}
            id={`tab-proyecto-${id}`}
            role="tab"
            type="button"
            onClick={() => setPestana(id)}
            aria-selected={pestana === id}
            aria-controls={`panel-proyecto-${id}`}
            className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors cursor-pointer focus-visible:-outline-offset-2 ${
              pestana === id
                ? 'border-[#A3161A] text-[#A3161A]'
                : 'border-transparent text-[#595959] hover:text-[#262626]'
            }`}
          >
            {nombre}
          </button>
        ))}
      </div>
      <div
        id="panel-proyecto-resumen"
        role="tabpanel"
        aria-labelledby="tab-proyecto-resumen"
        className={pestana === 'resumen' ? '' : 'hidden print:block'}
      >
        {resumen}
      </div>
      <div
        id="panel-proyecto-etapas"
        role="tabpanel"
        aria-labelledby="tab-proyecto-etapas"
        className={pestana === 'etapas' ? '' : 'hidden print:block'}
      >
        {etapas}
      </div>
      <div
        id="panel-proyecto-tareas"
        role="tabpanel"
        aria-labelledby="tab-proyecto-tareas"
        className={pestana === 'tareas' ? '' : 'hidden print:block'}
      >
        {tareas}
      </div>
      {gestion && (
        <div
          id="panel-proyecto-gestion"
          role="tabpanel"
          aria-labelledby="tab-proyecto-gestion"
          className={pestana === 'gestion' ? '' : 'hidden'}
        >
          {gestion}
        </div>
      )}
    </div>
  );
}

export function ImprimirProyecto() {
  return (
    <>
      <style media="print">
        {
          'body:has([data-proyecto-imprimir]) aside, body:has([data-proyecto-imprimir]) header.fixed { display: none !important; }'
        }
      </style>
      <button
        type="button"
        data-proyecto-imprimir
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-[#262626] transition-colors hover:bg-neutral-50 cursor-pointer print:hidden"
      >
        <Printer className="h-4 w-4 text-[#595959]" />
        <span>Imprimir</span>
      </button>
    </>
  );
}

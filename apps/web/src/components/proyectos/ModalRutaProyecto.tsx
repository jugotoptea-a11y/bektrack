'use client';

import { useCallback, useEffect, useId, useRef, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { ExternalLink, X } from 'lucide-react';

export function ModalRutaProyecto({
  proyectoId,
  titulo = 'Vista rápida del proyecto',
  children,
}: {
  proyectoId?: string;
  titulo?: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tituloId = useId();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (!dlg.open) dlg.showModal();
    return () => {
      if (dlg.open) dlg.close();
    };
  }, []);

  const cerrar = useCallback(() => {
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/dashboard/proyectos');
    }
  }, [router]);

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        cerrar();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) cerrar();
      }}
      aria-labelledby={tituloId}
      className="m-auto w-[min(96vw,68rem)] max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl open:flex"
    >
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 border-b border-neutral-200 bg-white px-5 py-3">
        <span id={tituloId} className="text-sm font-bold text-[#262626] truncate">
          {titulo}
        </span>

        <div className="flex items-center gap-2 shrink-0">
          {proyectoId && (
            <a
              href={`/dashboard/proyectos/${proyectoId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#262626] transition-colors hover:border-[#A3161A] hover:text-[#A3161A] whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Abrir página completa</span>
            </a>
          )}
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1.5 text-[#595959] hover:bg-neutral-100 hover:text-[#262626] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-[#F7F7F7] p-4 sm:p-6">
        {children}
      </div>
    </dialog>
  );
}

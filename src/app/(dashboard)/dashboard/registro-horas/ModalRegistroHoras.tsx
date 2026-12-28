'use client';
import { useEffect, useRef, useState } from 'react';
import { PlusCircle, X } from 'lucide-react';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';
import { FormRegistro } from './FormRegistro';

type BecarioOpcion = {
  id: string;
  documento: string;
  nombre: string;
  programa: string;
};

export function ModalRegistroHoras({ becarios }: { becarios: BecarioOpcion[] }) {
  const [abierto, setAbierto] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (abierto) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [abierto]);

  function abrir() {
    setAviso(null);
    setAbierto(true);
  }

  function cerrar() {
    setAbierto(false);
  }

  function onExito() {
    setAbierto(false);
    setAviso({ ok: true, mensaje: 'Horas registradas correctamente.' });
    setFormKey((k) => k + 1);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-bold text-[#262626]">Registros de horas</h2>
        <button
          type="button"
          onClick={abrir}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7A1013] cursor-pointer"
        >
          <PlusCircle className="h-4 w-4" />
          Añadir horas
        </button>
      </div>

      <EstadoMensaje mensaje={aviso} variante="banner" />

      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          cerrar();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) cerrar();
        }}
        aria-labelledby="modal-registro-titulo"
        className="m-auto w-[min(92vw,34rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-5 py-3.5">
          <h3 id="modal-registro-titulo" className="text-base font-bold text-[#262626]">
            Añadir horas
          </h3>
          <button
            type="button"
            onClick={cerrar}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <FormRegistro
          key={formKey}
          becarios={becarios}
          esAdmin={false}
          enModal
          onExito={onExito}
        />
      </dialog>
    </div>
  );
}

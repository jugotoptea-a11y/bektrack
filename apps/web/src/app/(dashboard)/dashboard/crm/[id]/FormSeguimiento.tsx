'use client';

import { useActionState, useRef, useEffect } from 'react';
import { MessageSquarePlus } from 'lucide-react';
import {
  agregarSeguimiento,
  type EstadoSeguimiento,
} from '@/modules/crm/actions';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';
import { SelectorSimple } from '@/components/ui/SelectorSimple';

export function FormSeguimiento({
  becarioId,
  onSuccess,
}: {
  becarioId: string;
  onSuccess?: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  const boundAction = agregarSeguimiento.bind(null, becarioId);
  const [estado, accion, cargando] = useActionState<
    EstadoSeguimiento | undefined,
    FormData
  >(boundAction, undefined);

  useEffect(() => {
    if (estado?.ok) {
      formRef.current?.reset();
      onSuccessRef.current?.();
    }
  }, [estado]);

  return (
    <form
      ref={formRef}
      action={accion}
      className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3 h-fit"
    >
      <h2 className="text-base font-bold text-[#262626] flex items-center gap-2">
        <MessageSquarePlus className="h-4 w-4 text-[#A3161A]" />
        <span>Registrar seguimiento</span>
      </h2>
      <SelectorSimple
        name="tipo"
        defaultValue="reunión"
        ariaLabel="Tipo de seguimiento"
        opciones={[
          { value: 'llamada', label: 'Llamada' },
          { value: 'reunión', label: 'Reunión' },
          { value: 'correo', label: 'Correo' },
          { value: 'observación', label: 'Observación' },
        ]}
      />
      <textarea
        name="nota"
        aria-label="Detalle del contacto o seguimiento"
        rows={4}
        required
        minLength={3}
        disabled={cargando}
        placeholder="Detalle del contacto o seguimiento..."
        className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none disabled:bg-[#F7F7F7]"
      />
      <button
        type="submit"
        disabled={cargando}
        className="w-full rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
      >
        {cargando ? 'Guardando...' : 'Guardar seguimiento'}
      </button>
      {estado && <EstadoMensaje ok={estado.ok} mensaje={estado.mensaje} />}
    </form>
  );
}

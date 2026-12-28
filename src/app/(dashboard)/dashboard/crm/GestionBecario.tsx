'use client';

import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Power, Trash2, CheckCircle2, X } from 'lucide-react';
import {
  cambiarEstadoBecario,
  editarBecario,
  eliminarBecario,
} from '@/modules/crm/actions';

export type BecarioEditable = {
  id: string;
  nombre: string;
  email: string;
  documento: string;
  promocion: string | null;
  programa: string;
  semestre: number | null;
  municipio: string | null;
  nivelIngles: string | null;
  telefono: string | null;
  horasRequeridas: number;
  activo: boolean;
  motivoDesactivacion: string | null;
  desactivadoEn: string | null;
};

const inputCls =
  'w-full rounded-lg border border-[#CCCCCC] p-2 text-xs focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none';

export function GestionBecario({
  becario,
  compacto = false,
  redirigirAlEliminar = false,
  onSuccess,
  onEliminado,
}: {
  becario: BecarioEditable;
  compacto?: boolean;
  redirigirAlEliminar?: boolean;
  onSuccess?: () => void;
  onEliminado?: () => void;
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [pidiendoMotivo, setPidiendoMotivo] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [estadoMsg, setEstadoMsg] = useState<string | null>(null);
  const [pendiente, iniciarTransicion] = useTransition();

  const [abiertoModal, setAbiertoModal] = useState(false);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onSuccessRef = useRef(onSuccess);
  useEffect(() => {
    onSuccessRef.current = onSuccess;
  }, [onSuccess]);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (abiertoModal) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [abiertoModal]);

  const [estadoEdicion, accionEdicion, guardandoEdicion] = useActionState<
    { mensaje: string; ok: boolean; seq: number } | undefined,
    FormData
  >(async (prev, formData) => {
    const mensaje = await editarBecario(becario.id, prev?.mensaje, formData);
    return {
      mensaje,
      ok: mensaje.toLowerCase().includes('actualizado'),
      seq: (prev?.seq ?? 0) + 1,
    };
  }, undefined);

  const mensajeEdicion = estadoEdicion?.mensaje;

  useEffect(() => {
    if (estadoEdicion?.ok) {
      onSuccessRef.current?.();
    }
  }, [estadoEdicion?.ok, estadoEdicion?.seq]);

  function onConfirmarDesactivar() {
    setEstadoMsg(null);
    iniciarTransicion(async () => {
      const res = await cambiarEstadoBecario(becario.id, false, motivo);
      if (!res.ok) {
        setEstadoMsg(res.mensaje);
        return;
      }
      setPidiendoMotivo(false);
      setMotivo('');
      setEstadoMsg(res.mensaje);
      onSuccessRef.current?.();
    });
  }

  function onReactivar() {
    setEstadoMsg(null);
    iniciarTransicion(async () => {
      const res = await cambiarEstadoBecario(becario.id, true);
      setEstadoMsg(res.mensaje);
      if (res.ok) onSuccessRef.current?.();
    });
  }

  function onEliminar() {
    const confirmado = window.confirm(
      `¿Eliminar definitivamente a ${becario.nombre} (${becario.documento})? Se borrarán su cuenta, horas, seguimientos y escaneos. Esta acción no se puede deshacer.`,
    );
    if (!confirmado) return;
    setEstadoMsg(null);
    iniciarTransicion(async () => {
      const res = await eliminarBecario(becario.id);
      if (!res.ok) {
        setEstadoMsg(res.mensaje);
        return;
      }
      if (redirigirAlEliminar) {
        router.push('/dashboard/crm');
      } else {
        onEliminado?.();
      }
    });
  }

  const controles = (
    <div className="space-y-3 text-left">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            setEditando((v) => !v);
            setPidiendoMotivo(false);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
        >
          <Pencil className="h-3.5 w-3.5" />
          <span>{editando ? 'Cerrar edición' : 'Editar'}</span>
        </button>

        {becario.activo ? (
          <button
            type="button"
            disabled={pendiente}
            onClick={() => {
              setPidiendoMotivo((v) => !v);
              setEditando(false);
            }}
            className="inline-flex items-center gap-1 rounded-lg border border-[#A3161A] px-2.5 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer disabled:opacity-50"
          >
            <Power className="h-3.5 w-3.5" />
            <span>Desactivar</span>
          </button>
        ) : (
          <button
            type="button"
            disabled={pendiente}
            onClick={onReactivar}
            className="inline-flex items-center gap-1 rounded-lg bg-[#078930] px-2.5 py-1.5 text-xs font-bold text-white hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>Reactivar</span>
          </button>
        )}

        <button
          type="button"
          disabled={pendiente}
          onClick={onEliminar}
          className="inline-flex items-center gap-1 rounded-lg bg-[#A3161A]/10 px-2.5 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer disabled:opacity-50"
        >
          <Trash2 className="h-3.5 w-3.5" />
          <span>Eliminar</span>
        </button>
      </div>

      {pidiendoMotivo && becario.activo && (
        <div className="rounded-xl border border-[#A3161A]/40 bg-[#A3161A]/5 p-3 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-[#A3161A]">
              Motivo de desactivación (obligatorio)
            </label>
            <button
              type="button"
              onClick={() => setPidiendoMotivo(false)}
              aria-label="Cerrar motivo de desactivación"
              className="text-[#595959] hover:text-[#262626] cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <input
            type="text"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Ej. Retiro voluntario, finalización de periodo, inactividad..."
            className={inputCls}
          />
          <button
            type="button"
            disabled={pendiente || motivo.trim().length < 3}
            onClick={onConfirmarDesactivar}
            className="rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
          >
            {pendiente ? 'Desactivando...' : 'Confirmar desactivación'}
          </button>
        </div>
      )}

      {editando && (
        <form
          action={accionEdicion}
          className="grid gap-2.5 rounded-xl border border-[#CCCCCC]/80 bg-[#F7F7F7] p-3.5 sm:grid-cols-2"
        >
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Nombre completo
            </label>
            <input
              name="nombre"
              defaultValue={becario.nombre}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Correo institucional
            </label>
            <input
              name="email"
              type="email"
              defaultValue={becario.email}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Documento
            </label>
            <input
              name="documento"
              defaultValue={becario.documento}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Programa académico
            </label>
            <input
              name="programa"
              defaultValue={becario.programa}
              required
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Promoción
            </label>
            <input
              name="promocion"
              defaultValue={becario.promocion ?? ''}
              placeholder="Ej. 2024-1"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Semestre
            </label>
            <input
              name="semestre"
              type="number"
              min={1}
              max={12}
              defaultValue={becario.semestre ?? ''}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Municipio
            </label>
            <input
              name="municipio"
              defaultValue={becario.municipio ?? ''}
              placeholder="Ej. Barranquilla, Soledad..."
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Nivel de inglés
            </label>
            <input
              name="nivelIngles"
              defaultValue={becario.nivelIngles ?? ''}
              placeholder="Ej. A1, A2, B1, B2, C1"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Teléfono
            </label>
            <input
              name="telefono"
              defaultValue={becario.telefono ?? ''}
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Horas meta
            </label>
            <input
              name="horasRequeridas"
              type="number"
              min={1}
              max={1000}
              defaultValue={becario.horasRequeridas}
              required
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-[11px] font-bold text-[#595959] mb-0.5">
              Restablecer contraseña (opcional, dejar vacío para mantener actual)
            </label>
            <input
              name="nuevaClave"
              type="password"
              autoComplete="new-password"
              placeholder="Nueva clave (mín. 6 caracteres)"
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between gap-2">
            <button
              type="submit"
              disabled={guardandoEdicion}
              className="rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
            >
              {guardandoEdicion ? 'Guardando...' : 'Guardar cambios'}
            </button>
            {mensajeEdicion && (
              <p
                className={`text-xs font-bold ${
                  mensajeEdicion.toLowerCase().includes('actualizado')
                    ? 'text-[#078930]'
                    : 'text-[#A3161A]'
                }`}
              >
                {mensajeEdicion}
              </p>
            )}
          </div>
        </form>
      )}

      {estadoMsg && (
        <p
          className={`text-xs font-bold ${
            estadoMsg.toLowerCase().includes('reactivado') ||
            estadoMsg.toLowerCase().includes('desactivado')
              ? 'text-[#078930]'
              : 'text-[#A3161A]'
          }`}
        >
          {estadoMsg}
        </p>
      )}
    </div>
  );

  if (!compacto) {
    return (
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <h2 className="text-sm font-extrabold uppercase tracking-wider text-[#595959]">
          Administración de cuenta del becario
        </h2>
        {controles}
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAbiertoModal(true)}
        className="shrink-0 whitespace-nowrap cursor-pointer rounded-lg border border-neutral-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#262626] transition-colors hover:border-[#A3161A] hover:text-[#A3161A]"
      >
        Gestionar
      </button>

      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setAbiertoModal(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setAbiertoModal(false);
        }}
        aria-labelledby={`gestionar-becario-${becario.id}`}
        className="m-auto w-[min(92vw,30rem)] max-h-[85vh] overflow-y-auto rounded-2xl border border-neutral-200 bg-white p-0 text-left shadow-2xl"
      >
        <div className="sticky top-0 z-10 flex items-center justify-between gap-2 border-b border-neutral-200 bg-white px-4 py-3">
          <p
            id={`gestionar-becario-${becario.id}`}
            className="text-sm font-bold text-[#262626] truncate"
          >
            Gestionar · {becario.nombre}
          </p>
          <button
            type="button"
            onClick={() => setAbiertoModal(false)}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 hover:text-[#262626] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="p-4 whitespace-normal">{controles}</div>
      </dialog>
    </>
  );
}

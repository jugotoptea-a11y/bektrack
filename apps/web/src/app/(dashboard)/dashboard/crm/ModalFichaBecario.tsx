'use client';

import { useCallback, useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { ExternalLink, X } from 'lucide-react';
import {
  obtenerFichaBecario,
  type FichaBecarioData,
} from '@/modules/crm/actions';
import { FichaBecarioDetalle } from './FichaBecarioDetalle';

export function ModalFichaBecario({
  becarioId,
  becarioNombre,
  onCerrar,
  onActualizado,
}: {
  becarioId: string | null;
  becarioNombre?: string;
  onCerrar: () => void;
  onActualizado: () => void;
}) {
  const [data, setData] = useState<FichaBecarioData | null>(null);
  const [cargando, setCargando] = useState(false);
  const [recargando, setRecargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const requestIdRef = useRef(0);
  const tituloId = useId();

  const cargar = useCallback(async (id: string, silencioso = false) => {
    const reqId = ++requestIdRef.current;
    if (silencioso) {
      setRecargando(true);
    } else {
      setCargando(true);
      setData(null);
    }
    setError(null);
    try {
      const res = await obtenerFichaBecario(id);
      if (reqId !== requestIdRef.current) return;
      if (!res.ok) {
        if (!silencioso) setData(null);
        setError(res.error);
        return;
      }
      setData(res.data);
    } catch {
      if (reqId !== requestIdRef.current) return;
      if (!silencioso) setData(null);
      setError('No se pudo cargar la ficha del becario.');
    } finally {
      if (reqId === requestIdRef.current) {
        setCargando(false);
        setRecargando(false);
      }
    }
  }, []);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (becarioId) {
      if (!dlg.open) dlg.showModal();
      void cargar(becarioId, false);
    } else {
      requestIdRef.current += 1;
      if (dlg.open) dlg.close();
      setData(null);
      setError(null);
      setCargando(false);
      setRecargando(false);
    }
  }, [becarioId, cargar]);

  const handleMutacion = useCallback(() => {
    if (!becarioId) return;
    void cargar(becarioId, true);
    onActualizado();
  }, [becarioId, cargar, onActualizado]);

  const handleReintentarHitos = useCallback(() => {
    if (!becarioId) return;
    void cargar(becarioId, true);
  }, [becarioId, cargar]);

  const handleEliminado = useCallback(() => {
    onCerrar();
    onActualizado();
  }, [onCerrar, onActualizado]);

  const nombreVisible = data?.usuario.nombre ?? becarioNombre ?? 'Ficha del becario';

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault();
        onCerrar();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current) onCerrar();
      }}
      aria-labelledby={tituloId}
      className="m-auto w-[min(96vw,68rem)] max-h-[90vh] flex-col overflow-hidden rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl open:flex"
    >
      <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-white px-5 py-3.5">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <h2 id={tituloId} className="text-base sm:text-lg font-extrabold text-[#262626] truncate">
            {nombreVisible}
          </h2>
          <span className="rounded-full bg-[#A3161A] px-2.5 py-0.5 text-[10px] font-bold text-white">
            BECARIO CUC
          </span>
          {data && (
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                data.usuario.activo
                  ? 'bg-[#078930]/15 text-[#078930]'
                  : 'bg-[#595959]/15 text-[#595959]'
              }`}
            >
              {data.usuario.activo ? 'Activo' : 'Inactivo'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {becarioId && (
            <Link
              href={`/dashboard/crm/${becarioId}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 py-1.5 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] whitespace-nowrap"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Abrir ficha completa</span>
            </Link>
          )}
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1.5 text-[#595959] hover:bg-neutral-100 hover:text-[#262626] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto bg-[#F7F7F7] p-4 sm:p-6">
        {cargando && (
          <div className="rounded-xl bg-white p-8 text-center text-sm text-[#595959] border border-[#CCCCCC]/70">
            Cargando ficha completa del becario...
          </div>
        )}

        {!cargando && error && (
          <div className="rounded-xl bg-white p-6 text-center space-y-3 border border-[#A3161A]/30">
            <p className="text-sm font-medium text-[#A3161A]">{error}</p>
            {becarioId && (
              <button
                type="button"
                onClick={() => void cargar(becarioId, false)}
                className="rounded-lg bg-[#A3161A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7A1013] cursor-pointer"
              >
                Reintentar
              </button>
            )}
          </div>
        )}

        {!cargando && data && (
          <FichaBecarioDetalle
            key={data.id}
            data={data}
            modoModal
            onMutacion={handleMutacion}
            onEliminado={handleEliminado}
            onReintentarHitos={handleReintentarHitos}
            cargandoHitos={recargando}
          />
        )}
      </div>
    </dialog>
  );
}

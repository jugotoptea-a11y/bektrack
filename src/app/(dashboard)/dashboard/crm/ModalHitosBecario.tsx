'use client';
import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { Eye, X } from 'lucide-react';
import { obtenerHitosBecario, type HitoBecario } from '@/modules/crm/actions';

const ETIQUETA_TIPO_HITO: Record<HitoBecario['tipo'], string> = {
  REGISTRO: 'Registro',
  LLAMADO: 'Llamado',
  ACTA: 'Acta',
  PROYECTO: 'Proyecto',
  DEPENDENCIA: 'Dependencia',
};

export function ModalHitosBecario({
  becarioId,
  becarioNombre,
}: {
  becarioId: string;
  becarioNombre: string;
}) {
  const [abierto, setAbierto] = useState(false);
  const [hitos, setHitos] = useState<HitoBecario[] | null>(null);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const tituloId = useId();

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (abierto) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [abierto]);

  async function abrir() {
    setAbierto(true);
    setCargando(true);
    setError(null);
    try {
      const data = await obtenerHitosBecario(becarioId);
      setHitos(data);
    } catch {
      setError('No se pudieron cargar los hitos del becario.');
    } finally {
      setCargando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={abrir}
        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] whitespace-nowrap cursor-pointer"
      >
        <Eye className="h-3.5 w-3.5" />
        Ver ficha
      </button>

      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setAbierto(false);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setAbierto(false);
        }}
        aria-labelledby={tituloId}
        className="m-auto w-[min(92vw,34rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2 border-b border-neutral-200 px-5 py-3.5">
          <h3 id={tituloId} className="text-base font-bold text-[#262626]">
            Historial de {becarioNombre}
          </h3>
          <button
            type="button"
            onClick={() => setAbierto(false)}
            aria-label="Cerrar ventana"
            className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-5 space-y-3">
          {cargando && <p className="text-sm text-[#595959]">Cargando hitos...</p>}
          {error && <p className="text-sm font-medium text-[#A3161A]">{error}</p>}
          {!cargando && !error && hitos && hitos.length === 0 && (
            <p className="text-sm text-[#595959]">
              Este becario aún no tiene hitos registrados.
            </p>
          )}
          {!cargando && !error && hitos && hitos.length > 0 && (
            <ul className="space-y-2.5">
              {hitos.map((h) => (
                <li
                  key={h.id}
                  className="rounded-lg border border-[#CCCCCC]/60 bg-[#F7F7F7]/50 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#262626]">{h.titulo}</p>
                    <span className="rounded-full bg-[#A3161A]/10 px-2 py-0.5 text-[10px] font-bold text-[#A3161A]">
                      {ETIQUETA_TIPO_HITO[h.tipo]}
                    </span>
                  </div>
                  {h.detalle && <p className="mt-0.5 text-xs text-[#595959]">{h.detalle}</p>}
                  <p className="mt-1 text-[11px] font-semibold text-[#A3161A]">
                    {h.fecha}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="flex justify-end border-t border-neutral-200 px-5 py-3.5">
          <Link
            href={`/dashboard/crm/${becarioId}`}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] px-3.5 py-2 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
          >
            Abrir ficha completa
          </Link>
        </div>
      </dialog>
    </>
  );
}

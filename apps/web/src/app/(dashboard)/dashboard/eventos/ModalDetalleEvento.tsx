'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import {
  Building2,
  Calendar as CalendarIcon,
  Clock,
  MapPin,
  Pencil,
  QrCode,
  Users,
  X,
} from 'lucide-react';
import type { ItemCalendario } from '@/components/calendario/types';
import { labelFechaLarga } from '@/components/calendario/fechas';

export function ModalDetalleEvento({
  seleccionado,
  esAdmin,
  esDependencia,
  puedeEditar,
  onCerrar,
  onEditar,
}: {
  seleccionado: ItemCalendario;
  esAdmin: boolean;
  esDependencia: boolean;
  puedeEditar: boolean;
  onCerrar: () => void;
  onEditar: (item: ItemCalendario) => void;
}) {
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCerrar();
    };
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [onCerrar]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-detalle-evento-titulo"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onCerrar}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl border border-[#CCCCCC]/70 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  seleccionado.tipo === 'PROYECTO'
                    ? 'bg-blue-100 text-blue-800'
                    : seleccionado.tipo === 'STAFF'
                      ? 'bg-[#078930]/15 text-[#078930]'
                      : seleccionado.estado === 'CANCELADA'
                        ? 'bg-[#EAEAEA] text-[#595959]'
                        : 'bg-[#A3161A]/15 text-[#A3161A]'
                }`}
              >
                {seleccionado.tipo === 'PROYECTO'
                  ? `Proyecto · ${seleccionado.subtipo ?? 'Fecha'}`
                  : seleccionado.tipo === 'STAFF'
                    ? `Apoyo Staff${seleccionado.jornadaOrden ? ` · Jornada ${seleccionado.jornadaOrden}` : ''}`
                    : seleccionado.estado === 'CANCELADA'
                      ? 'Reunión CANCELADA'
                      : 'Reunión / Evento'}
              </span>
            </div>
            <h3
              id="modal-detalle-evento-titulo"
              className="text-lg font-extrabold text-[#262626]"
            >
              {seleccionado.titulo}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCerrar}
            aria-label="Cerrar detalle"
            className="rounded-lg p-1.5 text-[#595959] hover:bg-[#F7F7F7] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-2 text-sm text-[#262626]">
          <p className="flex items-center gap-2">
            <CalendarIcon className="h-4 w-4 text-[#A3161A]" aria-hidden="true" />
            <span className="capitalize">
              {labelFechaLarga(seleccionado.fechaIso)}
            </span>
          </p>
          {(seleccionado.horaInicio || seleccionado.horaFin) && (
            <p className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-[#A3161A]" aria-hidden="true" />
              <span>
                {seleccionado.horaInicio || 'Sin hora inicio'}
                {seleccionado.horaFin ? ` — ${seleccionado.horaFin}` : ''}
              </span>
            </p>
          )}
          {seleccionado.lugar && (
            <p className="flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#A3161A]" aria-hidden="true" />
              <span>{seleccionado.lugar}</span>
            </p>
          )}
          {seleccionado.tipo === 'STAFF' && seleccionado.dependencia && (
            <div className="rounded-xl bg-[#078930]/[0.06] border border-[#078930]/25 p-3 space-y-1">
              <p className="flex items-center gap-2 text-xs font-extrabold text-[#078930]">
                <Building2 className="h-4 w-4" aria-hidden="true" />
                <span>Dependencia: {seleccionado.dependencia.nombre}</span>
              </p>
              <p className="text-xs text-[#595959]">
                Responsable: {seleccionado.dependencia.responsable}
                {seleccionado.dependencia.email
                  ? ` · ${seleccionado.dependencia.email}`
                  : ''}
              </p>
            </div>
          )}
          {seleccionado.criterioConvocatoria && (
            <p className="flex items-center gap-2 text-xs text-[#595959]">
              <Users className="h-4 w-4 text-[#A3161A]" aria-hidden="true" />
              <span>Convocatoria: {seleccionado.criterioConvocatoria}</span>
            </p>
          )}
          {seleccionado.notas && (
            <p className="rounded-lg bg-[#F7F7F7] p-3 text-xs text-[#595959]">
              {seleccionado.notas}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#CCCCCC]/50">
          {seleccionado.tipo === 'STAFF' && !esAdmin && !esDependencia && (
            <Link
              href="/dashboard/apoyos-staff"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90"
            >
              Ver mis Apoyos Staff
            </Link>
          )}
          {seleccionado.tipo === 'STAFF' && esAdmin && (
            <Link
              href={`/dashboard/solicitudes-staff/jornadas/${seleccionado.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#078930] px-3.5 py-2 text-xs font-bold text-white hover:opacity-90"
            >
              Gestionar asistencia de la jornada
            </Link>
          )}
          {seleccionado.tipo === 'PROYECTO' && seleccionado.proyectoId && (
            <Link
              href={`/dashboard/proyectos/${encodeURIComponent(seleccionado.proyectoId)}`}
              className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-bold text-white hover:bg-blue-800"
            >
              Ver proyecto
            </Link>
          )}
          {seleccionado.tipo === 'EVENTO' && esAdmin && (
            <>
              <Link
                href={`/dashboard/eventos/${seleccionado.id}/escanear`}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#7A1013]"
              >
                <QrCode className="h-4 w-4" aria-hidden="true" />
                <span>Escanear QR</span>
              </Link>
              {puedeEditar && (
                <button
                  type="button"
                  onClick={() => onEditar(seleccionado)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                >
                  <Pencil className="h-4 w-4" aria-hidden="true" />
                  <span>Editar</span>
                </button>
              )}
            </>
          )}
          <button
            type="button"
            onClick={onCerrar}
            className="rounded-lg border border-[#CCCCCC] px-3.5 py-2 text-xs font-bold text-[#595959] hover:text-[#262626] cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
}

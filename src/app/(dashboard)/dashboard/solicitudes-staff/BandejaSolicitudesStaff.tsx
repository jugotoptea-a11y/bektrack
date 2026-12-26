'use client';

import { useMemo, useState } from 'react';
import {
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Star,
  Users,
} from 'lucide-react';
import type {
  BecarioDisponibleDTO,
  JornadaSolicitudDTO,
} from '@/modules/solicitudes-staff/queries';
import { PanelAprobacionStaff } from './PanelAprobacionStaff';
import { TablaEvaluacionStaff } from './TablaEvaluacionStaff';

export type SolicitudStaffItem = {
  id: string;
  nombreEvento: string;
  descripcion: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  observacionAdmin: string | null;
  dependencia: {
    id: string;
    nombre: string;
    responsable: string;
    email: string | null;
    esInstitucional?: boolean;
  };
  jornadas: JornadaSolicitudDTO[];
};

const ESTILO_ESTADO = {
  PENDIENTE: 'bg-[#FCD116]/30 text-[#262626] border border-[#C9A227]/50',
  APROBADA: 'bg-[#078930]/15 text-[#078930]',
  RECHAZADA: 'bg-[#A3161A]/15 text-[#A3161A]',
} as const;

type FiltroEstado = 'TODAS' | 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';

export function BandejaSolicitudesStaff({
  solicitudes,
  esAdmin,
  catalogoBecarios,
}: {
  solicitudes: SolicitudStaffItem[];
  esAdmin: boolean;
  catalogoBecarios: BecarioDisponibleDTO[];
}) {
  const [filtro, setFiltro] = useState<FiltroEstado>('TODAS');
  const [expandidas, setExpandidas] = useState<Record<string, boolean>>({});

  const conteos = useMemo(() => {
    return {
      TODAS: solicitudes.length,
      PENDIENTE: solicitudes.filter((s) => s.estado === 'PENDIENTE').length,
      APROBADA: solicitudes.filter((s) => s.estado === 'APROBADA').length,
      RECHAZADA: solicitudes.filter((s) => s.estado === 'RECHAZADA').length,
    };
  }, [solicitudes]);

  const filtradas = useMemo(
    () =>
      filtro === 'TODAS'
        ? solicitudes
        : solicitudes.filter((s) => s.estado === filtro),
    [solicitudes, filtro],
  );

  function alternar(id: string) {
    setExpandidas((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <div className="space-y-3">
      {/* Cabecera con filtros por estado */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold text-[#262626]">
          {esAdmin ? 'Bandeja de solicitudes' : 'Mis solicitudes enviadas'} ({filtradas.length})
        </h2>

        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              ['TODAS', 'Todas'],
              ['PENDIENTE', 'Pendientes'],
              ['APROBADA', 'Aprobadas'],
              ['RECHAZADA', 'Rechazadas'],
            ] as const
          ).map(([clave, texto]) => {
            const activo = filtro === clave;
            return (
              <button
                key={clave}
                type="button"
                onClick={() => setFiltro(clave)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition-colors cursor-pointer ${
                  activo
                    ? 'bg-[#A3161A] text-white shadow-sm'
                    : 'bg-white text-[#595959] border border-[#CCCCCC]/80 hover:border-[#A3161A] hover:text-[#A3161A]'
                }`}
              >
                {texto} ({conteos[clave]})
              </button>
            );
          })}
        </div>
      </div>

      {filtradas.length === 0 ? (
        <div className="rounded-xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 text-sm text-[#595959]">
          No hay solicitudes en esta categoría.
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtradas.map((sol) => {
            const abierta = Boolean(expandidas[sol.id]);
            const totalCupos = sol.jornadas.reduce(
              (acc, j) => acc + j.cantidadRequerida,
              0,
            );
            const totalAsignados = sol.jornadas.reduce(
              (acc, j) => acc + j.asignados.length,
              0,
            );
            const totalEvaluados = sol.jornadas.reduce(
              (acc, j) =>
                acc + j.asignados.filter((b) => b.calificacion != null).length,
              0,
            );

            return (
              <article
                key={sol.id}
                className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-hidden"
              >
                {/* Fila compacta siempre visible */}
                <div
                  role="button"
                  tabIndex={0}
                  aria-expanded={abierta}
                  onClick={() => alternar(sol.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      alternar(sol.id);
                    }
                  }}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F7F7F7]/70 transition-colors cursor-pointer"
                >
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-[#262626] truncate">
                        {sol.nombreEvento}
                      </h3>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          ESTILO_ESTADO[sol.estado]
                        }`}
                      >
                        {sol.estado}
                      </span>
                      {sol.estado === 'APROBADA' && !esAdmin && totalAsignados > 0 && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${
                            totalEvaluados === totalAsignados
                              ? 'bg-[#078930]/10 text-[#078930]'
                              : 'bg-[#FCD116]/35 text-[#7A5E00]'
                          }`}
                        >
                          <Star className="h-3 w-3" />
                          {totalEvaluados === totalAsignados
                            ? 'Valorado'
                            : `Por valorar (${totalEvaluados}/${totalAsignados})`}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-[#595959] flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#A3161A]">
                        <Building2 className="h-3.5 w-3.5" />
                        {sol.dependencia.nombre}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {sol.jornadas.length} jornada(s)
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {totalAsignados > 0
                          ? `${totalAsignados} asignado(s) / ${totalCupos} req.`
                          : `${totalCupos} cupo(s) req.`}
                      </span>
                    </p>
                  </div>

                  <span className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC]/80 bg-white px-2.5 py-1 text-xs font-bold text-[#595959]">
                    <span>{abierta ? 'Ocultar' : 'Desplegar'}</span>
                    {abierta ? (
                      <ChevronUp className="h-4 w-4 text-[#A3161A]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-[#A3161A]" />
                    )}
                  </span>
                </div>

                {/* Contenido expandido bajo demanda */}
                {abierta && (
                  <div className="border-t border-[#CCCCCC]/60 bg-[#F7F7F7]/40 px-5 py-4 space-y-4">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      {sol.jornadas.map((j) => (
                        <span
                          key={j.id}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-white border border-[#CCCCCC]/60 px-2.5 py-1 font-semibold text-[#262626]"
                        >
                          <Clock className="h-3.5 w-3.5 text-[#A3161A]" />
                          <span>
                            J{j.orden}: {j.fechaTexto} ({j.diaSemana}) · {j.horaInicio} a{' '}
                            {j.horaFin}
                          </span>
                          <span className="ml-1 inline-flex items-center gap-0.5 rounded bg-[#A3161A]/10 px-1.5 py-0.5 text-[11px] font-bold text-[#A3161A]">
                            <Users className="h-3 w-3" />
                            {j.cantidadRequerida}
                          </span>
                        </span>
                      ))}
                    </div>

                    <p className="text-sm text-[#595959]">{sol.descripcion}</p>

                    {sol.observacionAdmin && (
                      <p className="rounded-lg bg-white px-3 py-2 text-xs text-[#262626] border-l-4 border-l-[#A3161A]">
                        <strong>Observación Directiva OP-A:</strong> {sol.observacionAdmin}
                      </p>
                    )}

                    {/* Listados aprobados separados por jornada */}
                    {sol.jornadas.some((j) => j.asignados.length > 0) && (
                      <div className="space-y-3">
                        {sol.jornadas.map((j) =>
                          j.asignados.length === 0 ? null : (
                            <div
                              key={j.id}
                              className="rounded-xl border border-[#078930]/30 bg-[#078930]/5 p-4"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                                <p className="text-xs font-bold uppercase tracking-wider text-[#078930]">
                                  Jornada {j.orden} · {j.fechaTexto} ({j.diaSemana}) ·{' '}
                                  {j.horaInicio} a {j.horaFin}
                                </p>
                                <span className="rounded-full bg-[#078930]/15 px-2.5 py-0.5 text-[11px] font-bold text-[#078930]">
                                  {j.asignados.length} becario(s) asignado(s)
                                </span>
                              </div>

                              <div className="overflow-x-auto">
                                <table className="w-full text-left text-xs">
                                  <thead className="border-b border-[#078930]/20 text-[#262626] font-bold">
                                    <tr>
                                      <th className="py-1.5 pr-3">Prom</th>
                                      <th className="py-1.5 pr-3">Becario</th>
                                      <th className="py-1.5 pr-3">Documento</th>
                                      <th className="py-1.5 pr-3">Programa</th>
                                      <th className="py-1.5 pr-3">Contacto</th>
                                      {esAdmin && sol.estado === 'APROBADA' && (
                                        <th className="py-1.5 pr-3">Valoración Dependencia</th>
                                      )}
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-[#078930]/15">
                                    {j.asignados.map((b) => (
                                      <tr key={b.id}>
                                        <td className="py-1.5 pr-3 font-semibold text-[#595959]">
                                          {b.promocion ?? '—'}
                                        </td>
                                        <td className="py-1.5 pr-3 font-bold text-[#262626]">
                                          {b.nombre}
                                        </td>
                                        <td className="py-1.5 pr-3 font-mono">
                                          {b.documento}
                                        </td>
                                        <td className="py-1.5 pr-3 text-[#595959]">
                                          {b.programa}
                                        </td>
                                        <td className="py-1.5 pr-3 text-[#595959]">
                                          {[b.correo, b.contacto]
                                            .filter(Boolean)
                                            .join(' · ') || '—'}
                                        </td>
                                        {esAdmin && sol.estado === 'APROBADA' && (
                                          <td className="py-1.5 pr-3">
                                            {b.calificacion != null ? (
                                              <div>
                                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#A3161A] px-2 py-0.5 text-[11px] font-extrabold text-white">
                                                  ★ {b.calificacion}/5
                                                </span>
                                                {b.observacion && (
                                                  <p className="mt-0.5 text-[11px] text-[#595959]">
                                                    {b.observacion}
                                                  </p>
                                                )}
                                              </div>
                                            ) : (
                                              <span className="text-[11px] text-[#595959] italic">
                                                Sin evaluar aún
                                              </span>
                                            )}
                                          </td>
                                        )}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>

                              {/* La Dependencia valora su Staff; Directiva OP-A solo valora si es Staff propio (esInstitucional) */}
                              {((!esAdmin || sol.dependencia.esInstitucional) &&
                                sol.estado === 'APROBADA') && (
                                <TablaEvaluacionStaff
                                  solicitudId={sol.id}
                                  jornadaId={j.id}
                                  asignados={j.asignados}
                                />
                              )}
                            </div>
                          ),
                        )}
                      </div>
                    )}

                    {esAdmin && (
                      <PanelAprobacionStaff
                        solicitudId={sol.id}
                        jornadas={sol.jornadas}
                        catalogoBecarios={catalogoBecarios}
                        estadoActual={sol.estado}
                        observacionActual={sol.observacionAdmin}
                      />
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

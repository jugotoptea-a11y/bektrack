'use client';

import Link from 'next/link';
import {
  ArrowLeft,
  Building2,
  Calendar,
  Globe,
  GraduationCap,
  History,
  IdCard,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  Star,
} from 'lucide-react';
import type { FichaBecarioData, HitoBecario } from '@/modules/crm/actions';
import { BarraProgreso } from '@/components/ui/BarraProgreso';
import { SelectorHorasMeta, SelectorPeriodoLectivo } from './CeldaAjustableCrm';
import { GestionBecario } from './GestionBecario';
import { FormSeguimiento } from './[id]/FormSeguimiento';

const ETIQUETA_TIPO_HITO: Record<HitoBecario['tipo'], string> = {
  REGISTRO: 'Registro',
  LLAMADO: 'Llamado',
  ACTA: 'Acta',
  PROYECTO: 'Proyecto',
  DEPENDENCIA: 'Dependencia',
};

export function FichaBecarioDetalle({
  data,
  modoModal = false,
  onMutacion,
  onEliminado,
  onReintentarHitos,
  cargandoHitos = false,
}: {
  data: FichaBecarioData;
  modoModal?: boolean;
  onMutacion?: () => void;
  onEliminado?: () => void;
  onReintentarHitos?: () => void;
  cargandoHitos?: boolean;
}) {
  const dependenciaActiva = data.dependenciasAsignadas.find((a) => a.activa);

  return (
    <section className="space-y-6">
      {!modoModal && (
        <Link
          href="/dashboard/crm"
          className="inline-flex items-center gap-1.5 text-sm font-bold text-[#A3161A] hover:underline"
        >
          <ArrowLeft className="h-4 w-4" />
          Volver al listado CRM
        </Link>
      )}

      {!data.usuario.activo && (
        <div className="rounded-xl border border-[#A3161A]/40 bg-[#A3161A]/10 p-4 text-sm text-[#A3161A]">
          <p className="font-bold">Cuenta desactivada</p>
          {data.usuario.motivoDesactivacion && (
            <p className="mt-0.5 text-xs">
              Motivo: <strong>{data.usuario.motivoDesactivacion}</strong>
              {data.usuario.desactivadoEnTexto
                ? ` · ${data.usuario.desactivadoEnTexto}`
                : ''}
            </p>
          )}
        </div>
      )}

      {/* Ficha académica y progreso de horas */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 space-y-3">
          {!modoModal ? (
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-extrabold text-[#262626]">
                {data.usuario.nombre}
              </h1>
              <span className="rounded-full bg-[#A3161A] px-3 py-0.5 text-xs font-bold text-white">
                BECARIO CUC
              </span>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  data.usuario.activo
                    ? 'bg-[#078930]/15 text-[#078930]'
                    : 'bg-[#595959]/15 text-[#595959]'
                }`}
              >
                {data.usuario.activo ? 'Activo' : 'Inactivo'}
              </span>
            </div>
          ) : (
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#595959]">
              Datos académicos y de contacto
            </h3>
          )}

          <div className="grid gap-2 sm:grid-cols-2 text-sm text-[#595959]">
            <p className="flex items-center gap-2">
              <IdCard className="h-4 w-4 shrink-0 text-[#A3161A]" />
              <span>
                Documento:{' '}
                <strong className="text-[#262626]">{data.documento}</strong>
              </span>
            </p>
            <p className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 shrink-0 text-[#A3161A]" />
              <span>{data.programa || 'Sin programa registrado'}</span>
            </p>
            {data.promocion && (
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 shrink-0 text-[#A3161A]" />
                <span>
                  Promoción:{' '}
                  <strong className="text-[#262626]">{data.promocion}</strong>
                </span>
              </p>
            )}
            <p className="flex items-center gap-2 min-w-0">
              <Mail className="h-4 w-4 shrink-0 text-[#A3161A]" />
              <span className="truncate">{data.usuario.email}</span>
            </p>
            {data.telefono && (
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 shrink-0 text-[#A3161A]" />
                <span>{data.telefono}</span>
              </p>
            )}
            {data.municipio && (
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 shrink-0 text-[#A3161A]" />
                <span>
                  Municipio:{' '}
                  <strong className="text-[#262626]">{data.municipio}</strong>
                </span>
              </p>
            )}
            {data.nivelIngles && (
              <p className="flex items-center gap-2">
                <Globe className="h-4 w-4 shrink-0 text-[#A3161A]" />
                <span>
                  Inglés:{' '}
                  <strong className="text-[#262626]">{data.nivelIngles}</strong>
                </span>
              </p>
            )}
          </div>
        </div>

        <div className="rounded-xl bg-[#F7F7F7] p-4 border border-[#CCCCCC]/70 flex flex-col justify-between gap-3">
          <div>
            <div className="flex justify-between text-sm font-bold mb-2">
              <span>Progreso Horas</span>
              <span>
                {data.resumen.total} / {data.resumen.requeridas} h ({data.resumen.porcentaje}%)
              </span>
            </div>
            <BarraProgreso porcentaje={data.resumen.porcentaje} />
            <p className="mt-2 text-xs text-[#595959]">
              Servicio social: <strong>{data.resumen.horasRegistro} h</strong> · Apoyos Staff:{' '}
              <strong>{data.resumen.cantidadStaff}</strong>
            </p>
          </div>
          <div className="pt-2 border-t border-[#CCCCCC]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <SelectorHorasMeta
              becarioId={data.id}
              horasLlevadas={data.resumen.total}
              horasRequeridas={data.horasRequeridas}
              onActualizado={onMutacion}
            />
            <SelectorPeriodoLectivo
              becarioId={data.id}
              estadoInicial={data.servicioPeriodoLectivo}
              desvinculado={!data.usuario.activo}
              onActualizado={onMutacion}
            />
          </div>
        </div>
      </div>

      {/* Gestión integral de cuenta (Editar / Desactivar con motivo / Eliminar) */}
      <GestionBecario
        redirigirAlEliminar={!modoModal}
        onSuccess={onMutacion}
        onEliminado={onEliminado}
        becario={{
          id: data.id,
          nombre: data.usuario.nombre,
          email: data.usuario.email,
          documento: data.documento,
          promocion: data.promocion,
          programa: data.programa,
          semestre: data.semestre,
          municipio: data.municipio,
          nivelIngles: data.nivelIngles,
          telefono: data.telefono,
          horasRequeridas: data.horasRequeridas,
          activo: data.usuario.activo,
          motivoDesactivacion: data.usuario.motivoDesactivacion,
          desactivadoEn: data.usuario.desactivadoEnIso,
        }}
      />

      {/* Valoraciones de Staff (1 a 5) */}
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#262626] flex items-center gap-2">
            <Star className="h-4 w-4 text-[#C9A227]" />
            <span>Valoraciones de desempeño en Staff ({data.solicitudesStaff.length})</span>
          </h2>
          {data.promedioStaff && (
            <span className="rounded-full bg-[#FCD116]/30 px-3 py-1 text-xs font-extrabold text-[#262626]">
              Promedio: {data.promedioStaff} / 5.0
            </span>
          )}
        </div>

        {data.solicitudesStaff.length === 0 ? (
          <p className="text-xs text-[#595959]">
            Aún no tiene valoraciones registradas por dependencias en jornadas de Staff.
          </p>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {data.solicitudesStaff.map((ev) => (
              <article
                key={ev.id}
                className="rounded-xl bg-[#F7F7F7] p-3.5 border border-[#CCCCCC]/60 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#262626]">{ev.eventoNombre}</p>
                  <span className="rounded-full bg-[#A3161A] px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {ev.calificacion} / 5
                  </span>
                </div>
                <p className="text-[11px] text-[#595959]">
                  {ev.dependenciaNombre}
                  {ev.evaluadoEnTexto ? ` · ${ev.evaluadoEnTexto}` : ''}
                </p>
                {ev.observacion && (
                  <p className="text-xs text-[#262626] pt-1">{ev.observacion}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </div>

      {/* Historial de Dependencias de Servicio Social */}
      <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#262626] flex items-center gap-2">
            <Building2 className="h-4 w-4 text-[#A3161A]" />
            <span>Servicio Social — Dependencia asignada e historial</span>
          </h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
              dependenciaActiva
                ? 'bg-[#E6F4EA] text-[#078930]'
                : 'bg-[#F0F0F0] text-[#595959]'
            }`}
          >
            {dependenciaActiva
              ? `Vigente: ${dependenciaActiva.dependenciaNombre}`
              : 'Sin asignar'}
          </span>
        </div>
        {data.dependenciasAsignadas.length === 0 ? (
          <p className="text-sm text-[#595959]">
            Aún no tiene dependencias de Servicio Social registradas.
          </p>
        ) : (
          <ul className="divide-y divide-[#EEEEEE] text-sm">
            {data.dependenciasAsignadas.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div>
                  <p className="font-semibold text-[#262626]">
                    {a.dependenciaNombre}
                    {a.periodoCodigo ? ` · ${a.periodoCodigo}` : ''}
                  </p>
                  {a.motivoCambio && (
                    <p className="text-xs text-[#595959]">{a.motivoCambio}</p>
                  )}
                </div>
                <span className="text-xs text-[#595959] tabular-nums">
                  {a.fechaInicioTexto} → {a.fechaFinTexto ?? 'Vigente'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Formulario agregarSeguimiento y bitácora de contacto */}
      <div className="grid gap-6 md:grid-cols-3 overflow-visible">
        <FormSeguimiento becarioId={data.id} onSuccess={onMutacion} />

        <div className="md:col-span-2 space-y-3">
          <h2 className="text-base font-bold text-[#262626]">
            Historial de seguimientos ({data.seguimientos.length})
          </h2>
          {data.seguimientos.length === 0 ? (
            <div className="rounded-xl border border-[#CCCCCC]/70 bg-white p-6 text-center text-sm text-[#595959]">
              Aún no hay seguimientos registrados para este becario.
            </div>
          ) : (
            data.seguimientos.map((s) => (
              <article
                key={s.id}
                className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70"
              >
                <div className="flex justify-between items-center">
                  <span className="rounded-md border border-[#A3161A]/25 bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-semibold text-[#A3161A]">
                    {s.tipo}
                  </span>
                  <span className="text-xs text-[#595959]">{s.fechaTexto}</span>
                </div>
                <p className="mt-2 text-sm text-[#262626]">{s.nota}</p>
              </article>
            ))
          )}
        </div>
      </div>

      {/* Hitos cronológicos aislados (no bloquean el resto de la ficha si fallan) */}
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#262626] flex items-center gap-2">
            <History className="h-4 w-4 text-[#A3161A]" />
            <span>
              Hitos cronológicos
              {data.hitos ? ` (${data.hitos.length})` : ''}
            </span>
          </h2>
          {data.hitosError && onReintentarHitos && (
            <button
              type="button"
              disabled={cargandoHitos}
              onClick={onReintentarHitos}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A]/40 bg-white px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${cargandoHitos ? 'animate-spin' : ''}`} />
              <span>{cargandoHitos ? 'Reintentando...' : 'Reintentar'}</span>
            </button>
          )}
        </div>

        {data.hitosError ? (
          <div className="rounded-xl border border-[#A3161A]/30 bg-[#A3161A]/5 p-4 text-sm text-[#A3161A]">
            {data.hitosError}
          </div>
        ) : !data.hitos || data.hitos.length === 0 ? (
          <p className="text-sm text-[#595959]">
            Este becario aún no tiene hitos registrados.
          </p>
        ) : (
          <ul className="grid gap-2.5 md:grid-cols-2">
            {data.hitos.map((h) => (
              <li
                key={h.id}
                className="rounded-lg border border-[#CCCCCC]/60 bg-[#F7F7F7]/60 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#262626]">{h.titulo}</p>
                  <span className="rounded-full bg-[#A3161A]/10 px-2 py-0.5 text-[10px] font-bold text-[#A3161A]">
                    {ETIQUETA_TIPO_HITO[h.tipo]}
                  </span>
                </div>
                {h.detalle && <p className="mt-0.5 text-xs text-[#595959]">{h.detalle}</p>}
                <p className="mt-1 text-[11px] font-semibold text-[#A3161A] tabular-nums">
                  {h.fecha}
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}

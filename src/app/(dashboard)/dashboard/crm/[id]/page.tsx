import Link from 'next/link';
import {
  ArrowLeft,
  BookOpen,
  Building2,
  GraduationCap,
  Globe,
  Mail,
  MapPin,
  Phone,
  IdCard,
  Calendar,
  Star,
  Trash2,
} from 'lucide-react';
import { db } from '@/lib/db';
import { fechaYmdBogota } from '@/lib/fechas';
import { requireModule } from '@/lib/guards';
import {
  eliminarPromedioAcademico,
  guardarPromedioAcademico,
} from '@/modules/crm/actions';
import { resumenHoras } from '@/modules/horas/queries';
import { BarraProgreso } from '@/components/ui/BarraProgreso';
import { SelectorSimple } from '@/components/ui/SelectorSimple';
import { SelectorHorasMeta, SelectorPeriodoLectivo } from '../CeldaAjustableCrm';
import { GestionBecario } from '../GestionBecario';
import { FormSeguimiento } from './FormSeguimiento';

export default async function FichaBecario({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireModule('crm');
  const { id } = await params;
  const [becario, resumen] = await Promise.all([
    db.becario.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        documento: true,
        promocion: true,
        programa: true,
        semestre: true,
        municipio: true,
        nivelIngles: true,
        telefono: true,
        horasRequeridas: true,
        servicioPeriodoLectivo: true,
        promedios: {
          orderBy: [{ periodo: 'desc' }, { corte: 'asc' }],
          select: { id: true, periodo: true, corte: true, promedio: true },
        },
        usuario: {
          select: {
            nombre: true,
            email: true,
            activo: true,
            motivoDesactivacion: true,
            desactivadoEn: true,
          },
        },
        seguimientos: {
          orderBy: { fecha: 'desc' },
          select: { id: true, tipo: true, nota: true, fecha: true },
        },
        dependenciasAsignadas: {
          orderBy: [{ fechaInicio: 'desc' }, { creadoEn: 'desc' }],
          select: {
            id: true,
            fechaInicio: true,
            fechaFin: true,
            motivoCambio: true,
            dependencia: { select: { nombre: true } },
            periodo: { select: { codigo: true } },
          },
        },
        solicitudesStaff: {
          where: { calificacion: { not: null } },
          orderBy: { evaluadoEn: 'desc' },
          select: {
            id: true,
            calificacion: true,
            observacion: true,
            evaluadoEn: true,
            solicitud: {
              select: {
                nombreEvento: true,
                dependencia: { select: { nombre: true } },
              },
            },
          },
        },
      },
    }),
    resumenHoras(id),
  ]);

  const evaluaciones = becario.solicitudesStaff;
  const promedioStaff =
    evaluaciones.length > 0
      ? (
          evaluaciones.reduce((acc, e) => acc + (e.calificacion ?? 0), 0) /
          evaluaciones.length
        ).toFixed(1)
      : null;

  return (
    <section className="space-y-6">
      <Link
        href="/dashboard/crm"
        className="inline-flex items-center gap-1.5 text-sm font-bold text-[#A3161A] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        Volver al listado CRM
      </Link>

      {!becario.usuario.activo && (
        <div className="rounded-xl border border-[#A3161A]/40 bg-[#A3161A]/10 p-4 text-sm text-[#A3161A]">
          <p className="font-bold">Cuenta desactivada</p>
          {becario.usuario.motivoDesactivacion && (
            <p className="mt-0.5 text-xs">
              Motivo: <strong>{becario.usuario.motivoDesactivacion}</strong>
              {becario.usuario.desactivadoEn
                ? ` · ${becario.usuario.desactivadoEn.toLocaleDateString('es-CO')}`
                : ''}
            </p>
          )}
        </div>
      )}

      {/* Ficha académica y progreso de horas */}
      <div className="rounded-2xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 grid gap-6 md:grid-cols-3">
        <div className="md:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-extrabold text-[#262626]">
              {becario.usuario.nombre}
            </h1>
            <span className="rounded-full bg-[#A3161A] px-3 py-0.5 text-xs font-bold text-white">
              BECARIO CUC
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                becario.usuario.activo
                  ? 'bg-[#078930]/15 text-[#078930]'
                  : 'bg-[#595959]/15 text-[#595959]'
              }`}
            >
              {becario.usuario.activo ? 'Activo' : 'Inactivo'}
            </span>
          </div>

          <div className="grid gap-2 sm:grid-cols-2 text-sm text-[#595959]">
            <p className="flex items-center gap-2">
              <IdCard className="h-4 w-4 text-[#A3161A]" />
              <span>
                Documento:{' '}
                <strong className="text-[#262626]">{becario.documento}</strong>
              </span>
            </p>
            <p className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#A3161A]" />
              <span>{becario.programa || 'Sin programa registrado'}</span>
            </p>
            {becario.promocion && (
              <p className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-[#A3161A]" />
                <span>
                  Promoción:{' '}
                  <strong className="text-[#262626]">{becario.promocion}</strong>
                </span>
              </p>
            )}
            <p className="flex items-center gap-2">
              <Mail className="h-4 w-4 text-[#A3161A]" />
              <span>{becario.usuario.email}</span>
            </p>
            {becario.telefono && (
              <p className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-[#A3161A]" />
                <span>{becario.telefono}</span>
              </p>
            )}
            {becario.municipio && (
              <p className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-[#A3161A]" />
                <span>
                  Municipio:{' '}
                  <strong className="text-[#262626]">{becario.municipio}</strong>
                </span>
              </p>
            )}
            {becario.nivelIngles && (
              <p className="flex items-center gap-2">
                <Globe className="h-4 w-4 text-[#A3161A]" />
                <span>
                  Inglés:{' '}
                  <strong className="text-[#262626]">{becario.nivelIngles}</strong>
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
                {resumen.total} / {resumen.requeridas} h ({resumen.porcentaje}%)
              </span>
            </div>
            <BarraProgreso porcentaje={resumen.porcentaje} />
            <p className="mt-2 text-xs text-[#595959]">
              Servicio social: <strong>{resumen.horasRegistro} h</strong> · Apoyos Staff:{' '}
              <strong>{resumen.cantidadStaff}</strong>
            </p>
          </div>
          <div className="pt-2 border-t border-[#CCCCCC]/60 flex flex-wrap items-center justify-between gap-2 text-xs">
            <SelectorHorasMeta
              becarioId={becario.id}
              horasLlevadas={resumen.total}
              horasRequeridas={becario.horasRequeridas}
            />
            <SelectorPeriodoLectivo
              becarioId={becario.id}
              estadoInicial={becario.servicioPeriodoLectivo}
              desvinculado={!becario.usuario.activo}
            />
          </div>
        </div>
      </div>

      {/* Gestión integral de cuenta (Editar / Desactivar con motivo / Eliminar) */}
      <GestionBecario
        redirigirAlEliminar
        becario={{
          id: becario.id,
          nombre: becario.usuario.nombre,
          email: becario.usuario.email ?? '',
          documento: becario.documento,
          promocion: becario.promocion,
          programa: becario.programa,
          semestre: becario.semestre,
          municipio: becario.municipio,
          nivelIngles: becario.nivelIngles,
          telefono: becario.telefono,
          horasRequeridas: becario.horasRequeridas,
          activo: becario.usuario.activo,
          motivoDesactivacion: becario.usuario.motivoDesactivacion,
          desactivadoEn: becario.usuario.desactivadoEn
            ? becario.usuario.desactivadoEn.toISOString()
            : null,
        }}
      />

      {/* Promedios académicos por semestre y corte */}
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#262626] flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-[#A3161A]" />
            <span>Promedios académicos por semestre y corte ({becario.promedios.length})</span>
          </h2>
        </div>

        <form
          action={guardarPromedioAcademico.bind(null, becario.id)}
          className="grid gap-2.5 sm:grid-cols-4 rounded-xl bg-[#F7F7F7] p-3.5 border border-[#CCCCCC]/60"
        >
          <input
            name="periodo"
            placeholder="Periodo (ej. 2026-1)"
            pattern="\d{4}-[12]"
            required
            className="rounded-lg border border-[#CCCCCC] bg-white p-2 text-xs focus:border-[#A3161A] focus:outline-none"
          />
          <SelectorSimple
            name="corte"
            defaultValue="FINAL"
            ariaLabel="Corte académico"
            opciones={[
              { value: 'C1', label: 'Corte 1 (C1)' },
              { value: 'C2', label: 'Corte 2 (C2)' },
              { value: 'C3', label: 'Corte 3 (C3)' },
              { value: 'FINAL', label: 'Definitiva (FINAL)' },
            ]}
          />
          <input
            name="promedio"
            type="number"
            step="0.01"
            min="0"
            max="5"
            placeholder="Promedio (0.00 - 5.00)"
            required
            className="rounded-lg border border-[#CCCCCC] bg-white p-2 text-xs focus:border-[#A3161A] focus:outline-none"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#A3161A] px-3 py-2 text-xs font-bold text-white hover:bg-[#7A1013] cursor-pointer"
          >
            Guardar promedio
          </button>
        </form>

        {becario.promedios.length === 0 ? (
          <p className="text-xs text-[#595959]">
            Aún no hay promedios académicos registrados.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {becario.promedios.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-2 rounded-xl border border-[#CCCCCC]/70 bg-[#F7F7F7] px-3 py-2 text-xs"
              >
                <span className="font-bold text-[#262626]">{p.periodo}</span>
                <span className="rounded bg-[#A3161A]/10 px-1.5 py-0.5 text-[10px] font-extrabold text-[#A3161A]">
                  {p.corte}
                </span>
                <span className="font-extrabold text-[#078930]">
                  {Number(p.promedio).toFixed(2)}
                </span>
                <form action={eliminarPromedioAcademico.bind(null, becario.id, p.id)}>
                  <button
                    type="submit"
                    title="Eliminar promedio"
                    aria-label={`Eliminar promedio ${p.periodo} ${p.corte}`}
                    className="text-[#A5A5A5] hover:text-[#A3161A] cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </form>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Valoraciones de Staff (1 a 5) */}
      <div className="rounded-2xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#262626] flex items-center gap-2">
            <Star className="h-4 w-4 text-[#C9A227]" />
            <span>Valoraciones de desempeño en Staff ({evaluaciones.length})</span>
          </h2>
          {promedioStaff && (
            <span className="rounded-full bg-[#FCD116]/30 px-3 py-1 text-xs font-extrabold text-[#262626]">
              Promedio: {promedioStaff} / 5.0
            </span>
          )}
        </div>

        {evaluaciones.length === 0 ? (
          <p className="text-xs text-[#595959]">
            Aún no tiene valoraciones registradas por dependencias en jornadas de Staff.
          </p>
        ) : (
          <div className="grid gap-2.5 md:grid-cols-2">
            {evaluaciones.map((ev) => (
              <article
                key={ev.id}
                className="rounded-xl bg-[#F7F7F7] p-3.5 border border-[#CCCCCC]/60 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-[#262626]">
                    {ev.solicitud.nombreEvento}
                  </p>
                  <span className="rounded-full bg-[#A3161A] px-2 py-0.5 text-[11px] font-extrabold text-white">
                    {ev.calificacion} / 5
                  </span>
                </div>
                <p className="text-[11px] text-[#595959]">
                  {ev.solicitud.dependencia.nombre}
                  {ev.evaluadoEn
                    ? ` · ${ev.evaluadoEn.toLocaleDateString('es-CO')}`
                    : ''}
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
          {(() => {
            const activa = becario.dependenciasAsignadas.find((a) => !a.fechaFin);
            return (
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  activa
                    ? 'bg-[#E6F4EA] text-[#078930]'
                    : 'bg-[#F0F0F0] text-[#595959]'
                }`}
              >
                {activa ? `Vigente: ${activa.dependencia.nombre}` : 'Sin asignar'}
              </span>
            );
          })()}
        </div>
        {becario.dependenciasAsignadas.length === 0 ? (
          <p className="text-sm text-[#595959]">
            Aún no tiene dependencias de Servicio Social registradas.
          </p>
        ) : (
          <ul className="divide-y divide-[#EEEEEE] text-sm">
            {becario.dependenciasAsignadas.map((a) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-2 py-2"
              >
                <div>
                  <p className="font-semibold text-[#262626]">
                    {a.dependencia.nombre}
                    {a.periodo?.codigo ? ` · ${a.periodo.codigo}` : ''}
                  </p>
                  {a.motivoCambio && (
                    <p className="text-xs text-[#595959]">{a.motivoCambio}</p>
                  )}
                </div>
                <span className="text-xs text-[#595959] tabular-nums">
                  {fechaYmdBogota(a.fechaInicio)} →{' '}
                  {a.fechaFin ? fechaYmdBogota(a.fechaFin) : 'Vigente'}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Formulario agregarSeguimiento y bitácora de contacto */}
      <div className="grid gap-6 md:grid-cols-3">
        <FormSeguimiento becarioId={becario.id} />

        <div className="md:col-span-2 space-y-3">
          <h2 className="text-base font-bold text-[#262626]">
            Historial de seguimientos ({becario.seguimientos.length})
          </h2>
          {becario.seguimientos.length === 0 ? (
            <div className="rounded-xl border border-[#CCCCCC]/70 bg-white p-6 text-center text-sm text-[#595959]">
              Aún no hay seguimientos registrados para este becario.
            </div>
          ) : (
            becario.seguimientos.map((s) => (
              <article
                key={s.id}
                className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70"
              >
                <div className="flex justify-between items-center">
                  <span className="rounded-md border border-[#A3161A]/25 bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-semibold text-[#A3161A]">
                    {s.tipo}
                  </span>
                  <span className="text-xs text-[#595959]">
                    {s.fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })}
                  </span>
                </div>
                <p className="mt-2 text-sm text-[#262626]">{s.nota}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </section>
  );
}

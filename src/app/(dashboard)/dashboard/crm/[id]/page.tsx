import Link from 'next/link';
import {
  ArrowLeft,
  GraduationCap,
  Mail,
  Phone,
  IdCard,
  MessageSquarePlus,
  Calendar,
  Star,
} from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { agregarSeguimiento } from '@/modules/crm/actions';
import { resumenHoras } from '@/modules/horas/queries';
import { BarraProgreso } from '@/components/ui/BarraProgreso';
import { SelectorSimple } from '@/components/ui/SelectorSimple';
import { SelectorHorasMeta, SelectorPeriodoLectivo } from '../CeldaAjustableCrm';
import { GestionBecario } from '../GestionBecario';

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
        telefono: true,
        horasRequeridas: true,
        servicioPeriodoLectivo: true,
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
          telefono: becario.telefono,
          horasRequeridas: becario.horasRequeridas,
          activo: becario.usuario.activo,
          motivoDesactivacion: becario.usuario.motivoDesactivacion,
          desactivadoEn: becario.usuario.desactivadoEn
            ? becario.usuario.desactivadoEn.toISOString()
            : null,
        }}
      />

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

      {/* Formulario agregarSeguimiento y bitácora de contacto */}
      <div className="grid gap-6 md:grid-cols-3">
        <form
          action={agregarSeguimiento.bind(null, becario.id)}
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
            rows={4}
            required
            placeholder="Detalle del contacto o seguimiento..."
            className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:outline-none"
          />
          <button
            type="submit"
            className="w-full rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] cursor-pointer"
          >
            Guardar seguimiento
          </button>
        </form>

        <div className="md:col-span-2 space-y-3">
          <h2 className="text-base font-bold text-[#262626]">
            Historial de seguimientos ({becario.seguimientos.length})
          </h2>
          {becario.seguimientos.map((s) => (
            <article
              key={s.id}
              className="rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70 border-l-4 border-l-[#A3161A]"
            >
              <div className="flex justify-between items-center">
                <span className="rounded-full bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-bold uppercase text-[#A3161A]">
                  {s.tipo}
                </span>
                <span className="text-xs text-[#595959]">
                  {s.fecha.toLocaleDateString('es-CO')}
                </span>
              </div>
              <p className="mt-2 text-sm text-[#262626]">{s.nota}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

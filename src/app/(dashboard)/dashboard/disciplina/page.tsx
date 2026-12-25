import Link from 'next/link';
import { ExternalLink, ShieldAlert } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { r2Configurado } from '@/lib/r2';
import { FormExcusa } from './FormExcusa';
import { PanelDisciplinaAdmin } from './PanelDisciplinaAdmin';

export const dynamic = 'force-dynamic';

export default async function DisciplinaPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const usuario = await requireModule('disciplina');
  const { periodo: codigoSolicitado } = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );

  const selectorPeriodos = visibles.length > 0 && (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-bold text-[#595959] mr-1">Periodo:</span>
      {visibles.map((p) => {
        const activo = seleccionado?.id === p.id;
        return (
          <Link
            key={p.id}
            href={`/dashboard/disciplina?periodo=${p.codigo}`}
            className={`rounded-full border px-3 py-1 text-xs font-bold ${
              activo
                ? 'border-[#A3161A] bg-[#A3161A] text-white'
                : 'border-[#CCCCCC] bg-white text-[#595959] hover:border-[#A3161A]'
            }`}
          >
            {p.codigo}
            {p.activo ? ' (Activo)' : ''}
          </Link>
        );
      })}
    </div>
  );

  if (!seleccionado) {
    return (
      <section className="space-y-4">
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <ShieldAlert className="h-7 w-7 text-[#A3161A]" />
          <span>Excusas y Disciplina</span>
        </h1>
        <p className="text-sm text-[#595959]">
          No hay periodos académicos visibles configurados para tu rol.
        </p>
      </section>
    );
  }

  if (usuario.rol === 'BECARIO') {
    const becario = await db.becario.findUnique({
      where: { usuarioId: usuario.id },
      select: { id: true },
    });
    if (!becario) {
      return (
        <section className="p-6 bg-white rounded-xl border border-[#CCCCCC]/70 text-sm text-[#595959]">
          Tu cuenta aún no tiene ficha de becario asociada.
        </section>
      );
    }

    const [excusas, llamados, actas, eventosRecientes, jornadasAsignadas] =
      await Promise.all([
        db.excusa.findMany({
          where: { becarioId: becario.id, periodoId: seleccionado.id },
          orderBy: { creadoEn: 'desc' },
          include: {
            evento: { select: { nombre: true } },
            jornadaStaff: {
              select: {
                orden: true,
                solicitud: { select: { nombreEvento: true } },
              },
            },
          },
        }),
        db.llamadoAtencion.findMany({
          where: { becarioId: becario.id, periodoId: seleccionado.id },
          orderBy: { creadoEn: 'desc' },
          include: { evento: { select: { nombre: true } } },
        }),
        db.actaCompromiso.findMany({
          where: { becarioId: becario.id, periodoId: seleccionado.id },
          orderBy: { numeroCiclo: 'desc' },
        }),
        db.evento.findMany({
          where: {
            estado: 'ACTIVA',
            OR: [
              { convocados: { none: {} }, criterioConvocatoria: null },
              { convocados: { some: { becarioId: becario.id } } },
            ],
          },
          orderBy: { fecha: 'desc' },
          take: 25,
          select: { id: true, nombre: true, fecha: true },
        }),
        db.solicitudStaffJornada.findMany({
          where: {
            solicitud: { estado: 'APROBADA' },
            becarios: { some: { becarioId: becario.id } },
          },
          orderBy: { fecha: 'desc' },
          take: 25,
          select: {
            id: true,
            orden: true,
            fecha: true,
            solicitud: {
              select: {
                nombreEvento: true,
                dependencia: { select: { nombre: true } },
              },
            },
          },
        }),
      ]);

    const vigentes = llamados.filter((l) => l.estado === 'VIGENTE').length;

    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
              <ShieldAlert className="h-7 w-7 text-[#A3161A]" />
              <span>Mis Excusas y Disciplina</span>
            </h1>
            <p className="mt-1 text-sm text-[#595959]">
              Radica excusas con soporte y consulta tus llamados de atención y actas de
              compromiso del periodo {seleccionado.codigo}.
            </p>
          </div>
          {selectorPeriodos}
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-xl bg-white p-4 border border-[#CCCCCC]/70 shadow-sm">
            <p className="text-xs font-bold text-[#595959]">Llamados vigentes ({seleccionado.codigo})</p>
            <p className="text-2xl font-extrabold text-[#A3161A]">{vigentes} / 3</p>
          </div>
          <div className="rounded-xl bg-white p-4 border border-[#CCCCCC]/70 shadow-sm">
            <p className="text-xs font-bold text-[#595959]">Excusas radicadas</p>
            <p className="text-2xl font-extrabold text-[#262626]">{excusas.length}</p>
          </div>
          <div className="rounded-xl bg-white p-4 border border-[#CCCCCC]/70 shadow-sm">
            <p className="text-xs font-bold text-[#595959]">Actas de compromiso</p>
            <p className="text-2xl font-extrabold text-[#262626]">{actas.length}</p>
          </div>
        </div>

        <FormExcusa
          r2Listo={r2Configurado()}
          eventos={eventosRecientes.map((e) => ({
            id: e.id,
            nombre: e.nombre,
            fechaTexto: e.fecha.toLocaleDateString('es-CO', {
              timeZone: 'America/Bogota',
            }),
          }))}
          jornadasStaff={jornadasAsignadas.map((j) => ({
            id: j.id,
            titulo: `${j.solicitud.nombreEvento} (J${j.orden} · ${j.solicitud.dependencia.nombre})`,
            fechaTexto: j.fecha.toLocaleDateString('es-CO', {
              timeZone: 'America/Bogota',
            }),
          }))}
        />

        {/* Llamados y Actas visibles para el becario */}
        <div className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl bg-white p-5 border border-[#CCCCCC]/70 shadow-sm space-y-3">
            <h2 className="text-base font-extrabold text-[#262626]">
              Llamados de atención ({llamados.length})
            </h2>
            {llamados.length === 0 ? (
              <p className="text-xs text-[#595959]">No tienes llamados en este periodo.</p>
            ) : (
              llamados.map((l) => (
                <div
                  key={l.id}
                  className="rounded-lg border border-[#CCCCCC]/60 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#262626]">
                      {l.evento?.nombre ?? 'Llamado institucional'}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        l.estado === 'VIGENTE'
                          ? 'border-red-200 bg-red-50 text-[#A3161A]'
                          : 'border-neutral-200 bg-neutral-100 text-[#595959]'
                      }`}
                    >
                      {l.estado === 'VIGENTE' ? 'Vigente' : 'Anulado'}
                    </span>
                  </div>
                  <p className="text-[#595959]">{l.motivo}</p>
                  {l.motivoAnulacion && (
                    <p className="text-[#078930] italic">{l.motivoAnulacion}</p>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="rounded-xl bg-white p-5 border border-[#CCCCCC]/70 shadow-sm space-y-3">
            <h2 className="text-base font-extrabold text-[#262626]">
              Actas de compromiso ({actas.length})
            </h2>
            {actas.length === 0 ? (
              <p className="text-xs text-[#595959]">No tienes actas en este periodo.</p>
            ) : (
              actas.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-[#CCCCCC]/60 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-[#262626]">
                      Acta · Ciclo #{a.numeroCiclo}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        a.estado === 'FIRMADA'
                          ? 'border-emerald-200 bg-emerald-50 text-[#078930]'
                          : a.estado === 'PENDIENTE'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-neutral-200 bg-neutral-100 text-[#595959]'
                      }`}
                    >
                      {a.estado === 'FIRMADA'
                        ? 'Firmada'
                        : a.estado === 'PENDIENTE'
                          ? 'Pendiente'
                          : 'Anulada'}
                    </span>
                  </div>
                  {a.motivoAnulacion && (
                    <p className="text-[#078930] italic">{a.motivoAnulacion}</p>
                  )}
                  {a.observaciones && (
                    <p className="text-[#595959]">{a.observaciones}</p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Mis Excusas */}
        <div className="rounded-xl bg-white p-5 border border-[#CCCCCC]/70 shadow-sm space-y-3">
          <h2 className="text-base font-extrabold text-[#262626]">
            Mis excusas radicadas ({excusas.length})
          </h2>
          {excusas.length === 0 ? (
            <p className="text-xs text-[#595959]">Aún no has radicado excusas.</p>
          ) : (
            excusas.map((ex) => (
              <div
                key={ex.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#CCCCCC]/60 p-3 text-xs"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-bold text-[#262626]">
                      {ex.evento?.nombre ?? 'Excusa general'}
                    </p>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${
                        ex.estado === 'APROBADA'
                          ? 'border-emerald-200 bg-emerald-50 text-[#078930]'
                          : ex.estado === 'RECHAZADA'
                            ? 'border-red-200 bg-red-50 text-[#A3161A]'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {ex.estado === 'APROBADA'
                        ? 'Aprobada'
                        : ex.estado === 'RECHAZADA'
                          ? 'Rechazada'
                          : 'Pendiente'}
                    </span>
                  </div>
                  <p className="text-[#595959]">{ex.motivo}</p>
                </div>
                <a
                  href={`/api/excusas/${ex.id}/soporte`}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-2.5 py-1 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Ver soporte</span>
                </a>
              </div>
            ))
          )}
        </div>
      </section>
    );
  }

  // Vista Directiva OP-A
  const [excusas, llamados, actas, becariosActivos] = await Promise.all([
    db.excusa.findMany({
      where: { periodoId: seleccionado.id },
      orderBy: [{ estado: 'asc' }, { creadoEn: 'desc' }],
      include: {
        becario: { select: { documento: true, usuario: { select: { nombre: true } } } },
        evento: { select: { nombre: true } },
      },
    }),
    db.llamadoAtencion.findMany({
      where: { periodoId: seleccionado.id },
      orderBy: { creadoEn: 'desc' },
      include: {
        becario: { select: { documento: true, usuario: { select: { nombre: true } } } },
        evento: { select: { nombre: true } },
      },
    }),
    db.actaCompromiso.findMany({
      where: { periodoId: seleccionado.id },
      orderBy: { creadoEn: 'desc' },
      include: {
        becario: { select: { documento: true, usuario: { select: { nombre: true } } } },
      },
    }),
    db.becario.findMany({
      where: { usuario: { activo: true } },
      orderBy: { usuario: { nombre: 'asc' } },
      select: {
        id: true,
        documento: true,
        programa: true,
        usuario: { select: { nombre: true } },
      },
    }),
  ]);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <ShieldAlert className="h-7 w-7 text-[#A3161A]" />
            <span>Excusas, Llamados y Actas · Directiva OP-A</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Gestiona excusas con soporte privado, llamados de atención y actas de
            compromiso del periodo {seleccionado.codigo}.
          </p>
        </div>
        {selectorPeriodos}
      </div>

      <PanelDisciplinaAdmin
        excusas={excusas.map((ex) => ({
          id: ex.id,
          becarioNombre: ex.becario.usuario.nombre,
          becarioDocumento: ex.becario.documento,
          eventoNombre: ex.evento?.nombre ?? null,
          motivo: ex.motivo,
          estado: ex.estado,
          observacionAdmin: ex.observacionAdmin,
          soporteNombre: ex.soporteNombre,
          creadoEnTexto: ex.creadoEn.toLocaleDateString('es-CO', {
            timeZone: 'America/Bogota',
          }),
        }))}
        llamados={llamados.map((l) => ({
          id: l.id,
          becarioNombre: l.becario.usuario.nombre,
          becarioDocumento: l.becario.documento,
          eventoNombre: l.evento?.nombre ?? null,
          motivo: l.motivo,
          estado: l.estado,
          motivoAnulacion: l.motivoAnulacion,
          creadoEnTexto: l.creadoEn.toLocaleDateString('es-CO', {
            timeZone: 'America/Bogota',
          }),
        }))}
        actas={actas.map((a) => ({
          id: a.id,
          becarioNombre: a.becario.usuario.nombre,
          becarioDocumento: a.becario.documento,
          numeroCiclo: a.numeroCiclo,
          estado: a.estado,
          observaciones: a.observaciones,
          motivoAnulacion: a.motivoAnulacion,
          creadoEnTexto: a.creadoEn.toLocaleDateString('es-CO', {
            timeZone: 'America/Bogota',
          }),
        }))}
        becarios={becariosActivos.map((b) => ({
          id: b.id,
          nombre: b.usuario.nombre,
          documento: b.documento,
          programa: b.programa,
        }))}
      />
    </section>
  );
}

import { ShieldAlert } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { r2Configurado } from '@/lib/r2';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { PanelDisciplinaBecario } from './PanelDisciplinaBecario';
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

  const selectorPeriodos = (
    <SelectorPeriodoBarra
      rutaBase="/dashboard/disciplina"
      visibles={visibles}
      seleccionadoId={seleccionado?.id}
    />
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
              <span>Excusas y Disciplina</span>
            </h1>
            <p className="mt-1 text-sm text-[#595959]">
              Radica excusas con soporte y consulta tus llamados de atención y actas de
              compromiso del periodo {seleccionado.codigo}.
            </p>
          </div>
          {selectorPeriodos}
        </div>

        <PanelDisciplinaBecario
          periodoCodigo={seleccionado.codigo}
          vigentes={vigentes}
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
          excusas={excusas.map((ex) => ({
            id: ex.id,
            titulo:
              ex.evento?.nombre ??
              (ex.jornadaStaff
                ? `${ex.jornadaStaff.solicitud.nombreEvento} (J${ex.jornadaStaff.orden})`
                : 'Excusa general'),
            motivo: ex.motivo,
            estado: ex.estado,
          }))}
          llamados={llamados.map((l) => ({
            id: l.id,
            titulo:
              l.evento?.nombre ??
              (l.jornadaStaff
                ? `${l.jornadaStaff.solicitud.nombreEvento} (J${l.jornadaStaff.orden})`
                : 'Llamado institucional'),
            motivo: l.motivo,
            estado: l.estado,
            motivoAnulacion: l.motivoAnulacion,
          }))}
          actas={actas.map((a) => ({
            id: a.id,
            numeroCiclo: a.numeroCiclo,
            estado: a.estado,
            observaciones: a.observaciones,
            motivoAnulacion: a.motivoAnulacion,
            emisionDisponible: Boolean(a.fechaGeneracion && !a.revocadaEn),
          }))}
        />
      </section>
    );
  }

  // Vista Directiva OP-A
  const [excusas, llamados, actas, becariosActivos, plantillas] = await Promise.all([
    db.excusa.findMany({
      where: { periodoId: seleccionado.id },
      orderBy: [{ estado: 'asc' }, { creadoEn: 'desc' }],
      include: {
        becario: { select: { documento: true, usuario: { select: { nombre: true } } } },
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
      where: { periodoId: seleccionado.id },
      orderBy: { creadoEn: 'desc' },
      include: {
        becario: { select: { documento: true, usuario: { select: { nombre: true } } } },
        evento: { select: { nombre: true } },
        jornadaStaff: {
          select: {
            orden: true,
            solicitud: { select: { nombreEvento: true } },
          },
        },
        actasVinculadas: {
          select: {
            acta: { select: { fechaGeneracion: true, revocadaEn: true } },
          },
        },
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
    db.plantillaActa.findMany({
      orderBy: { nombre: 'asc' },
      select: {
        id: true,
        nombre: true,
        descripcion: true,
        cuerpoTexto: true,
        activa: true,
      },
    }),
  ]);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <ShieldAlert className="h-7 w-7 text-[#A3161A]" />
            <span>Excusas y Disciplina</span>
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
          jornadaStaffNombre: ex.jornadaStaff
            ? `${ex.jornadaStaff.solicitud.nombreEvento} (J${ex.jornadaStaff.orden})`
            : null,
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
          becarioId: l.becarioId,
          becarioNombre: l.becario.usuario.nombre,
          becarioDocumento: l.becario.documento,
          eventoNombre: l.evento?.nombre ?? null,
          jornadaStaffNombre: l.jornadaStaff
            ? `${l.jornadaStaff.solicitud.nombreEvento} (J${l.jornadaStaff.orden})`
            : null,
          motivo: l.motivo,
          estado: l.estado,
          motivoAnulacion: l.motivoAnulacion,
          vinculadoActaActiva: l.actasVinculadas.some((v) =>
            Boolean(v.acta.fechaGeneracion && !v.acta.revocadaEn),
          ),
          creadoEnTexto: l.creadoEn.toLocaleDateString('es-CO', {
            timeZone: 'America/Bogota',
          }),
        }))}
        actas={actas.map((a) => ({
          id: a.id,
          becarioId: a.becarioId,
          becarioNombre: a.becario.usuario.nombre,
          becarioDocumento: a.becario.documento,
          numeroCiclo: a.numeroCiclo,
          estado: a.estado,
          observaciones: a.observaciones,
          motivoAnulacion: a.motivoAnulacion,
          emitida: Boolean(a.fechaGeneracion),
          revocada: Boolean(a.revocadaEn),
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
        plantillas={plantillas}
      />
    </section>
  );
}

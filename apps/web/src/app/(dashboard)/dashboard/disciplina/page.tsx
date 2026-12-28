import { ShieldAlert } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { r2Configurado } from '@/lib/r2';
import {
  obtenerActasAdmin,
  obtenerActasBecario,
  obtenerLlamadosAdmin,
} from '@/modules/disciplina/queries';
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
        obtenerActasBecario(becario.id, seleccionado.id),
        db.evento.findMany({
          where: {
            estado: 'ACTIVA',
            periodoId: seleccionado.id,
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
            solicitud: { estado: 'APROBADA', periodoId: seleccionado.id },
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
          actas={actas}
        />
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
        jornadaStaff: {
          select: {
            orden: true,
            solicitud: { select: { nombreEvento: true } },
          },
        },
      },
    }),
    obtenerLlamadosAdmin(seleccionado.id, { incluirAnulados: true }),
    obtenerActasAdmin(seleccionado.id, { incluirAnuladas: true }),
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
        periodoCodigo={seleccionado.codigo}
        r2Listo={r2Configurado()}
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
        llamados={llamados}
        actas={actas}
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

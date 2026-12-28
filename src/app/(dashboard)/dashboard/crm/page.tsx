import { Users } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { filtroPeriodoPrisma, resolverPeriodoConsulta } from '@/lib/periodo';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { FormBecario } from './FormBecario';
import { TablaCrmBecarios, type FilaBecarioCrm } from './TablaCrmBecarios';

export const dynamic = 'force-dynamic';

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; periodo?: string }>;
}) {
  const usuario = await requireModule('crm');
  const { q = '', periodo: codigoSolicitado } = await searchParams;
  const termino = q.trim();
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );
  const wherePeriodo = filtroPeriodoPrisma(seleccionado);

  const [becarios, registrosAgrupados, estudiantesHorario] = await Promise.all([
    db.becario.findMany({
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
        dependenciasAsignadas: {
          where: { fechaFin: null },
          take: 1,
          select: { dependencia: { select: { nombre: true } } },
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
      },
      orderBy: { usuario: { nombre: 'asc' } },
    }),
    db.registroHoras.groupBy({
      by: ['becarioId'],
      where: { estado: { not: 'RECHAZADO' }, ...wherePeriodo },
      _sum: { horas: true },
    }),
    db.student.findMany({
      select: { id: true, promo: true, municipio: true },
    }),
  ]);

  const mapaRegistro = new Map(
    registrosAgrupados.map((r) => [r.becarioId, Number(r._sum.horas ?? 0)]),
  );
  const mapaEstudiante = new Map(estudiantesHorario.map((e) => [e.id, e]));

  const filas: FilaBecarioCrm[] = becarios.map((b) => {
    const est = mapaEstudiante.get(b.documento);
    return {
      id: b.id,
      documento: b.documento,
      promocion: b.promocion ?? est?.promo ?? '—',
      promocionRaw: b.promocion,
      programa: b.programa,
      semestre: b.semestre,
      municipio: b.municipio ?? est?.municipio ?? '—',
      municipioRaw: b.municipio ?? est?.municipio ?? null,
      nivelIngles: b.nivelIngles ?? '—',
      nivelInglesRaw: b.nivelIngles,
      telefono: b.telefono,
      horasLlevadas: mapaRegistro.get(b.id) ?? 0,
      horasRequeridas: b.horasRequeridas,
      dependenciaActiva: b.dependenciasAsignadas[0]?.dependencia.nombre ?? 'Sin asignar',
      nombre: b.usuario.nombre,
      email: b.usuario.email ?? '',
      activo: b.usuario.activo,
      motivoDesactivacion: b.usuario.motivoDesactivacion,
      desactivadoEn: b.usuario.desactivadoEn
        ? b.usuario.desactivadoEn.toISOString()
        : null,
    };
  });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <Users className="h-7 w-7 text-[#A3161A]" />
            <span>CRM</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Ficha académica, municipio, nivel de inglés e historial de seguimiento. Filtra por
            columna y ordena haciendo clic en cualquier encabezado.
          </p>
        </div>
        <SelectorPeriodoBarra
          rutaBase="/dashboard/crm"
          visibles={visibles}
          seleccionadoId={seleccionado?.id}
        />
      </div>

      <FormBecario />

      <TablaCrmBecarios filas={filas} busquedaInicial={termino} />
    </section>
  );
}

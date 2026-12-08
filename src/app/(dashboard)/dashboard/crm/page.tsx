import { Users } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { FormBecario } from './FormBecario';
import { TablaCrmBecarios, type FilaBecarioCrm } from './TablaCrmBecarios';

export default async function CrmPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  await requireModule('crm');
  const { q = '' } = await searchParams;
  const termino = q.trim();

  const [becarios, registrosAgrupados, staffAgrupado, estudiantesPromo] =
    await Promise.all([
      db.becario.findMany({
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
        },
        orderBy: { usuario: { nombre: 'asc' } },
      }),
      db.registroHoras.groupBy({
        by: ['becarioId'],
        where: { estado: 'APROBADO' },
        _sum: { horas: true },
      }),
      db.asignacionStaff.groupBy({
        by: ['becarioId'],
        _sum: { horas: true },
      }),
      db.student.findMany({
        select: { id: true, promo: true },
      }),
    ]);

  const mapaRegistro = new Map(
    registrosAgrupados.map((r) => [r.becarioId, Number(r._sum.horas ?? 0)]),
  );
  const mapaStaff = new Map(
    staffAgrupado.map((s) => [s.becarioId, Number(s._sum.horas ?? 0)]),
  );
  const mapaPromo = new Map(estudiantesPromo.map((e) => [e.id, e.promo]));

  const filas: FilaBecarioCrm[] = becarios.map((b) => ({
    id: b.id,
    documento: b.documento,
    promocion: b.promocion ?? mapaPromo.get(b.documento) ?? '—',
    promocionRaw: b.promocion,
    programa: b.programa,
    semestre: b.semestre,
    telefono: b.telefono,
    horasLlevadas: (mapaRegistro.get(b.id) ?? 0) + (mapaStaff.get(b.id) ?? 0),
    horasRequeridas: b.horasRequeridas,
    servicioPeriodoLectivo: b.servicioPeriodoLectivo,
    nombre: b.usuario.nombre,
    email: b.usuario.email ?? '',
    activo: b.usuario.activo,
    motivoDesactivacion: b.usuario.motivoDesactivacion,
    desactivadoEn: b.usuario.desactivadoEn
      ? b.usuario.desactivadoEn.toISOString()
      : null,
  }));

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
          <Users className="h-7 w-7 text-[#A3161A]" />
          <span>CRM de becarios CUC</span>
        </h1>
        <p className="mt-1 text-sm text-[#595959]">
          Ficha académica e historial de seguimiento. Filtra por columna y ordena haciendo
          clic en cualquier encabezado.
        </p>
      </div>

      <FormBecario />

      <TablaCrmBecarios filas={filas} busquedaInicial={termino} />
    </section>
  );
}

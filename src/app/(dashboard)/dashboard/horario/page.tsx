import { getAllStudentsWithSchedules } from '@/modules/horario/actions';
import { DIAS, HORAS } from '@/modules/horario/constants';
import HorarioWorkspace from '@/modules/horario/components/HorarioWorkspace';

export const dynamic = 'force-dynamic';

export default async function HorarioPage({
  searchParams,
}: {
  searchParams: Promise<{ dia?: string; inicio?: string; fin?: string }>;
}) {
  const [{ dia, inicio, fin }, allStudents] = await Promise.all([
    searchParams,
    getAllStudentsWithSchedules(),
  ]);

  const prom = Array.from(
    new Set(
      allStudents
        .map((s) => s.promo)
        .filter((p): p is string => Boolean(p && p.trim() !== '')),
    ),
  )
    .sort()
    .reverse();

  const diaValido = dia && DIAS.includes(dia.toUpperCase()) ? dia.toUpperCase() : undefined;
  const inicioValido = inicio && HORAS.includes(inicio) ? inicio : undefined;
  const finValido = fin && HORAS.includes(fin) ? fin : undefined;

  return (
    <HorarioWorkspace
      initPromociones={prom}
      initAllStudents={allStudents}
      initialSection="disponibilidad"
      initialDia={diaValido}
      initialInicio={inicioValido}
      initialFin={finValido}
    />
  );
}

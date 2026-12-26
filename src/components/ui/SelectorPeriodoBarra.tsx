import Link from 'next/link';

export function SelectorPeriodoBarra({
  rutaBase,
  visibles,
  seleccionadoId,
}: {
  rutaBase: string;
  visibles: { id: string; codigo: string; activo: boolean }[];
  seleccionadoId?: string | null;
}) {
  if (visibles.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span className="text-xs font-bold text-[#595959] mr-1">Periodo:</span>
      {visibles.map((p) => {
        const activo = seleccionadoId === p.id;
        return (
          <Link
            key={p.id}
            href={`${rutaBase}?periodo=${p.codigo}`}
            aria-current={activo ? 'page' : undefined}
            className={`rounded-full border px-3 py-1 text-xs font-bold transition-colors ${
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
}

export function BarraProgreso({ porcentaje }: { porcentaje: number }) {
  const safePct = Math.max(0, Math.min(100, porcentaje));
  const barColor =
    safePct >= 100
      ? 'bg-[#078930]'
      : safePct >= 50
        ? 'bg-[#C9A227]'
        : 'bg-[#A3161A]';

  return (
    <div
      role="progressbar"
      aria-valuenow={safePct}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={`Avance del ${safePct}%`}
      className="h-2.5 w-full rounded-full bg-neutral-200/80 overflow-hidden"
    >
      <div
        className={`h-full rounded-full transition-[width,background-color] duration-500 ease-out ${barColor}`}
        style={{ width: `${safePct}%` }}
      />
    </div>
  );
}
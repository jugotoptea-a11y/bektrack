import { CheckCircle2, Clock } from 'lucide-react';
import { requireModule } from '@/lib/guards';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { resumenHorasListado } from '@/modules/horas/queries';
import { BarraProgreso } from '@/components/ui/BarraProgreso';
import { SelectorPeriodoBarra } from '@/components/ui/SelectorPeriodoBarra';
import { TablaConteoHoras, type FilaConteoHoras } from './TablaConteoHoras';

export const dynamic = 'force-dynamic';

export default async function ConteoHorasPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const usuario = await requireModule('conteoHoras');
  const esBecario = usuario.rol === 'BECARIO';
  const { periodo: codigoSolicitado } = await searchParams;
  const { visibles, seleccionado } = await resolverPeriodoConsulta(
    usuario.rol,
    codigoSolicitado,
  );

  const selectorPeriodos = (
    <SelectorPeriodoBarra
      rutaBase="/dashboard/conteo-horas"
      visibles={visibles}
      seleccionadoId={seleccionado?.id}
    />
  );

  const resumenes = await resumenHorasListado(
    esBecario ? usuario.id : undefined,
    seleccionado?.id ?? null,
  );

  if (esBecario) {
    const mio = resumenes[0];
    return (
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
              <Clock className="h-7 w-7 text-[#A3161A]" />
              <span>Conteo de horas</span>
            </h1>
            <p className="mt-1 text-sm text-[#595959]">
              Seguimiento personal de tus horas de servicio social registradas frente a tu meta
              {seleccionado ? ` en el periodo ${seleccionado.codigo}` : ''}.
            </p>
          </div>
          {selectorPeriodos}
        </div>

        {!mio ? (
          <div className="rounded-xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 text-sm text-[#595959]">
            Tu cuenta aún no tiene ficha de becario asociada.
          </div>
        ) : (
          <div className="rounded-2xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-[#262626]">
                  {mio.becario.usuario.nombre}
                </h2>
                <p className="text-xs text-[#595959]">
                  Doc: <strong className="font-mono">{mio.becario.documento}</strong> ·{' '}
                  {mio.becario.programa || 'Sin programa registrado'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-3xl font-extrabold text-[#A3161A]">
                  {mio.porcentaje}%
                </p>
                <p className="text-xs font-bold text-[#595959]">
                  {mio.total} / {mio.requeridas} horas sociales
                </p>
              </div>
            </div>

            <BarraProgreso porcentaje={mio.porcentaje} />

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-xl bg-[#078930]/5 border border-[#078930]/25 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#078930] flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4" />
                  Horas registradas
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#262626]">
                  {mio.horasRegistro} h
                </p>
                <p className="text-xs text-[#595959]">
                  Acreditadas por tu dependencia asignada
                </p>
              </div>

              <div className="rounded-xl bg-[#F7F7F7] border border-[#CCCCCC]/70 p-4">
                <p className="text-xs font-bold uppercase tracking-wider text-[#595959] flex items-center gap-1.5">
                  <Clock className="h-4 w-4 text-[#A3161A]" />
                  Horas pendientes
                </p>
                <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#262626]">
                  {Math.max(0, mio.requeridas - mio.total)} h
                </p>
                <p className="text-xs text-[#595959]">
                  Para completar tu meta de {mio.requeridas} h
                </p>
              </div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // Vista Directiva OP-A: tabla institucional consolidada con multi-orden y autofiltros
  const filas: FilaConteoHoras[] = resumenes.map((r) => ({
    id: r.becario.id,
    documento: r.becario.documento,
    nombre: r.becario.usuario.nombre,
    activo: r.becario.usuario.activo,
    promocion: r.becario.promocion,
    programa: r.becario.programa,
    horasRegistro: r.horasRegistro,
    requeridas: r.requeridas,
    porcentaje: r.porcentaje,
    ratioReal: r.requeridas > 0 ? r.horasRegistro / r.requeridas : 0,
  }));

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
            <Clock className="h-7 w-7 text-[#A3161A]" />
            <span>Conteo de horas</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Avance consolidado de horas de servicio social registradas por becario
            {seleccionado ? ` en el periodo ${seleccionado.codigo}` : ''}.
          </p>
        </div>
        {selectorPeriodos}
      </div>

      {filas.length === 0 ? (
        <div className="rounded-xl bg-white p-6 shadow-sm border border-[#CCCCCC]/70 text-sm text-[#595959]">
          No hay becarios registrados aún.
        </div>
      ) : (
        <TablaConteoHoras filas={filas} />
      )}
    </section>
  );
}

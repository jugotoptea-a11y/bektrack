import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { ArrowLeft, ScanLine } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { Escaner } from '@/modules/asistencia/components/Escaner';

export default async function EscanearEventoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const usuario = await requireModule('eventos');
  if (usuario.rol !== 'ADMIN') redirect('/dashboard/eventos');
  const { id } = await params;
  const evento = await db.evento.findUnique({ where: { id } });
  if (!evento) notFound();

  return (
    <section className="mx-auto max-w-xl space-y-4">
      <Link
        href="/dashboard/eventos"
        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#595959] hover:text-[#A3161A]"
      >
        <ArrowLeft className="h-4 w-4" /> Volver a eventos
      </Link>
      <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
        <ScanLine className="h-7 w-7 text-[#A3161A]" />
        <span>{evento.nombre}</span>
      </h1>
      <Escaner eventoId={evento.id} />
    </section>
  );
}

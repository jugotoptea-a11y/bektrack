import { notFound } from 'next/navigation';
import { requireModule } from '@/lib/guards';
import { db } from '@/lib/db';
import { CerrarJornada } from './CerrarJornada';

export default async function JornadaPage({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireModule('disciplina');
  if (usuario.rol !== 'ADMIN') notFound();
  const { id } = await params;
  const jornada = await db.solicitudStaffJornada.findUnique({
    where: { id },
    include: {
      solicitud: { include: { dependencia: true } },
      becarios: { include: { becario: { include: { usuario: true } } } },
    },
  });
  if (!jornada || jornada.solicitud.estado !== 'APROBADA') notFound();
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-bold">{jornada.solicitud.nombreEvento} · Jornada {jornada.orden}</h1>
      <p>{jornada.solicitud.dependencia.nombre} · {jornada.fecha.toLocaleDateString('es-CO', { timeZone: 'America/Bogota' })} · {jornada.horaInicio} – {jornada.horaFin}</p>
      <CerrarJornada id={id} becarios={jornada.becarios.map(b => ({
        id: b.becarioId, nombre: b.becario.usuario.nombre,
      }))} />
    </section>
  );
}

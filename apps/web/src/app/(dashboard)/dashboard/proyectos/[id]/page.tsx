import { notFound, redirect } from 'next/navigation';
import { requireModule } from '@/lib/guards';
import { requireProjectRole } from '@/modules/proyectos/auth';
import { ProyectoDetalleView } from '@/components/proyectos/ProyectoDetalleView';

export const dynamic = 'force-dynamic';

export default async function ProyectoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const usuario = await requireModule('proyectos');
  if (usuario.rol !== 'ADMIN' && usuario.rol !== 'BECARIO') redirect('/dashboard');
  const { id } = await params;
  const acceso = await requireProjectRole(usuario.id, id, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!acceso.ok) notFound();

  return (
    <ProyectoDetalleView
      id={id}
      usuario={{ id: usuario.id, rol: usuario.rol }}
      acceso={acceso}
      modoModal={false}
    />
  );
}

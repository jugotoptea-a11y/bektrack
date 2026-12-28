import { notFound, redirect } from 'next/navigation';
import { requireModule } from '@/lib/guards';
import { requireProjectRole } from '@/modules/proyectos/auth';
import { ModalRutaProyecto } from '@/components/proyectos/ModalRutaProyecto';
import { ProyectoDetalleView } from '@/components/proyectos/ProyectoDetalleView';

export const dynamic = 'force-dynamic';

export default async function ProyectoModalPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (id === 'carga') return null;

  const usuario = await requireModule('proyectos');
  if (usuario.rol !== 'ADMIN' && usuario.rol !== 'BECARIO') redirect('/dashboard');

  const acceso = await requireProjectRole(usuario.id, id, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!acceso.ok) notFound();

  return (
    <ModalRutaProyecto proyectoId={id}>
      <ProyectoDetalleView
        id={id}
        usuario={{ id: usuario.id, rol: usuario.rol }}
        acceso={acceso}
        modoModal
      />
    </ModalRutaProyecto>
  );
}

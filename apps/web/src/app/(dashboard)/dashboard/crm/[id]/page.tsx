import { notFound } from 'next/navigation';
import { obtenerFichaBecario } from '@/modules/crm/actions';
import { FichaBecarioDetalle } from '../FichaBecarioDetalle';

export default async function FichaBecarioPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const res = await obtenerFichaBecario(id);
  if (!res.ok) notFound();

  return <FichaBecarioDetalle data={res.data} />;
}

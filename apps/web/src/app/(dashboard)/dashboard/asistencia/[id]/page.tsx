import { redirect } from 'next/navigation';

export default async function AsistenciaDetalleRedirectPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  redirect(`/dashboard/eventos/${id}`);
}

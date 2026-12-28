'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { auth } from '@/auth';
import { cambiarClaveService } from './service';

export async function cambiarMiClave(_prev: string | undefined, form: FormData) {
  const session = await auth();
  if (!session?.user) redirect('/login');

  const res = await cambiarClaveService(
    {
      id: session.user.id,
      rol: session.user.rol,
      name: session.user.name,
      email: session.user.email,
    },
    Object.fromEntries(form),
  );

  if (!res.ok) return res.error.message;
  revalidatePath('/dashboard', 'layout');
  return res.data.mensaje;
}

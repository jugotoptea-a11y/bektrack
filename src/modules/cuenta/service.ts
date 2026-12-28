import bcrypt from 'bcryptjs';
import { ChangePasswordRequestSchema } from '@/lib/contracts-bridge';
import { db } from '@/lib/db';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import { revocarSesionesMovilesUsuario } from '@/lib/mobile-auth';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';

export interface CambioClaveResultado {
  ok: true;
  mensaje: string;
  debeCambiarClave: false;
}

/**
 * Cambia la contraseña del usuario autenticado, incrementa `tokenVersion`
 * y revoca sus sesiones móviles activas para impedir uso de tokens previos.
 */
export async function cambiarClaveService(
  actor: ActorContext,
  input: unknown,
): Promise<ServiceResult<CambioClaveResultado>> {
  const parsed = ChangePasswordRequestSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
      if (!fieldErrors[key]) fieldErrors[key] = [];
      fieldErrors[key].push(issue.message);
    }
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Revisa los datos.',
      fieldErrors,
    );
  }

  const usuario = await db.usuario.findUnique({
    where: { id: actor.id },
    select: { id: true, passwordHash: true },
  });
  if (!usuario || !(await bcrypt.compare(parsed.data.actual, usuario.passwordHash))) {
    return fail('VALIDATION_ERROR', 'La contraseña actual no es correcta.', {
      actual: ['La contraseña actual no es correcta.'],
    });
  }

  const passwordHash = await bcrypt.hash(parsed.data.nueva, 10);
  await db.$transaction(async (tx) => {
    await tx.usuario.update({
      where: { id: usuario.id },
      data: {
        passwordHash,
        debeCambiarClave: false,
        tokenVersion: { increment: 1 },
      },
    });
    await revocarSesionesMovilesUsuario(tx, usuario.id);
  });

  invalidarEstadoUsuarios(usuario.id);
  return ok({
    ok: true,
    mensaje: 'Contraseña actualizada.',
    debeCambiarClave: false,
  });
}

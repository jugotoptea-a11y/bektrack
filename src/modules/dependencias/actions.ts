'use server';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import { requireModule } from '@/lib/guards';

const CLAVE_INICIAL_DEPENDENCIA = 'dependencia2026';

const perfil = z.object({
    nombre: z.string().trim().min(1),
    responsable: z.string().trim().min(1),
    email: z.string().trim().toLowerCase().email(),
});
const ruta = '/dashboard/dependencias';

export async function guardarDependencia(
    id: string | null,
    _prev: string | undefined,
    form: FormData,
) {
    await requireModule('dependencias');
    const datos = perfil.safeParse(Object.fromEntries(form));
    if (!datos.success) return 'Revisa el nombre, el responsable y el correo.';
    const { nombre } = datos.data;
    const esInstitucional =
        form.get('esInstitucional') === 'on' || form.get('esInstitucional') === 'true';
    let claveInicial: string | null = id ? null : CLAVE_INICIAL_DEPENDENCIA;
    try {
        await db.$transaction(async (tx) => {
            const anterior = id ? await tx.dependencia.findUniqueOrThrow({ where: { id } }) : null;
            if (id && !anterior?.usuarioId) {
                claveInicial = CLAVE_INICIAL_DEPENDENCIA;
            }
            const usuario = anterior?.usuarioId
                ? await tx.usuario.update({
                    where: { id: anterior.usuarioId, rol: 'DEPENDENCIA' },
                    data: { nombre },
                })
                : await tx.usuario.create({
                    data: {
                        nombre,
                        rol: 'DEPENDENCIA',
                        passwordHash: await bcrypt.hash(CLAVE_INICIAL_DEPENDENCIA, 10),
                        debeCambiarClave: true,
                    },
                });
            const data = { ...datos.data, esInstitucional, usuarioId: usuario.id };
            if (id) await tx.dependencia.update({ where: { id }, data });
            else await tx.dependencia.create({ data });
        });
    } catch (e) {
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
            const target = Array.isArray(e.meta?.target) ? (e.meta.target as string[]) : [];
            if (target.includes('email')) {
                const email = datos.data.email;
                const existente = await db.dependencia.findUnique({
                    where: { email },
                    select: { nombre: true, activa: true },
                });
                return existente
                    ? `El correo ${email} ya está asignado a "${existente.nombre}"${existente.activa ? '' : ' (dependencia inactiva)'}.`
                    : `El correo ${email} ya está en uso.`;
            }
            return 'El nombre de la dependencia ya está en uso.';
        }
        throw e;
    }
    invalidarEstadoUsuarios();
    revalidatePath(ruta);
    revalidatePath('/dashboard/solicitudes-staff');
    revalidatePath('/dashboard/registro-horas');
    return claveInicial
        ? `Dependencia creada. Acceso con el correo registrado y clave inicial: ${claveInicial}.`
        : 'Perfil actualizado.';
}

export async function cambiarClave(id: string | null, _prev: string | undefined, form: FormData) {
    await requireModule('dependencias');
    const clave = form.get('password');
    const claveLimpia = typeof clave === 'string' ? clave.trim() : '';
    if (claveLimpia.length < 8 || Buffer.byteLength(claveLimpia) > 72)
        return 'La contraseña debe tener entre 8 caracteres y 72 bytes.';
    const passwordHash = await bcrypt.hash(claveLimpia, 10);
    const result = await db.usuario.updateMany({
        where: { rol: 'DEPENDENCIA', dependencia: { is: id === null ? {} : { id } } },
        data: { passwordHash, debeCambiarClave: true },
    });
    invalidarEstadoUsuarios();
    return 'Contraseña actualizada en ' + result.count + ' perfil(es).';
}

export async function alternarActiva(
    id: string,
    desactivar: boolean,
    motivo?: string,
): Promise<{ ok: boolean; mensaje?: string }> {
    await requireModule('dependencias');
    const motivoLimpio = motivo?.trim() ?? '';
    if (desactivar && motivoLimpio.length < 3) {
        return {
            ok: false,
            mensaje: 'Explica el motivo de la desactivación (mínimo 3 caracteres).',
        };
    }

    await db.$transaction(async (tx) => {
        const dep = await tx.dependencia.findFirst({
            where: { id, usuarioId: { not: null } },
            select: { id: true, usuarioId: true },
        });
        if (!dep || !dep.usuarioId) return;

        await tx.dependencia.update({
            where: { id: dep.id },
            data: { activa: !desactivar },
        });
        await tx.usuario.update({
            where: { id: dep.usuarioId },
            data: desactivar
                ? {
                      activo: false,
                      motivoDesactivacion: motivoLimpio,
                      desactivadoEn: new Date(),
                  }
                : {
                      activo: true,
                      motivoDesactivacion: null,
                      desactivadoEn: null,
                  },
        });
    });
    invalidarEstadoUsuarios();
    revalidatePath(ruta);
    return { ok: true };
}

export async function eliminarPerfil(id: string) {
    await requireModule('dependencias');
    await db.$transaction(async (tx) => {
        const d = await tx.dependencia.findUnique({
            where: { id },
            include: { _count: { select: { registros: true, solicitudesStaff: true } } },
        });
        if (!d) return;
        if (d._count.registros > 0 || d._count.solicitudesStaff > 0) {
            await tx.dependencia.update({
                where: { id },
                data: { activa: false, usuarioId: null, email: null },
            });
        } else {
            await tx.dependencia.delete({ where: { id } });
        }
        if (d.usuarioId) await tx.usuario.delete({ where: { id: d.usuarioId, rol: 'DEPENDENCIA' } });
    });
    invalidarEstadoUsuarios();
    revalidatePath(ruta);
}

export async function asignarBecarioDependencia(
    dependenciaId: string,
    becarioId: string,
) {
    await requireModule('dependencias');
    if (!dependenciaId || !becarioId) return;
    await db.asignacionDependencia.upsert({
        where: {
            dependenciaId_becarioId: { dependenciaId, becarioId },
        },
        update: {},
        create: { dependenciaId, becarioId },
    });
    revalidatePath(ruta);
    revalidatePath('/dashboard/registro-horas');
}

export async function quitarBecarioDependencia(
    dependenciaId: string,
    becarioId: string,
) {
    await requireModule('dependencias');
    if (!dependenciaId || !becarioId) return;
    await db.asignacionDependencia.deleteMany({
        where: { dependenciaId, becarioId },
    });
    revalidatePath(ruta);
    revalidatePath('/dashboard/registro-horas');
}

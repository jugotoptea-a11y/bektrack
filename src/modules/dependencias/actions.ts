'use server';
import bcrypt from 'bcryptjs';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import {
    MAX_PASSWORD_BYTES,
    MIN_PASSWORD_LENGTH,
    utf8ByteLength,
} from '@/lib/contracts-bridge';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import {
    revocarSesionesMovilesUsuario,
    revocarSesionesMovilesUsuarios,
} from '@/lib/mobile-auth';
import {
    fechaYmdBogota,
    hoyBogotaYmd,
    parseFechaBogota,
} from '@/lib/fechas';
import { requireModule } from '@/lib/guards';
import { obtenerPeriodoActivoOpcional } from '@/lib/periodo';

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
    if (claveLimpia.length < MIN_PASSWORD_LENGTH || utf8ByteLength(claveLimpia) > MAX_PASSWORD_BYTES)
        return 'La contraseña debe tener entre 8 caracteres y 72 bytes.';
    const passwordHash = await bcrypt.hash(claveLimpia, 10);
    const where = { rol: 'DEPENDENCIA' as const, dependencia: { is: id === null ? {} : { id } } };
    const result = await db.$transaction(async (tx) => {
        const usuarios = await tx.usuario.findMany({ where, select: { id: true } });
        const upd = await tx.usuario.updateMany({
            where,
            data: { passwordHash, debeCambiarClave: true, tokenVersion: { increment: 1 } },
        });
        await revocarSesionesMovilesUsuarios(
            tx,
            usuarios.map((u) => u.id),
        );
        return upd;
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
                      tokenVersion: { increment: 1 },
                  }
                : {
                      activo: true,
                      motivoDesactivacion: null,
                      desactivadoEn: null,
                  },
        });
        if (desactivar) {
            await revocarSesionesMovilesUsuario(tx, dep.usuarioId);
        }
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

export type ResultadoTrasladoDependencia = {
    ok: boolean;
    mensaje: string;
};

export async function trasladarBecarioDependencia(input: {
    becarioId: string;
    dependenciaId: string;
    fechaEfectiva: string;
    motivoCambio?: string;
    periodoId?: string | null;
}): Promise<ResultadoTrasladoDependencia> {
    await requireModule('dependencias');
    const becarioId = input.becarioId?.trim();
    const dependenciaId = input.dependenciaId?.trim();
    const fechaYmd = input.fechaEfectiva?.trim();
    const motivoCambio = input.motivoCambio?.trim() || null;

    if (!becarioId || !dependenciaId) {
        return { ok: false, mensaje: 'Selecciona un becario y una dependencia válidos.' };
    }
    if (!fechaYmd || !/^\d{4}-\d{2}-\d{2}$/.test(fechaYmd)) {
        return { ok: false, mensaje: 'La fecha efectiva no es válida (usa YYYY-MM-DD).' };
    }
    const hoyYmd = hoyBogotaYmd();
    if (fechaYmd > hoyYmd) {
        return {
            ok: false,
            mensaje: 'No se permiten traslados con fecha futura; usa una fecha pasada o de hoy.',
        };
    }

    const fechaEfectiva = parseFechaBogota(fechaYmd);
    if (Number.isNaN(fechaEfectiva.getTime())) {
        return { ok: false, mensaje: 'La fecha efectiva no corresponde a una fecha calendario real.' };
    }

    const periodoIdFinal =
        input.periodoId !== undefined
            ? input.periodoId
            : (await obtenerPeriodoActivoOpcional())?.id ?? null;

    try {
        const resultado = await db.$transaction(async (tx) => {
            await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`asignacion_dep\0${becarioId}`}, 0))`;

            const activa = await tx.asignacionDependencia.findFirst({
                where: { becarioId, fechaFin: null },
                orderBy: { creadoEn: 'desc' },
            });

            if (activa) {
                if (activa.dependenciaId === dependenciaId) {
                    return {
                        ok: false,
                        mensaje: 'El becario ya está asignado a esa dependencia de Servicio Social.',
                    } as const;
                }
                const inicioActivaYmd = fechaYmdBogota(activa.fechaInicio);
                if (fechaYmd < inicioActivaYmd) {
                    return {
                        ok: false,
                        mensaje: `La fecha efectiva (${fechaYmd}) no puede ser anterior al inicio actual (${inicioActivaYmd}).`,
                    } as const;
                }
            }

            const hitoPosterior = await tx.asignacionDependencia.findFirst({
                where: {
                    becarioId,
                    fechaFin: { not: null, gt: fechaEfectiva },
                },
                select: { id: true, fechaFin: true },
            });
            if (hitoPosterior) {
                return {
                    ok: false,
                    mensaje: 'La fecha efectiva se solapa con un historial cerrado posterior.',
                } as const;
            }

            if (activa) {
                const fechaFinCierre =
                    fechaEfectiva < activa.fechaInicio ? activa.fechaInicio : fechaEfectiva;
                const cerrado = await tx.asignacionDependencia.updateMany({
                    where: { id: activa.id, fechaFin: null },
                    data: {
                        fechaFin: fechaFinCierre,
                        motivoCambio: motivoCambio ?? activa.motivoCambio ?? 'Traslado de dependencia',
                    },
                });
                if (cerrado.count !== 1) {
                    return {
                        ok: false,
                        mensaje: 'La asignación activa cambió concurrentemente. Intenta de nuevo.',
                    } as const;
                }
            }

            const fechaInicioNueva =
                activa && fechaEfectiva < activa.fechaInicio ? activa.fechaInicio : fechaEfectiva;

            await tx.asignacionDependencia.create({
                data: {
                    dependenciaId,
                    becarioId,
                    periodoId: periodoIdFinal,
                    fechaInicio: fechaInicioNueva,
                    fechaFin: null,
                    motivoCambio,
                },
            });

            return {
                ok: true,
                mensaje: activa
                    ? 'Becario trasladado correctamente. El hito anterior quedó cerrado.'
                    : 'Becario asignado correctamente a la dependencia.',
            } as const;
        });

        if (resultado.ok) {
            revalidatePath(ruta);
            revalidatePath('/dashboard/registro-horas');
            revalidatePath('/dashboard/crm');
            revalidatePath(`/dashboard/crm/${becarioId}`);
            revalidatePath('/dashboard');
        }
        return resultado;
    } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
            return {
                ok: false,
                mensaje: 'Conflicto concurrente: el becario ya posee una dependencia activa.',
            };
        }
        throw error;
    }
}

export async function asignarBecarioDependencia(
    dependenciaId: string,
    becarioId: string,
): Promise<ResultadoTrasladoDependencia> {
    return trasladarBecarioDependencia({
        becarioId,
        dependenciaId,
        fechaEfectiva: hoyBogotaYmd(),
    });
}

export async function quitarBecarioDependencia(
    dependenciaId: string,
    becarioId: string,
) {
    await requireModule('dependencias');
    if (!dependenciaId || !becarioId) return;
    const hoyNorm = parseFechaBogota(hoyBogotaYmd()) ?? new Date();
    await db.$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`asignacion_dep\0${becarioId}`}, 0))`;
        const activas = await tx.asignacionDependencia.findMany({
            where: { dependenciaId, becarioId, fechaFin: null },
            select: { id: true, fechaInicio: true },
        });
        for (const a of activas) {
            const fechaFinCierre = hoyNorm < a.fechaInicio ? a.fechaInicio : hoyNorm;
            await tx.asignacionDependencia.updateMany({
                where: { id: a.id, fechaFin: null },
                data: { fechaFin: fechaFinCierre },
            });
        }
    });
    revalidatePath(ruta);
    revalidatePath('/dashboard/registro-horas');
    revalidatePath('/dashboard/crm');
    revalidatePath(`/dashboard/crm/${becarioId}`);
    revalidatePath('/dashboard');
}

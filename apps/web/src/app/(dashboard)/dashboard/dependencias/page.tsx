import { Building2 } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import {
    FormDependencia,
    FormClave,
} from './FormDependencia';
import { ImportadorDependencias } from './ImportadorDependencias';
import { TablaDependencias } from './TablaDependencias';

export default async function DependenciasPage() {
    await requireModule('dependencias');
    const [dependencias, becariosDB] = await Promise.all([
        db.dependencia.findMany({
            where: {
                OR: [
                    { activa: true },
                    { usuarioId: { not: null } },
                    { email: { not: null } },
                ],
            },
            include: {
                usuario: {
                    select: { motivoDesactivacion: true, desactivadoEn: true },
                },
                _count: { select: { registros: true } },
                becarios: {
                    where: { fechaFin: null },
                    select: {
                        becario: {
                            select: {
                                id: true,
                                documento: true,
                                programa: true,
                                usuario: { select: { nombre: true } },
                            },
                        },
                    },
                    orderBy: { becario: { usuario: { nombre: 'asc' } } },
                },
            },
            orderBy: { nombre: 'asc' },
        }),
        db.becario.findMany({
            where: { usuario: { activo: true } },
            select: {
                id: true,
                documento: true,
                programa: true,
                usuario: { select: { nombre: true } },
            },
            orderBy: { usuario: { nombre: 'asc' } },
        }),
    ]);

    const todosBecarios = becariosDB.map((b) => ({
        id: b.id,
        documento: b.documento,
        nombre: b.usuario.nombre,
        programa: b.programa,
    }));

    return (
        <section className="space-y-6">
            <div>
                <h1 className="text-2xl font-extrabold text-[#262626] flex items-center gap-2.5">
                    <Building2 className="h-7 w-7 text-[#A3161A]" />
                    <span>Dependencias activas</span>
                </h1>
                <p className="mt-1 text-sm text-[#595959]">
                    Unidades académicas y administrativas de la CUC habilitadas para el registro de horas
                    sociales.
                </p>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
                <FormDependencia />
                <FormClave />
            </div>

            <ImportadorDependencias />

            <TablaDependencias
                dependencias={dependencias.map((d) => ({
                    id: d.id,
                    nombre: d.nombre,
                    responsable: d.responsable,
                    email: d.email,
                    esInstitucional: d.esInstitucional,
                    activa: d.activa,
                    tieneUsuario: Boolean(d.usuarioId),
                    motivoDesactivacion: d.usuario?.motivoDesactivacion ?? null,
                    registrosCount: d._count.registros,
                    asignados: d.becarios.map((a) => ({
                        id: a.becario.id,
                        documento: a.becario.documento,
                        nombre: a.becario.usuario.nombre,
                        programa: a.becario.programa,
                    })),
                }))}
                todosBecarios={todosBecarios}
            />
        </section>
    );
}
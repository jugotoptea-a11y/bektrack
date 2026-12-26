import { Building2 } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import {
    FormDependencia,
    FormClave,
    AdministrarDependencia,
    BotonEstadoDependencia,
} from './FormDependencia';
import { ImportadorDependencias } from './ImportadorDependencias';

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
                    <span>Perfiles de dependencias</span>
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

            <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
                <table className="w-full text-left text-sm">
                    <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70 text-xs font-bold uppercase text-[#595959]">
                        <tr>
                            <th className="p-3.5">Nombre</th>
                            <th className="p-3.5">Responsable</th>
                            <th className="p-3.5">Correo</th>
                            <th className="p-3.5">Becarios asignados</th>
                            <th className="p-3.5">Registros</th>
                            <th className="p-3.5">Estado</th>
                            <th className="p-3.5 text-right">Acción</th>
                        </tr>
                    </thead>
                    <tbody>
                        {dependencias.length === 0 ? (
                            <tr>
                                <td colSpan={7} className="p-8 text-center text-sm text-[#595959]">
                                    No hay dependencias registradas todavía. Crea una arriba o importa un archivo CSV/Excel.
                                </td>
                            </tr>
                        ) : dependencias.map((d) => {
                            const asignados = d.becarios.map((a) => ({
                                id: a.becario.id,
                                documento: a.becario.documento,
                                nombre: a.becario.usuario.nombre,
                                programa: a.becario.programa,
                            }));
                            return (
                                <tr key={d.id} className="border-t border-[#CCCCCC]/50 hover:bg-[#F7F7F7]/50">
                                    <td className="p-3.5 font-bold text-[#262626]">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <span>{d.nombre}</span>
                                            {d.esInstitucional && (
                                                <span className="rounded-full bg-[#A3161A] px-2 py-0.5 text-[10px] font-extrabold text-white">
                                                    OP-A
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="p-3.5 text-[#595959]">{d.responsable}</td>
                                    <td className="p-3.5 text-[#595959]">{d.email}</td>
                                    <td className="p-3.5">
                                        <span className="inline-block rounded-full bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-bold text-[#A3161A]">
                                            {asignados.length} asignado(s)
                                        </span>
                                        {asignados.length > 0 && (
                                            <p className="mt-1 text-xs text-[#595959] max-w-xs truncate">
                                                {asignados.map((b) => b.nombre).join(', ')}
                                            </p>
                                        )}
                                    </td>
                                    <td className="p-3.5 font-semibold">{d._count.registros}</td>
                                    <td className="p-3.5">
                                        <span
                                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${d.activa ? 'bg-[#078930]/15 text-[#078930]' : 'bg-[#595959]/15 text-[#595959]'
                                                }`}
                                        >
                                            {d.activa ? 'Activa' : 'Inactiva'}
                                        </span>
                                        {!d.activa && d.usuario?.motivoDesactivacion && (
                                            <p className="mt-1 text-[11px] font-medium text-[#A3161A] max-w-[200px]">
                                                Motivo: {d.usuario.motivoDesactivacion}
                                            </p>
                                        )}
                                    </td>
                                    <td className="p-3.5 text-right">
                                        <AdministrarDependencia
                                            perfil={{
                                                id: d.id,
                                                nombre: d.nombre,
                                                responsable: d.responsable,
                                                email: d.email,
                                                esInstitucional: d.esInstitucional,
                                            }}
                                            tieneUsuario={Boolean(d.usuarioId)}
                                            becariosAsignados={asignados}
                                            todosBecarios={todosBecarios}
                                        />
                                        {d.usuarioId && (
                                            <BotonEstadoDependencia
                                                id={d.id}
                                                activa={d.activa}
                                            />
                                        )}
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
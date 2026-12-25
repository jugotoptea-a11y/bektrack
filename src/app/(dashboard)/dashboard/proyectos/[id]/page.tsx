import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { requireModule } from '@/lib/guards';
import { db } from '@/lib/db';
import { requireProjectRole } from '@/modules/proyectos/auth';
import { detalleProyecto } from '@/modules/proyectos/queries';
import {
  actualizarEstadoProyecto, archivarProyecto, crearEtapa, desvincularMiembro, editarEtapa, editarProyecto, eliminarEtapa,
  enviarEtapaARevision, revisarEtapa, subirEvidencia, vincularMiembro,
} from '@/modules/proyectos/actions';
import { actualizarEstadoProyectoTarea, crearProyectoTarea } from '@/modules/proyectos/tareas';
import { fechaYmdBogota } from '@/modules/asistencia/queries';
import { esVencida } from '@/lib/proyecto-fechas';
import { CamposProyecto } from '@/components/proyectos/CamposProyecto';
import { FormularioProyecto, ImprimirProyecto, OperacionProyecto, PestañasProyecto } from '@/components/proyectos/ControlesProyecto';
import { EstadoProyecto } from '@prisma/client';

export const dynamic = 'force-dynamic';

export default async function ProyectoPage({ params }: { params: Promise<{ id: string }> }) {
  const usuario = await requireModule('proyectos');
  if (usuario.rol !== 'ADMIN' && usuario.rol !== 'BECARIO') redirect('/dashboard');
  const { id } = await params;
  const acceso = await requireProjectRole(usuario.id, id, ['LIDER', 'COLIDER', 'EQUIPO_TRABAJO']);
  if (!acceso.ok) notFound();
  const admin = usuario.rol === 'ADMIN';
  const lider = admin || acceso.miembro?.rol === 'LIDER' || acceso.miembro?.rol === 'COLIDER';
  const [p, tareas, becarios] = await Promise.all([
    detalleProyecto(id),
    db.proyectoTarea.findMany({
      where: { proyectoId: id }, orderBy: { fechaLimite: 'asc' },
      include: { asignadoA: { select: { usuario: { select: { nombre: true } } } } },
    }),
    admin ? db.becario.findMany({
      where: { usuario: { activo: true } }, orderBy: { usuario: { nombre: 'asc' } },
      select: { id: true, usuario: { select: { nombre: true } } },
    }) : Promise.resolve([]),
  ]);
  if (!p) notFound();
  const clase = 'rounded-lg border border-[#CCCCCC] p-2 text-sm';
  const resumen = <div className="space-y-4">
    <div className="rounded-xl bg-white p-5 space-y-2">
      <p><strong>Objetivo</strong> · {p.objetivo}</p>
      <p><strong>Alcance</strong> · {p.alcance}</p>
      {p.observaciones && <p><strong>Observaciones</strong> · {p.observaciones}</p>}
      <p>{fechaYmdBogota(p.fechaInicio)} — {fechaYmdBogota(p.fechaFin)}</p>
      {p.justificacionCierre && <p><strong>Justificación de cierre</strong> · {p.justificacionCierre}</p>}
    </div>
    <h2 className="text-lg font-bold">Equipo</h2>
    {p.miembros.map((m) => <div key={m.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-3">
      <span>{m.becario.usuario.nombre} · {m.rol}</span>
      {admin && <OperacionProyecto titulo="Desvincular" action={desvincularMiembro.bind(null, m.id)} />}
    </div>)}
    {admin && <>
      <FormularioProyecto action={vincularMiembro.bind(null, id)} titulo="Vincular miembro">
        <select name="becarioId" required className={clase}><option value="">Selecciona un becario</option>
          {becarios.map((b) => <option key={b.id} value={b.id}>{b.usuario.nombre}</option>)}
        </select>
        <select name="rol" className={clase}>{['LIDER', 'COLIDER', 'EQUIPO_TRABAJO'].map((r) => <option key={r}>{r}</option>)}</select>
      </FormularioProyecto>
      <details className="print:hidden"><summary className="cursor-pointer font-bold">Editar proyecto</summary>
        <FormularioProyecto action={editarProyecto.bind(null, id)} titulo="Guardar cambios"><CamposProyecto proyecto={p} /></FormularioProyecto>
      </details>
      <div className="space-y-3 print:hidden">
        <OperacionProyecto titulo={p.archivado ? 'Desarchivar' : 'Archivar'} action={archivarProyecto.bind(null, id, !p.archivado)} />
        <FormularioProyecto action={actualizarEstadoProyecto.bind(null, id)} titulo="Actualizar estado">
          <label className="block text-sm font-bold">Estado
            <select name="estado" defaultValue={p.estado} className={clase}>
              {Object.values(EstadoProyecto).map((estado) => <option key={estado}>{estado}</option>)}
            </select>
          </label>
          {p.progresoOficial < 100 && <label className="block text-sm font-bold">Justificación obligatoria al finalizar con etapas pendientes
            <textarea name="justificacionCierre" className={clase} />
          </label>}
        </FormularioProyecto>
      </div>
    </>}
  </div>;
  const etapas = <div className="space-y-4">
    {p.etapas.map((e) => <article key={e.id} className="space-y-3 rounded-xl bg-white p-5">
      <h3 className="font-bold">{e.orden}. {e.titulo} · {e.estado}</h3>
      {e.fechaLimite && <p className="text-sm">Fecha límite {fechaYmdBogota(e.fechaLimite)}</p>}
      {e.observacionAdmin && <p className="text-sm">Observación · {e.observacionAdmin}</p>}
      {admin && <details className="print:hidden"><summary className="cursor-pointer text-sm font-bold">Editar etapa</summary>
        <FormularioProyecto action={editarEtapa.bind(null, e.id)} titulo="Guardar etapa">
          <input name="titulo" required defaultValue={e.titulo} className={clase} />
          <input name="fechaLimite" type="date" defaultValue={e.fechaLimite ? fechaYmdBogota(e.fechaLimite) : ''} className={clase} />
        </FormularioProyecto>
      </details>}
      {p.archivos.filter((a) => a.etapaId === e.id).map((a) => <div key={a.id}>
        {a.storageKey ? <a className="text-[#A3161A] underline" href={`/api/proyectos/archivos/${a.id}`}>{a.nombre}</a>
          : a.urlExterna?.startsWith('https:') ? <a className="text-[#A3161A] underline" href={a.urlExterna} target="_blank" rel="noopener noreferrer nofollow">Enlace externo</a> : null}
      </div>)}
      {lider && e.estado !== 'APROBADO' && <FormularioProyecto action={subirEvidencia} titulo="Cargar evidencia">
        <input type="hidden" name="proyectoId" value={id} /><input type="hidden" name="etapaId" value={e.id} />
        <input type="file" name="archivo" className={clase} accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.pptx" />
        <input name="urlExterna" type="url" placeholder="https://" className={clase} />
      </FormularioProyecto>}
      <div className="flex flex-wrap gap-3 print:hidden">
        {lider && e.estado === 'CARGADO' && <OperacionProyecto titulo="Enviar a revisión" action={enviarEtapaARevision.bind(null, e.id)} />}
        {admin && e.estado === 'EN_REVISION' && <>
          <OperacionProyecto titulo="Aprobar" action={revisarEtapa.bind(null, e.id, 'APROBADO')} />
          <OperacionProyecto titulo="Rechazar" pedirTexto action={revisarEtapa.bind(null, e.id, 'RECHAZADO')} />
        </>}
        {admin && e.estado !== 'APROBADO' && <OperacionProyecto titulo="Eliminar etapa" action={eliminarEtapa.bind(null, e.id)} />}
      </div>
    </article>)}
    {p.archivos.some((a) => !a.etapaId) && <section><h3 className="font-bold">Evidencias generales</h3>
      {p.archivos.filter((a) => !a.etapaId).map((a) => <p key={a.id}>{a.storageKey
        ? <a href={`/api/proyectos/archivos/${a.id}`}>{a.nombre}</a>
        : a.urlExterna?.startsWith('https:') ? <a href={a.urlExterna} target="_blank" rel="noopener noreferrer nofollow">Enlace externo</a> : null}</p>)}
    </section>}
    {admin && <FormularioProyecto action={crearEtapa.bind(null, id)} titulo="Crear etapa">
      <input name="titulo" required placeholder="Título de etapa" className={clase} />
      <input name="fechaLimite" type="date" aria-label="Fecha límite" className={clase} />
    </FormularioProyecto>}
  </div>;
  const panelTareas = <div className="space-y-3">
    {tareas.map((t) => <article key={t.id} className="space-y-2 rounded-xl bg-white p-4">
      <h3 className="font-bold">{t.titulo}</h3><p className="text-sm">{t.asignadoA.usuario.nombre} · {fechaYmdBogota(t.fechaLimite)} · {t.estado}</p>
      {esVencida(t.fechaLimite, t.estado) && <p className="text-sm font-bold text-red-700">VENCIDA</p>}
      {t.descripcion && <p className="text-sm">{t.descripcion}</p>}
      {(admin || acceso.miembro?.becarioId === t.asignadoAId) && <div className="flex flex-wrap gap-2 print:hidden">
        {(['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA'] as const).filter((s) => s !== t.estado).map((s) =>
          <OperacionProyecto key={s} titulo={s} action={actualizarEstadoProyectoTarea.bind(null, t.id, s)} />)}
      </div>}
    </article>)}
    {admin && <FormularioProyecto action={crearProyectoTarea.bind(null, id)} titulo="Crear tarea">
      <input className={clase} name="titulo" placeholder="Título" required />
      <input className={clase} name="descripcion" placeholder="Descripción" />
      <input className={clase} name="fechaLimite" type="date" required />
      <select className={clase} name="asignadoAId" required><option value="">Selecciona integrante</option>
        {p.miembros.map((m) => <option key={m.id} value={m.becarioId}>{m.becario.usuario.nombre}</option>)}</select>
      <select className={clase} name="etapaId"><option value="">Sin etapa</option>
        {p.etapas.map((e) => <option key={e.id} value={e.id}>{e.titulo}</option>)}</select>
    </FormularioProyecto>}
  </div>;
  return <section className="space-y-5">
    <Link href="/dashboard/proyectos" className="text-sm font-bold text-[#A3161A] print:hidden">Volver a proyectos</Link>
    <header className="space-y-2">
      <h1 className="text-2xl font-extrabold">{p.nombre}</h1>
      <p>{p.estado} · {p.progresoOficial}% oficial · {p.etapas.filter((e) => e.estado === 'EN_REVISION').length} en revisión · {p.etapas.filter((e) => e.estado === 'RECHAZADO').length} rechazadas</p>
      <div className="flex flex-wrap gap-3 print:hidden"><ImprimirProyecto />
        <Link href={`/dashboard/eventos?proyecto=${encodeURIComponent(id)}`} className="rounded-lg bg-[#A3161A] px-3 py-2 text-sm font-bold text-white">Ver calendario</Link>
        <a href={`/api/proyectos/exportar?proyectoId=${encodeURIComponent(id)}`} className="rounded-lg bg-[#078930] px-3 py-2 text-sm font-bold text-white">Excel</a>
      </div>
    </header>
    <PestañasProyecto resumen={resumen} etapas={etapas} tareas={panelTareas} />
  </section>;
}

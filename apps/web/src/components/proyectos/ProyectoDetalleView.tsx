import Link from 'next/link';
import { notFound } from 'next/navigation';
import {
  ArrowLeft,
  Calendar,
  Download,
  ExternalLink,
  FileText,
  Paperclip,
} from 'lucide-react';
import { EstadoProyecto } from '@prisma/client';
import { db } from '@/lib/db';
import type { ResultadoAutorizacion } from '@/modules/proyectos/auth';
import { detalleProyecto } from '@/modules/proyectos/queries';
import {
  actualizarEstadoProyecto,
  archivarProyecto,
  crearEtapa,
  desvincularMiembro,
  editarEtapa,
  editarProyecto,
  eliminarEtapa,
  enviarEtapaARevision,
  reordenarEtapa,
  revisarEtapa,
  subirEvidencia,
  vincularMiembro,
} from '@/modules/proyectos/actions';
import { actualizarEstadoProyectoTarea, crearProyectoTarea } from '@/modules/proyectos/tareas';
import { fechaYmdBogota } from '@/lib/fechas';
import { esVencida } from '@/lib/proyecto-fechas';
import {
  CLASE_ESTADO_ETAPA,
  CLASE_ESTADO_PROYECTO,
  CLASE_ESTADO_TAREA,
  ETIQUETA_ESTADO_ETAPA,
  ETIQUETA_ESTADO_PROYECTO,
  ETIQUETA_ESTADO_TAREA,
  ETIQUETA_ROL_PROYECTO,
  formatoFechaCorta,
} from '@/lib/proyectos-etiquetas';
import { CamposProyecto } from '@/components/proyectos/CamposProyecto';
import {
  FormularioProyecto,
  ImprimirProyecto,
  OperacionProyecto,
  PestañasProyecto,
} from '@/components/proyectos/ControlesProyecto';

type AccesoProyecto = Extract<ResultadoAutorizacion, { ok: true }>;

export async function ProyectoDetalleView({
  id,
  usuario,
  acceso,
  modoModal = false,
}: {
  id: string;
  usuario: { id: string; rol: 'ADMIN' | 'BECARIO' };
  acceso: AccesoProyecto;
  modoModal?: boolean;
}) {
  const admin = usuario.rol === 'ADMIN';
  const lider =
    admin || acceso.miembro?.rol === 'LIDER' || acceso.miembro?.rol === 'COLIDER';

  const [p, tareas, becarios] = await Promise.all([
    detalleProyecto(id),
    db.proyectoTarea.findMany({
      where: { proyectoId: id },
      orderBy: { fechaLimite: 'asc' },
      include: { asignadoA: { select: { usuario: { select: { nombre: true } } } } },
    }),
    admin
      ? db.becario.findMany({
          where: { usuario: { activo: true } },
          orderBy: { usuario: { nombre: 'asc' } },
          select: { id: true, usuario: { select: { nombre: true } } },
        })
      : Promise.resolve([]),
  ]);
  if (!p) notFound();

  const input =
    'mt-1.5 block w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm text-[#262626] placeholder:text-neutral-400 transition-colors focus:border-[#A3161A] focus:outline-none focus:ring-2 focus:ring-[#A3161A]/15';

  const resumen = (
    <div className="space-y-6">
      <div className="rounded-xl border border-neutral-200 bg-white p-6">
        <dl className="grid gap-5 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-bold text-[#595959]">Objetivo general</dt>
            <dd className="mt-1 text-sm text-[#262626]">{p.objetivo}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-[#595959]">Descripción y alcance</dt>
            <dd className="mt-1 text-sm text-[#262626]">{p.alcance}</dd>
          </div>
          <div>
            <dt className="text-xs font-bold text-[#595959]">Vigencia</dt>
            <dd className="mt-1 text-sm tabular-nums text-[#262626]">
              {formatoFechaCorta(p.fechaInicio)} – {formatoFechaCorta(p.fechaFin)}
            </dd>
          </div>
          {p.observaciones && (
            <div>
              <dt className="text-xs font-bold text-[#595959]">Observaciones de Dirección</dt>
              <dd className="mt-1 text-sm text-[#262626]">{p.observaciones}</dd>
            </div>
          )}
          {p.justificacionCierre && (
            <div className="sm:col-span-2 rounded-lg border border-amber-200 bg-amber-50/60 p-3">
              <dt className="text-xs font-bold text-amber-900">Justificación de cierre</dt>
              <dd className="mt-1 text-sm text-amber-950">{p.justificacionCierre}</dd>
            </div>
          )}
        </dl>
      </div>

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#262626]">
            Equipo de trabajo ({p.miembros.length})
          </h2>
        </div>

        {p.miembros.length === 0 ? (
          <p className="rounded-xl border border-neutral-200 bg-white p-4 text-sm text-[#595959]">
            Aún no hay integrantes vinculados
          </p>
        ) : (
          <div className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white">
            {p.miembros.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
              >
                <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                  <span className="text-sm font-medium text-[#262626]">
                    {m.becario.usuario.nombre}
                  </span>
                  <span className="rounded-md border border-neutral-200 bg-neutral-50 px-2 py-0.5 text-xs font-medium text-[#595959]">
                    {ETIQUETA_ROL_PROYECTO[m.rol]}
                  </span>
                </div>
                {admin && (
                  <OperacionProyecto
                    titulo="Desvincular"
                    variante="sutil"
                    action={desvincularMiembro.bind(null, m.id)}
                  />
                )}
              </div>
            ))}
          </div>
        )}

        {admin && (
          <FormularioProyecto action={vincularMiembro.bind(null, id)} titulo="Vincular integrante">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="block text-sm font-medium text-[#262626]">
                Becario
                <select name="becarioId" required className={input}>
                  <option value="">Selecciona un becario</option>
                  {becarios.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.usuario.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="block text-sm font-medium text-[#262626]">
                Rol en el proyecto
                <select name="rol" className={input}>
                  {(['LIDER', 'COLIDER', 'EQUIPO_TRABAJO'] as const).map((r) => (
                    <option key={r} value={r}>
                      {ETIQUETA_ROL_PROYECTO[r]}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </FormularioProyecto>
        )}
      </div>

      {admin && (
        <p className="text-xs text-[#595959] print:hidden">
          Para cambiar el estado, editar datos generales o archivar el proyecto, abre la pestaña{' '}
          <strong className="font-semibold text-[#262626]">Gestión</strong>.
        </p>
      )}
    </div>
  );

  const gestion = admin ? (
    <div className="max-w-2xl space-y-6 print:hidden">
      <FormularioProyecto
        action={actualizarEstadoProyecto.bind(null, id)}
        titulo="Actualizar estado"
      >
        <div className="space-y-4">
          <label className="block text-sm font-medium text-[#262626]">
            Estado del proyecto
            <select name="estado" defaultValue={p.estado} className={input}>
              {Object.values(EstadoProyecto).map((estado) => (
                <option key={estado} value={estado}>
                  {ETIQUETA_ESTADO_PROYECTO[estado]}
                </option>
              ))}
            </select>
          </label>
          {p.progresoOficial < 100 && (
            <label className="block text-sm font-medium text-[#262626]">
              Justificación de cierre
              <span className="mt-0.5 block text-xs font-normal text-[#595959]">
                Obligatoria solo si finalizas el proyecto con etapas pendientes
              </span>
              <textarea
                name="justificacionCierre"
                rows={3}
                placeholder="Motivo del cierre anticipado"
                className={input}
              />
            </label>
          )}
        </div>
      </FormularioProyecto>

      <details className="rounded-xl border border-neutral-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-semibold text-[#A3161A]">
          Editar datos generales del proyecto
        </summary>
        <div className="mt-4">
          <FormularioProyecto action={editarProyecto.bind(null, id)} titulo="Guardar cambios">
            <CamposProyecto proyecto={p} />
          </FormularioProyecto>
        </div>
      </details>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-neutral-200 bg-white px-5 py-4">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[#262626]">Archivado</h3>
          <p className="text-xs text-[#595959]">
            {p.archivado
              ? 'El proyecto está archivado y oculto para becarios.'
              : 'Oculta el proyecto a los becarios conservando sus evidencias.'}
          </p>
        </div>
        <OperacionProyecto
          titulo={p.archivado ? 'Desarchivar proyecto' : 'Archivar proyecto'}
          variante="sutil"
          action={archivarProyecto.bind(null, id, !p.archivado)}
        />
      </div>
    </div>
  ) : undefined;

  const etapas = (
    <div className="space-y-4">
      {p.etapas.length === 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-white p-6 text-sm text-[#595959]">
          Este proyecto no tiene etapas configuradas
        </p>
      ) : (
        p.etapas.map((e, idx) => {
          const archivosEtapa = p.archivos.filter((a) => a.etapaId === e.id);
          return (
            <article
              key={e.id}
              className="space-y-4 rounded-xl border border-neutral-200 bg-white p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-neutral-100 text-xs font-semibold tabular-nums text-[#262626]">
                      {idx + 1}
                    </span>
                    <h3 className="text-base font-semibold text-[#262626]">{e.titulo}</h3>
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${CLASE_ESTADO_ETAPA[e.estado]}`}
                    >
                      {ETIQUETA_ESTADO_ETAPA[e.estado]}
                    </span>
                  </div>
                  {e.fechaLimite && (
                    <p className="text-xs text-[#595959]">
                      Fecha límite: {formatoFechaCorta(e.fechaLimite)}
                    </p>
                  )}
                </div>

                {admin && p.etapas.length > 1 && (
                  <div className="flex items-center gap-1.5 print:hidden">
                    <OperacionProyecto
                      titulo="Subir"
                      variante="sutil"
                      deshabilitado={idx === 0}
                      action={reordenarEtapa.bind(null, e.id, 'ARRIBA')}
                    />
                    <OperacionProyecto
                      titulo="Bajar"
                      variante="sutil"
                      deshabilitado={idx === p.etapas.length - 1}
                      action={reordenarEtapa.bind(null, e.id, 'ABAJO')}
                    />
                  </div>
                )}
              </div>

              {e.observacionAdmin && (
                <div className="rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm text-[#262626]">
                  <span className="text-xs font-medium text-[#595959]">Observación: </span>
                  {e.observacionAdmin}
                </div>
              )}

              {archivosEtapa.length > 0 && (
                <ul className="space-y-1.5">
                  {archivosEtapa.map((a) => (
                    <li key={a.id} className="text-sm">
                      {a.storageKey ? (
                        <a
                          className="inline-flex items-center gap-1.5 font-medium text-[#A3161A] hover:underline"
                          href={`/api/proyectos/archivos/${a.id}`}
                        >
                          <FileText className="h-4 w-4 shrink-0" />
                          <span className="break-all">{a.nombre}</span>
                        </a>
                      ) : a.urlExterna?.startsWith('https:') ? (
                        <a
                          className="inline-flex items-center gap-1.5 font-medium text-[#A3161A] hover:underline"
                          href={a.urlExterna}
                          target="_blank"
                          rel="noopener noreferrer nofollow"
                        >
                          <ExternalLink className="h-4 w-4 shrink-0" />
                          <span className="break-all">{a.urlExterna}</span>
                        </a>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}

              {lider && e.estado !== 'APROBADO' && (
                <FormularioProyecto action={subirEvidencia} titulo="Cargar evidencia">
                  <input type="hidden" name="proyectoId" value={id} />
                  <input type="hidden" name="etapaId" value={e.id} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <label className="block text-sm font-medium text-[#262626]">
                      Archivo (máx. 3 MB)
                      <input
                        type="file"
                        name="archivo"
                        className={input}
                        accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,.xlsx,.pptx"
                      />
                    </label>
                    <label className="block text-sm font-medium text-[#262626]">
                      O enlace externo (https)
                      <input
                        name="urlExterna"
                        type="url"
                        placeholder="https://drive.google.com/..."
                        className={input}
                      />
                    </label>
                  </div>
                </FormularioProyecto>
              )}

              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-100 pt-3 print:hidden">
                {lider && e.estado === 'CARGADO' && (
                  <OperacionProyecto
                    titulo="Enviar a revisión"
                    variante="primario"
                    action={enviarEtapaARevision.bind(null, e.id)}
                  />
                )}
                {admin && e.estado === 'EN_REVISION' && (
                  <>
                    <OperacionProyecto
                      titulo="Aprobar etapa"
                      variante="primario"
                      action={revisarEtapa.bind(null, e.id, 'APROBADO')}
                    />
                    <OperacionProyecto
                      titulo="Rechazar"
                      variante="peligro"
                      pedirTexto
                      action={revisarEtapa.bind(null, e.id, 'RECHAZADO')}
                    />
                  </>
                )}
                {admin && e.estado !== 'APROBADO' && (
                  <OperacionProyecto
                    titulo="Eliminar etapa"
                    variante="sutil"
                    action={eliminarEtapa.bind(null, e.id)}
                  />
                )}
              </div>

              {admin && (
                <details className="print:hidden">
                  <summary className="cursor-pointer text-xs font-medium text-[#595959] hover:text-[#262626]">
                    Editar título o fecha límite
                  </summary>
                  <div className="mt-3">
                    <FormularioProyecto action={editarEtapa.bind(null, e.id)} titulo="Guardar etapa">
                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="block text-sm font-medium text-[#262626]">
                          Título
                          <input name="titulo" required defaultValue={e.titulo} className={input} />
                        </label>
                        <label className="block text-sm font-medium text-[#262626]">
                          Fecha límite
                          <input
                            name="fechaLimite"
                            type="date"
                            defaultValue={e.fechaLimite ? fechaYmdBogota(e.fechaLimite) : ''}
                            className={input}
                          />
                        </label>
                      </div>
                    </FormularioProyecto>
                  </div>
                </details>
              )}
            </article>
          );
        })
      )}

      {p.archivos.some((a) => !a.etapaId) && (
        <section className="rounded-xl border border-neutral-200 bg-white p-5 space-y-2">
          <h3 className="flex items-center gap-1.5 text-sm font-semibold text-[#262626]">
            <Paperclip className="h-4 w-4 text-[#595959]" />
            <span>Evidencias generales</span>
          </h3>
          <ul className="space-y-1.5 text-sm">
            {p.archivos
              .filter((a) => !a.etapaId)
              .map((a) => (
                <li key={a.id}>
                  {a.storageKey ? (
                    <a
                      className="text-[#A3161A] hover:underline"
                      href={`/api/proyectos/archivos/${a.id}`}
                    >
                      {a.nombre}
                    </a>
                  ) : a.urlExterna?.startsWith('https:') ? (
                    <a
                      className="text-[#A3161A] hover:underline"
                      href={a.urlExterna}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      {a.urlExterna}
                    </a>
                  ) : null}
                </li>
              ))}
          </ul>
        </section>
      )}

      {admin && (
        <FormularioProyecto action={crearEtapa.bind(null, id)} titulo="Agregar etapa">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-[#262626]">
              Nueva etapa
              <input
                name="titulo"
                required
                placeholder="Ej. Validación presupuestal"
                className={input}
              />
            </label>
            <label className="block text-sm font-medium text-[#262626]">
              Fecha límite (opcional)
              <input name="fechaLimite" type="date" aria-label="Fecha límite" className={input} />
            </label>
          </div>
        </FormularioProyecto>
      )}
    </div>
  );

  const panelTareas = (
    <div className="space-y-4">
      {tareas.length === 0 ? (
        <p className="rounded-xl border border-neutral-200 bg-white p-6 text-sm text-[#595959]">
          No hay tareas registradas en este proyecto
        </p>
      ) : (
        <div className="space-y-3">
          {tareas.map((t) => {
            const vencida = esVencida(t.fechaLimite, t.estado);
            return (
              <article
                key={t.id}
                className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-[#262626]">{t.titulo}</h3>
                    <p className="text-xs text-[#595959]">
                      {t.asignadoA.usuario.nombre} · Vence {formatoFechaCorta(t.fechaLimite)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${CLASE_ESTADO_TAREA[t.estado]}`}
                    >
                      {ETIQUETA_ESTADO_TAREA[t.estado]}
                    </span>
                    {vencida && (
                      <span className="inline-flex items-center rounded-md border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-[#A3161A]">
                        Vencida
                      </span>
                    )}
                  </div>
                </div>
                {t.descripcion && <p className="text-sm text-[#595959]">{t.descripcion}</p>}
                {(admin || acceso.miembro?.becarioId === t.asignadoAId) && (
                  <div className="flex flex-wrap gap-2 border-t border-neutral-100 pt-2.5 print:hidden">
                    {(['PENDIENTE', 'EN_PROGRESO', 'COMPLETADA'] as const)
                      .filter((s) => s !== t.estado)
                      .map((s) => (
                        <OperacionProyecto
                          key={s}
                          titulo={`Marcar como ${ETIQUETA_ESTADO_TAREA[s].toLowerCase()}`}
                          variante="sutil"
                          action={actualizarEstadoProyectoTarea.bind(null, t.id, s)}
                        />
                      ))}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {admin && (
        <FormularioProyecto action={crearProyectoTarea.bind(null, id)} titulo="Crear tarea">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-medium text-[#262626]">
              Título
              <input className={input} name="titulo" placeholder="Qué debe hacerse" required />
            </label>
            <label className="block text-sm font-medium text-[#262626]">
              Fecha límite
              <input className={input} name="fechaLimite" type="date" required />
            </label>
            <label className="block text-sm font-medium text-[#262626]">
              Responsable
              <select className={input} name="asignadoAId" required>
                <option value="">Selecciona integrante</option>
                {p.miembros.map((m) => (
                  <option key={m.id} value={m.becarioId}>
                    {m.becario.usuario.nombre} ({ETIQUETA_ROL_PROYECTO[m.rol]})
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-[#262626]">
              Etapa asociada (opcional)
              <select className={input} name="etapaId">
                <option value="">Sin etapa específica</option>
                {p.etapas.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.titulo}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-[#262626] sm:col-span-2">
              Descripción (opcional)
              <input
                className={input}
                name="descripcion"
                placeholder="Detalle o criterio de entrega"
              />
            </label>
          </div>
        </FormularioProyecto>
      )}
    </div>
  );

  const enRevision = p.etapas.filter((e) => e.estado === 'EN_REVISION').length;
  const rechazadas = p.etapas.filter((e) => e.estado === 'RECHAZADO').length;

  return (
    <section className="space-y-6">
      {!modoModal && (
        <Link
          href="/dashboard/proyectos"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#595959] transition-colors hover:text-[#A3161A] print:hidden"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Volver a proyectos</span>
        </Link>
      )}

      <header className="rounded-xl border border-[#CCCCCC]/70 bg-white p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              {modoModal ? (
                <h2 className="text-xl sm:text-2xl font-extrabold text-[#262626]">
                  {p.nombre}
                </h2>
              ) : (
                <h1 className="text-2xl font-extrabold text-[#262626]">{p.nombre}</h1>
              )}
              <span
                className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-medium ${CLASE_ESTADO_PROYECTO[p.estado]}`}
              >
                {ETIQUETA_ESTADO_PROYECTO[p.estado]}
              </span>
              {p.archivado && (
                <span className="inline-flex items-center rounded-md border border-neutral-200 bg-neutral-100 px-2 py-0.5 text-xs font-medium text-[#595959]">
                  Archivado
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#595959] tabular-nums">
              <span>Avance oficial: {p.progresoOficial}%</span>
              <span>En revisión: {enRevision}</span>
              <span className={rechazadas > 0 ? 'font-medium text-[#A3161A]' : ''}>
                Rechazadas: {rechazadas}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
            {modoModal ? (
              <a
                href={`/dashboard/proyectos/${id}`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-[#262626] transition-colors hover:bg-neutral-50"
              >
                <ExternalLink className="h-4 w-4 text-[#595959]" />
                <span>Abrir página completa para imprimir</span>
              </a>
            ) : (
              <ImprimirProyecto />
            )}
            <Link
              href={`/dashboard/eventos?proyecto=${encodeURIComponent(id)}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-2 text-sm font-medium text-white transition-colors hover:bg-[#8a1216]"
            >
              <Calendar className="h-4 w-4" />
              <span>Ver calendario</span>
            </Link>
            <a
              href={`/api/proyectos/exportar?proyectoId=${encodeURIComponent(id)}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm font-medium text-[#262626] transition-colors hover:bg-neutral-50"
            >
              <Download className="h-4 w-4 text-[#078930]" />
              <span>Excel</span>
            </a>
          </div>
        </div>

        <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-100">
          <div
            className={`h-full rounded-full transition-colors ${
              p.progresoOficial === 100 ? 'bg-[#078930]' : 'bg-[#A3161A]'
            }`}
            style={{ width: `${p.progresoOficial}%` }}
          />
        </div>
      </header>

      <PestañasProyecto resumen={resumen} etapas={etapas} tareas={panelTareas} gestion={gestion} />
    </section>
  );
}

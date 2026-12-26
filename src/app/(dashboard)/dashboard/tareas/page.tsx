import { ListTodo, Trash2 } from 'lucide-react';
import { db } from '@/lib/db';
import { requireModule } from '@/lib/guards';
import { cambiarEstadoTarea, eliminarTarea } from '@/modules/tareas/actions';
import {
  CLASE_COLOR,
  colorSemaforo,
  etiquetaTiempoRestante,
} from '@/modules/tareas/semaforo';
import { CLASE_ESTADO_TAREA, ETIQUETA_ESTADO_TAREA } from '@/lib/proyectos-etiquetas';
import { FormTarea } from './FormTarea';

export default async function TareasPage() {
  await requireModule('tareas');
  const tareasRaw = await db.tarea.findMany({
    select: {
      id: true,
      titulo: true,
      descripcion: true,
      fechaLimite: true,
      estado: true,
    },
    orderBy: { fechaLimite: 'asc' },
  });

  const ahora = new Date();
  const tareas = [...tareasRaw].sort((a, b) => {
    const aCompletada = a.estado === 'COMPLETADA' ? 1 : 0;
    const bCompletada = b.estado === 'COMPLETADA' ? 1 : 0;
    if (aCompletada !== bCompletada) return aCompletada - bCompletada;
    return a.fechaLimite.getTime() - b.fechaLimite.getTime();
  });

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#262626] flex items-center gap-2.5">
            <ListTodo className="h-7 w-7 text-[#A3161A]" aria-hidden="true" />
            <span>Tareas pendientes</span>
          </h1>
          <p className="mt-1 text-sm text-[#595959]">
            Verde si está completada o faltan más de 72 h, amarillo entre 24 h y 72 h,
            rojo si faltan 24 h o menos o ya venció.
          </p>
        </div>

        <div className="flex items-center gap-3 rounded-xl bg-white px-4 py-2 shadow-sm border border-[#CCCCCC]/70 text-xs font-bold">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-full bg-[#078930]" /> &gt; 72 h
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-full bg-[#FCD116]" /> 24–72 h
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-3.5 w-3.5 rounded-full bg-[#A3161A]" /> &le; 24 h / Vencida
          </span>
        </div>
      </div>

      <FormTarea />

      {tareas.length === 0 ? (
        <div className="rounded-xl bg-white p-8 text-center text-sm text-[#595959] shadow-sm border border-[#CCCCCC]/70">
          No hay tareas pendientes registradas.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {tareas.map((t) => {
            const color = colorSemaforo(t.fechaLimite, t.estado, ahora);
            const tiempo = etiquetaTiempoRestante(t.fechaLimite, t.estado, ahora);
            return (
              <li
                key={t.id}
                className="flex flex-wrap items-center gap-3.5 rounded-xl bg-white p-4 shadow-sm border border-[#CCCCCC]/70"
              >
                <span
                  className={`h-4 w-4 shrink-0 rounded-full ${CLASE_COLOR[color]}`}
                  title={`Semáforo: ${color}`}
                  role="img"
                  aria-label={`Semáforo ${color}`}
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`font-bold ${
                        t.estado === 'COMPLETADA'
                          ? 'text-[#595959] line-through'
                          : 'text-[#262626]'
                      }`}
                    >
                      {t.titulo}
                    </p>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${CLASE_ESTADO_TAREA[t.estado]}`}
                    >
                      {ETIQUETA_ESTADO_TAREA[t.estado]}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        color === 'rojo'
                          ? 'bg-[#A3161A]/10 text-[#A3161A]'
                          : color === 'amarillo'
                            ? 'bg-[#FCD116]/30 text-[#7A5E00]'
                            : 'bg-[#078930]/10 text-[#078930]'
                      }`}
                    >
                      {tiempo}
                    </span>
                  </div>
                  {t.descripcion && (
                    <p className="text-xs text-[#595959] mt-0.5">{t.descripcion}</p>
                  )}
                  <p className="text-xs text-[#595959] mt-0.5">
                    Límite:{' '}
                    {t.fechaLimite.toLocaleString('es-CO', {
                      dateStyle: 'medium',
                      timeStyle: 'short',
                      timeZone: 'America/Bogota',
                    })}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {t.estado !== 'COMPLETADA' && (
                    <>
                      {t.estado === 'PENDIENTE' && (
                        <form
                          action={cambiarEstadoTarea.bind(null, t.id, 'EN_PROGRESO')}
                        >
                          <button className="rounded-lg border border-[#C9A227] bg-[#FCD116]/20 px-3 py-1.5 text-xs font-bold text-[#262626] hover:bg-[#FCD116]/40 cursor-pointer">
                            En progreso
                          </button>
                        </form>
                      )}
                      <form
                        action={cambiarEstadoTarea.bind(null, t.id, 'COMPLETADA')}
                      >
                        <button className="rounded-lg bg-[#078930] px-3 py-1.5 text-xs font-bold text-white hover:opacity-90 cursor-pointer">
                          Completar
                        </button>
                      </form>
                    </>
                  )}
                  <form action={eliminarTarea.bind(null, t.id)}>
                    <button
                      type="submit"
                      title="Eliminar tarea"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-2.5 py-1.5 text-xs font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Eliminar</span>
                    </button>
                  </form>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

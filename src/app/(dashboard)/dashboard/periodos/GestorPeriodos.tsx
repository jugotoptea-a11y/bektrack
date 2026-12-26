'use client';
import { useActionState, useTransition } from 'react';
import { CalendarPlus, CheckCircle2 } from 'lucide-react';
import {
  activarPeriodoAcademico,
  actualizarVisibilidadPeriodo,
  crearPeriodoAcademico,
} from '@/modules/periodos/actions';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';

export type PeriodoItem = {
  id: string;
  codigo: string;
  nombre: string;
  activo: boolean;
  visibleAdmin: boolean;
  visibleBecario: boolean;
  visibleDependencia: boolean;
  conteos: {
    eventos: number;
    excusas: number;
    llamados: number;
    actas: number;
  };
};

export function GestorPeriodos({ periodos }: { periodos: PeriodoItem[] }) {
  const [mensaje, accion, cargando] = useActionState(
    crearPeriodoAcademico,
    undefined,
  );
  const [pendiente, iniciarTransicion] = useTransition();

  return (
    <div className="space-y-6">
      <form
        action={accion}
        className="grid gap-3 rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 md:grid-cols-4"
      >
        <div className="md:col-span-4 flex items-center gap-2">
          <CalendarPlus className="h-5 w-5 text-[#A3161A]" />
          <h2 className="text-base font-bold text-[#262626]">
            Crear nuevo periodo académico
          </h2>
        </div>

        <input
          name="codigo"
          aria-label="Código del periodo académico"
          placeholder="Código (ej. 2026-2, 2027-1)"
          pattern="\d{4}-[12]"
          required
          className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
        />
        <input
          name="nombre"
          aria-label="Nombre descriptivo del periodo"
          placeholder="Nombre descriptivo (ej. Segundo Semestre 2026)"
          required
          className="rounded-lg border border-[#CCCCCC] p-2.5 text-sm md:col-span-2 focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
        />
        <button
          disabled={cargando}
          className="rounded-lg bg-[#A3161A] p-2.5 text-sm font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
        >
          {cargando ? 'Creando...' : 'Crear periodo'}
        </button>

        <label className="md:col-span-4 flex items-center gap-2 text-xs font-semibold text-[#262626] cursor-pointer">
          <input
            type="checkbox"
            name="activarAhora"
            className="accent-[#A3161A]"
          />
          <span>
            Marcar inmediatamente como periodo activo del sistema (reinicia el conteo disciplinario para este nuevo periodo)
          </span>
        </label>

        <EstadoMensaje mensaje={mensaje} className="md:col-span-4" />
      </form>

      <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70 text-xs font-bold uppercase text-[#595959]">
            <tr>
              <th className="p-3.5">Periodo</th>
              <th className="p-3.5">Estado</th>
              <th className="p-3.5 text-center">Visible OP-A</th>
              <th className="p-3.5 text-center">Visible Becario</th>
              <th className="p-3.5 text-center">Visible Dependencia</th>
              <th className="p-3.5">Actividad</th>
              <th className="p-3.5 text-right">Acción</th>
            </tr>
          </thead>
          <tbody>
            {periodos.length === 0 ? (
              <tr>
                <td colSpan={7} className="p-8 text-center text-sm text-[#595959]">
                  No hay periodos académicos creados. Registra el primero arriba para iniciar.
                </td>
              </tr>
            ) : periodos.map((p) => (
              <tr
                key={p.id}
                className={`border-t border-[#CCCCCC]/50 ${
                  p.activo ? 'bg-[#078930]/[0.04]' : ''
                }`}
              >
                <td className="p-3.5">
                  <p className="font-extrabold text-[#262626]">{p.codigo}</p>
                  <p className="text-xs text-[#595959]">{p.nombre}</p>
                </td>
                <td className="p-3.5">
                  {p.activo ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#078930]/15 px-2.5 py-0.5 text-xs font-bold text-[#078930]">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Activo
                    </span>
                  ) : (
                    <span className="rounded-full bg-[#F7F7F7] border border-[#CCCCCC] px-2.5 py-0.5 text-xs font-bold text-[#595959]">
                      Histórico
                    </span>
                  )}
                </td>
                {(
                  [
                    ['visibleAdmin', p.visibleAdmin, 'Directiva OP-A'],
                    ['visibleBecario', p.visibleBecario, 'Becario'],
                    ['visibleDependencia', p.visibleDependencia, 'Dependencia'],
                  ] as const
                ).map(([campo, valor, rolEtiqueta]) => (
                  <td key={campo} className="p-3.5 text-center">
                    <input
                      type="checkbox"
                      checked={valor}
                      disabled={pendiente}
                      aria-label={`Visible para ${rolEtiqueta} en periodo ${p.codigo}`}
                      onChange={(e) =>
                        iniciarTransicion(async () => {
                          await actualizarVisibilidadPeriodo(
                            p.id,
                            campo,
                            e.target.checked,
                          );
                        })
                      }
                      className="h-4 w-4 accent-[#A3161A] cursor-pointer"
                    />
                  </td>
                ))}
                <td className="p-3.5 text-xs text-[#595959]">
                  {p.conteos.eventos} eventos · {p.conteos.excusas} excusas ·{' '}
                  {p.conteos.llamados} llamados · {p.conteos.actas} actas
                </td>
                <td className="p-3.5 text-right">
                  {!p.activo && (
                    <button
                      type="button"
                      disabled={pendiente}
                      onClick={() =>
                        iniciarTransicion(async () => {
                          await activarPeriodoAcademico(p.id);
                        })
                      }
                      className="rounded-lg border border-[#A3161A] px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white disabled:opacity-50 cursor-pointer"
                    >
                      Activar
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

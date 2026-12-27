'use client';
import { useActionState, useEffect, useState, useTransition } from 'react';
import { Settings2, UserPlus, X } from 'lucide-react';
import {
  guardarDependencia,
  cambiarClave,
  eliminarPerfil,
  trasladarBecarioDependencia,
  quitarBecarioDependencia,
  alternarActiva,
} from '@/modules/dependencias/actions';
import { hoyBogotaYmd } from '@/lib/fechas';
import { SelectorBecario } from '@/components/ui/SelectorBecario';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';

type Perfil = {
  id: string;
  nombre: string;
  responsable: string;
  email: string | null;
  esInstitucional?: boolean;
};
export type BecarioResumen = {
  id: string;
  documento: string;
  nombre: string;
  programa: string;
};
const input =
  'rounded-lg border border-[#CCCCCC] p-2 text-sm focus:border-[#A3161A] focus:outline-none';
const button =
  'rounded-lg bg-[#A3161A] px-3 py-2 text-sm font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer';

export function FormDependencia({ perfil }: { perfil?: Perfil }) {
  const [mensaje, accion, cargando] = useActionState(
    guardarDependencia.bind(null, perfil?.id ?? null),
    undefined,
  );
  return (
    <form
      action={accion}
      className="grid gap-3 rounded-xl bg-white p-4 text-left border border-[#CCCCCC]/60"
    >
      <h2 className="font-bold text-[#262626]">
        {perfil ? 'Editar perfil de la dependencia' : 'Añadir dependencia'}
      </h2>
      <input
        name="nombre"
        aria-label="Nombre"
        placeholder="Nombre de la dependencia"
        defaultValue={perfil?.nombre}
        required
        className={input}
      />
      <input
        name="responsable"
        aria-label="Responsable"
        placeholder="Responsable"
        defaultValue={perfil?.responsable}
        required
        className={input}
      />
      <input
        name="email"
        type="email"
        aria-label="Correo de acceso"
        placeholder="Correo de acceso"
        defaultValue={perfil?.email ?? ''}
        required
        className={input}
      />
      <label className="flex items-center gap-2 text-xs font-semibold text-[#262626] cursor-pointer">
        <input
          type="checkbox"
          name="esInstitucional"
          defaultChecked={Boolean(perfil?.esInstitucional)}
          className="accent-[#A3161A]"
        />
        <span>
          Dependencia propia de Directiva OP-A (habilita valoración de Staff y Servicio Social por OP-A)
        </span>
      </label>
      <button disabled={cargando} className={button}>
        {perfil ? 'Guardar cambios' : 'Crear dependencia'}
      </button>
      <EstadoMensaje mensaje={mensaje} />
    </form>
  );
}

export function FormClave({ id = null }: { id?: string | null }) {
  const [mensaje, accion, cargando] = useActionState(
    cambiarClave.bind(null, id),
    undefined,
  );
  return (
    <form
      action={accion}
      onSubmit={(e) => {
        if (
          id === null &&
          !window.confirm('¿Cambiar la contraseña de todas las dependencias?')
        )
          e.preventDefault();
      }}
      className="grid gap-2 rounded-xl bg-white p-4 text-left border border-[#CCCCCC]/60"
    >
      <label className="grid gap-2 font-semibold text-sm text-[#262626]">
        {id ? 'Nueva contraseña' : 'Nueva contraseña para todas las dependencias'}
        <input
          name="password"
          type="password"
          autoComplete="new-password"
          required
          className={input}
        />
      </label>
      <button disabled={cargando} className={button}>
        Cambiar contraseña
      </button>
      <EstadoMensaje mensaje={mensaje} />
    </form>
  );
}

export function EliminarPerfil({ perfil }: { perfil: Perfil }) {
  return (
    <form
      action={eliminarPerfil.bind(null, perfil.id)}
      onSubmit={(e) => {
        if (
          !window.confirm(
            '¿Eliminar el perfil de ' +
              perfil.nombre +
              '? Se conservarán sus registros de horas.',
          )
        )
          e.preventDefault();
      }}
    >
      <button className="rounded-lg border border-[#A3161A] px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer">
        Eliminar perfil definitivamente
      </button>
    </form>
  );
}

export function GestorBecariosDependencia({
  dependenciaId,
  asignados,
  todosBecarios,
}: {
  dependenciaId: string;
  asignados: BecarioResumen[];
  todosBecarios: BecarioResumen[];
}) {
  const hoyYmd = hoyBogotaYmd();
  const [seleccionado, setSeleccionado] = useState('');
  const [fechaEfectiva, setFechaEfectiva] = useState(hoyYmd);
  const [motivoCambio, setMotivoCambio] = useState('');
  const [feedback, setFeedback] = useState<{ ok: boolean; mensaje: string } | null>(null);
  const [pendiente, startTransition] = useTransition();

  const idsAsignados = new Set(asignados.map((b) => b.id));
  const disponibles = todosBecarios
    .filter((b) => !idsAsignados.has(b.id))
    .map((b) => ({
      id: b.id,
      nombre: b.nombre,
      documento: b.documento,
      programa: b.programa,
    }));

  function agregar() {
    if (!seleccionado) return;
    const id = seleccionado;
    const fecha = fechaEfectiva || hoyYmd;
    const motivo = motivoCambio.trim() || undefined;
    setFeedback(null);
    startTransition(async () => {
      const res = await trasladarBecarioDependencia({
        becarioId: id,
        dependenciaId,
        fechaEfectiva: fecha,
        motivoCambio: motivo,
      });
      if (res) {
        setFeedback(res);
        if (res.ok) {
          setSeleccionado('');
          setMotivoCambio('');
        }
      }
    });
  }

  function quitar(becarioId: string) {
    setFeedback(null);
    startTransition(async () => {
      await quitarBecarioDependencia(dependenciaId, becarioId);
      setFeedback({ ok: true, mensaje: 'Asignación cerrada conservando historial.' });
    });
  }

  return (
    <div className="space-y-4 text-left">
      <div className="space-y-2 rounded-lg border border-[#CCCCCC]/60 bg-[#F7F7F7]/50 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <SelectorBecario
            opciones={disponibles}
            value={seleccionado}
            onChange={setSeleccionado}
            ariaLabel="Seleccionar becario para asignar"
            placeholder={`Buscar y seleccionar becario (${disponibles.length} disponible(s))...`}
          />
          <button
            type="button"
            disabled={!seleccionado || pendiente}
            onClick={agregar}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>{pendiente ? 'Asignando...' : 'Asignar / trasladar'}</span>
          </button>
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="space-y-1 text-[11px] font-bold text-[#595959]">
            <span>Fecha efectiva</span>
            <input
              type="date"
              value={fechaEfectiva}
              max={hoyYmd}
              onChange={(e) => setFechaEfectiva(e.target.value)}
              className="w-full rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
          <label className="space-y-1 text-[11px] font-bold text-[#595959]">
            <span>Motivo del cambio (opcional)</span>
            <input
              type="text"
              value={motivoCambio}
              onChange={(e) => setMotivoCambio(e.target.value)}
              placeholder="Ej. Reubicación semestral"
              className="w-full rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1.5 text-xs font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
            />
          </label>
        </div>
      </div>

      {feedback && (
        <p
          className={`text-xs font-semibold ${feedback.ok ? 'text-[#078930]' : 'text-[#A3161A]'}`}
          role="status"
        >
          {feedback.mensaje}
        </p>
      )}

      <div>
        <h3 className="font-bold text-xs uppercase tracking-wider text-[#595959] mb-2">
          Becarios asignados a servicio social ({asignados.length})
        </h3>

        {asignados.length === 0 ? (
          <p className="rounded-xl bg-[#F7F7F7] p-4 text-center text-xs text-[#595959]">
            Aún no hay becarios asignados a esta dependencia.
          </p>
        ) : (
          <ul className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {asignados.map((b) => (
              <li
                key={b.id}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#F7F7F7] border border-[#CCCCCC]/60 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#262626] truncate">{b.nombre}</p>
                  <p className="text-[11px] text-[#595959]">
                    Doc: <span className="font-mono">{b.documento}</span> ·{' '}
                    {b.programa || 'Becario CUC'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={pendiente}
                  onClick={() => quitar(b.id)}
                  title="Quitar becario de esta dependencia"
                  className="shrink-0 inline-flex items-center gap-1 rounded bg-[#A3161A]/10 px-2.5 py-1 text-[11px] font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white disabled:opacity-50 cursor-pointer"
                >
                  <X className="h-3 w-3" />
                  Quitar
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function AdministrarDependencia({
  perfil,
  tieneUsuario,
  becariosAsignados = [],
  todosBecarios = [],
}: {
  perfil: Perfil;
  tieneUsuario: boolean;
  becariosAsignados?: BecarioResumen[];
  todosBecarios?: BecarioResumen[];
}) {
  const [abierto, setAbierto] = useState(false);
  const [tab, setTab] = useState<'becarios' | 'perfil' | 'clave'>('becarios');

  useEffect(() => {
    function alTecla(e: KeyboardEvent) {
      if (e.key === 'Escape') setAbierto(false);
    }
    if (abierto) document.addEventListener('keydown', alTecla);
    return () => document.removeEventListener('keydown', alTecla);
  }, [abierto]);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setTab('becarios');
          setAbierto(true);
        }}
        className="mb-1.5 inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] bg-white px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white transition-colors cursor-pointer"
      >
        <Settings2 className="h-3.5 w-3.5" />
        <span>Asignar becarios / Administrar</span>
      </button>

      {abierto && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby={`dep-modal-${perfil.id}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-[1px]"
          onClick={() => setAbierto(false)}
        >
          <div
            className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl border border-[#CCCCCC]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 bg-[#A3161A] px-6 py-4 text-white">
              <div className="text-left">
                <h3 id={`dep-modal-${perfil.id}`} className="text-base font-extrabold">{perfil.nombre}</h3>
                <p className="text-xs text-white/85">
                  Responsable: {perfil.responsable}
                  {perfil.email ? ` · ${perfil.email}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAbierto(false)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1.5 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div role="tablist" aria-label="Opciones de la dependencia" className="flex border-b border-[#CCCCCC]/70 bg-[#F7F7F7] px-6 pt-3 gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'becarios'}
                onClick={() => setTab('becarios')}
                className={`rounded-t-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  tab === 'becarios'
                    ? 'bg-white text-[#A3161A] border border-b-0 border-[#CCCCCC]/70'
                    : 'text-[#595959] hover:text-[#262626]'
                }`}
              >
                Becarios asignados ({becariosAsignados.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'perfil'}
                onClick={() => setTab('perfil')}
                className={`rounded-t-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                  tab === 'perfil'
                    ? 'bg-white text-[#A3161A] border border-b-0 border-[#CCCCCC]/70'
                    : 'text-[#595959] hover:text-[#262626]'
                }`}
              >
                Editar perfil
              </button>
              {tieneUsuario && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={tab === 'clave'}
                  onClick={() => setTab('clave')}
                  className={`rounded-t-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
                    tab === 'clave'
                      ? 'bg-white text-[#A3161A] border border-b-0 border-[#CCCCCC]/70'
                      : 'text-[#595959] hover:text-[#262626]'
                  }`}
                >
                  Contraseña y cuenta
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {tab === 'becarios' && (
                <GestorBecariosDependencia
                  dependenciaId={perfil.id}
                  asignados={becariosAsignados}
                  todosBecarios={todosBecarios}
                />
              )}
              {tab === 'perfil' && <FormDependencia perfil={perfil} />}
              {tab === 'clave' && tieneUsuario && (
                <div className="space-y-4">
                  <FormClave id={perfil.id} />
                  <div className="rounded-xl border border-[#A3161A]/30 bg-[#A3161A]/5 p-4 text-left space-y-2">
                    <p className="text-xs font-bold text-[#A3161A]">
                      Zona de peligro
                    </p>
                    <EliminarPerfil perfil={perfil} />
                  </div>
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-[#CCCCCC]/70 bg-[#F7F7F7] px-6 py-3">
              <button
                type="button"
                onClick={() => setAbierto(false)}
                className="rounded-lg border border-[#CCCCCC] bg-white px-4 py-1.5 text-xs font-bold text-[#262626] hover:border-[#A3161A] cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

export function BotonEstadoDependencia({
  id,
  activa,
}: {
  id: string;
  activa: boolean;
}) {
  const [abierto, setAbierto] = useState(false);
  const [motivo, setMotivo] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pendiente, iniciarTransicion] = useTransition();

  function onConfirmarDesactivar() {
    setError(null);
    iniciarTransicion(async () => {
      const res = await alternarActiva(id, true, motivo);
      if (!res.ok) {
        setError(res.mensaje ?? 'Ingresa un motivo válido.');
        return;
      }
      setAbierto(false);
      setMotivo('');
    });
  }

  function onActivar() {
    setError(null);
    iniciarTransicion(async () => {
      await alternarActiva(id, false);
    });
  }

  if (!activa) {
    return (
      <button
        type="button"
        disabled={pendiente}
        onClick={onActivar}
        className="rounded-lg bg-[#078930] px-3 py-1 text-xs font-bold text-white hover:opacity-90 disabled:opacity-50 cursor-pointer"
      >
        {pendiente ? '...' : 'Activar'}
      </button>
    );
  }

  return (
    <div className="inline-block text-right">
      <button
        type="button"
        disabled={pendiente}
        onClick={() => setAbierto((v) => !v)}
        className="rounded-lg border border-[#A3161A] px-3 py-1 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer"
      >
        {abierto ? 'Cancelar' : 'Desactivar'}
      </button>
      {abierto && (
        <div className="mt-2 min-w-[240px] rounded-xl border border-[#A3161A]/40 bg-[#A3161A]/5 p-2.5 text-left space-y-2">
          <input
            type="text"
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            placeholder="Motivo de desactivación..."
            className="w-full rounded-lg border border-[#CCCCCC] bg-white p-1.5 text-xs focus:border-[#A3161A] focus:outline-none"
          />
          <button
            type="button"
            disabled={pendiente || motivo.trim().length < 3}
            onClick={onConfirmarDesactivar}
            className="w-full rounded-lg bg-[#A3161A] px-2.5 py-1 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
          >
            {pendiente ? 'Guardando...' : 'Confirmar desactivación'}
          </button>
          {error && (
            <p className="text-[11px] font-bold text-[#A3161A]">{error}</p>
          )}
        </div>
      )}
    </div>
  );
}

'use client';
import { useActionState, useEffect, useRef, useState, useTransition } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  Printer,
  ShieldAlert,
  Undo2,
  X,
} from 'lucide-react';
import {
  emitirActaCompromiso,
  emitirLlamadoManual,
  levantarLlamado,
  marcarActaFirmada,
  revisarExcusa,
  revocarActaCompromiso,
} from '@/modules/disciplina/actions';
import { SelectorBecario } from '@/components/ui/SelectorBecario';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';
import { hoyBogotaYmd } from '@/lib/fechas';
import {
  FiltroColumnaExcel,
  type OpcionFiltroColumna,
} from '../crm/FiltroColumnaExcel';

export type ExcusaAdminItem = {
  id: string;
  becarioNombre: string;
  becarioDocumento: string;
  eventoNombre: string | null;
  jornadaStaffNombre: string | null;
  motivo: string;
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA';
  observacionAdmin: string | null;
  soporteNombre: string;
  creadoEnTexto: string;
};

export type LlamadoAdminItem = {
  id: string;
  becarioNombre: string;
  becarioDocumento: string;
  eventoNombre: string | null;
  jornadaStaffNombre: string | null;
  motivo: string;
  estado: 'VIGENTE' | 'ANULADO';
  motivoAnulacion: string | null;
  creadoEnTexto: string;
};

export type ActaAdminItem = {
  id: string;
  becarioNombre: string;
  becarioDocumento: string;
  numeroCiclo: number;
  estado: 'PENDIENTE' | 'FIRMADA' | 'ANULADA';
  observaciones: string | null;
  motivoAnulacion: string | null;
  emitida: boolean;
  revocada: boolean;
  creadoEnTexto: string;
};

export type PlantillaActaItem = {
  id: string;
  nombre: string;
  descripcion: string | null;
  cuerpoTexto: string;
};

type Seccion = 'llamados' | 'excusas' | 'actas';

type AccionDialogo =
  | { tipo: 'REVISAR'; id: string; decision: 'APROBADA' | 'RECHAZADA' }
  | { tipo: 'LEVANTAR'; id: string }
  | { tipo: 'FIRMAR'; id: string }
  | { tipo: 'REVOCAR'; id: string }
  | null;

function contarOpciones(valores: string[]): OpcionFiltroColumna[] {
  const mapa = new Map<string, number>();
  for (const v of valores) mapa.set(v, (mapa.get(v) ?? 0) + 1);
  return Array.from(mapa.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([value, count]) => ({ value, label: value, count }));
}

export function PanelDisciplinaAdmin({
  excusas,
  llamados,
  actas,
  becarios,
  plantillas = [],
}: {
  excusas: ExcusaAdminItem[];
  llamados: LlamadoAdminItem[];
  actas: ActaAdminItem[];
  becarios: { id: string; nombre: string; documento: string; programa: string }[];
  plantillas?: PlantillaActaItem[];
}) {
  const [seccion, setSeccion] = useState<Seccion>('llamados');
  const [pendiente, iniciarTransicion] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(null);

  const [filtroExcusa, setFiltroExcusa] = useState<string[]>([]);
  const [filtroLlamado, setFiltroLlamado] = useState<string[]>([]);
  const [filtroActa, setFiltroActa] = useState<string[]>([]);

  const [becarioSel, setBecarioSel] = useState('');
  const [emitirAbierto, setEmitirAbierto] = useState(false);
  const [msgLlamado, accionLlamado, cargandoLlamado] = useActionState(
    emitirLlamadoManual,
    undefined,
  );

  const [accionDialogo, setAccionDialogo] = useState<AccionDialogo>(null);
  const [textoDialogo, setTextoDialogo] = useState('');
  const [errorDialogo, setErrorDialogo] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const emitirDialogRef = useRef<HTMLDialogElement>(null);

  // Plantillas de acta (emisión)
  const [plantillaActiva, setPlantillaActiva] = useState<string | null>(null);
  const [plantillaSel, setPlantillaSel] = useState('');
  const [llamadosSel, setLlamadosSel] = useState<string[]>([]);
  const [fechaGeneracion, setFechaGeneracion] = useState(hoyBogotaYmd());
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [errorPlantilla, setErrorPlantilla] = useState<string | null>(null);
  const plantillaDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dlg = dialogRef.current;
    if (!dlg) return;
    if (accionDialogo) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [accionDialogo]);

  useEffect(() => {
    const dlg = plantillaDialogRef.current;
    if (!dlg) return;
    if (plantillaActiva) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
      setLlamadosSel([]);
      setPlantillaSel('');
      setErrorPlantilla(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plantillaActiva]);

  useEffect(() => {
    const dlg = emitirDialogRef.current;
    if (!dlg) return;
    if (emitirAbierto) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [emitirAbierto]);

  // Cierra el diálogo de "emitir llamado" al tener éxito.
  useEffect(() => {
    if (typeof msgLlamado === 'string' && msgLlamado.includes('emitido')) {
      setAviso({ ok: true, mensaje: msgLlamado });
      setEmitirAbierto(false);
      setBecarioSel('');
    }
  }, [msgLlamado]);

  const opcionesBecario = becarios.map((b) => ({
    id: b.id,
    valor: b.id,
    nombre: b.nombre,
    documento: b.documento,
    programa: b.programa,
  }));

  const vigentes = llamados.filter((l) => l.estado === 'VIGENTE').length;
  const excusasPendientes = excusas.filter((e) => e.estado === 'PENDIENTE').length;
  const actasActivas = actas.filter((a) => !a.revocada).length;

  function abrirDialogo(accion: Exclude<AccionDialogo, null>) {
    setTextoDialogo('');
    setErrorDialogo(null);
    setAccionDialogo(accion);
  }

  function confirmarDialogo(e: React.FormEvent) {
    e.preventDefault();
    if (!accionDialogo) return;
    const texto = textoDialogo.trim();
    if (
      (accionDialogo.tipo === 'LEVANTAR' || accionDialogo.tipo === 'REVOCAR') &&
      texto.length < 3
    ) {
      setErrorDialogo('Escribe el motivo (mínimo 3 caracteres).');
      return;
    }

    const actual = accionDialogo;
    setAccionDialogo(null);
    setAviso(null);
    iniciarTransicion(async () => {
      try {
        if (actual.tipo === 'REVISAR') {
          const res = await revisarExcusa(actual.id, actual.decision, texto);
          setAviso({ ok: res.ok, mensaje: res.mensaje });
        } else if (actual.tipo === 'LEVANTAR') {
          const res = await levantarLlamado(actual.id, texto);
          setAviso({ ok: res.ok, mensaje: res.mensaje });
        } else if (actual.tipo === 'REVOCAR') {
          const res = await revocarActaCompromiso(actual.id, texto);
          setAviso({ ok: res.ok, mensaje: res.mensaje });
        } else {
          const res = await marcarActaFirmada(actual.id, texto);
          setAviso({ ok: res.ok, mensaje: res.mensaje });
        }
      } catch {
        setAviso({ ok: false, mensaje: 'No se pudo completar la operación.' });
      }
    });
  }

  const tituloDialogo =
    accionDialogo?.tipo === 'REVISAR'
      ? accionDialogo.decision === 'APROBADA'
        ? 'Aprobar excusa'
        : 'Rechazar excusa'
      : accionDialogo?.tipo === 'LEVANTAR'
        ? 'Levantar llamado de atención'
        : accionDialogo?.tipo === 'REVOCAR'
          ? 'Revocar acta de compromiso'
          : 'Marcar acta como firmada';

  const etiquetaDialogo =
    accionDialogo?.tipo === 'REVISAR'
      ? accionDialogo.decision === 'APROBADA'
        ? 'Observación (opcional)'
        : 'Motivo del rechazo (opcional)'
      : accionDialogo?.tipo === 'LEVANTAR' || accionDialogo?.tipo === 'REVOCAR'
        ? 'Motivo (obligatorio)'
        : 'Observaciones del acta firmada (opcional)';

  function abrirPlantillas(actaId: string) {
    setPlantillaSel('');
    setLlamadosSel([]);
    setFechaGeneracion(hoyBogotaYmd());
    setPreviewUrl(null);
    setErrorPlantilla(null);
    setPlantillaActiva(actaId);
  }

  const actaEnEdicion = actas.find((a) => a.id === plantillaActiva);
  const llamadosDisponibles = actaEnEdicion
    ? llamados.filter(
        (l) =>
          l.becarioDocumento === actaEnEdicion.becarioDocumento &&
          l.estado === 'VIGENTE',
      )
    : [];

  async function generarPreview() {
    if (!plantillaActiva || !plantillaSel || llamadosSel.length !== 3) {
      setErrorPlantilla('Selecciona una plantilla y exactamente 3 llamados vigentes.');
      return;
    }
    setCargandoPreview(true);
    setErrorPlantilla(null);
    try {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      const res = await fetch('/api/disciplina/actas/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          actaId: plantillaActiva,
          plantillaId: plantillaSel,
          llamadoIds: llamadosSel,
          fechaGeneracion,
        }),
      });
      if (!res.ok) {
        setPreviewUrl(null);
        setErrorPlantilla('No se pudo generar la vista previa del acta.');
        return;
      }
      const blob = await res.blob();
      setPreviewUrl(URL.createObjectURL(blob));
    } catch {
      setPreviewUrl(null);
      setErrorPlantilla('No se pudo generar la vista previa del acta.');
    } finally {
      setCargandoPreview(false);
    }
  }

  async function confirmarEmision() {
    if (!plantillaActiva || llamadosSel.length !== 3) return;
    setAviso(null);
    try {
      const res = await emitirActaCompromiso(
        plantillaActiva,
        llamadosSel,
        plantillaSel,
        fechaGeneracion,
      );
      setAviso({ ok: res.ok, mensaje: res.mensaje });
      if (res.ok) setPlantillaActiva(null);
    } catch {
      setAviso({ ok: false, mensaje: 'No se pudo emitir el acta.' });
    }
  }

  const excusasFiltradas = excusas.filter(
    (e) => filtroExcusa.length === 0 || filtroExcusa.includes(e.estado),
  );
  const llamadosFiltrados = llamados.filter(
    (l) => filtroLlamado.length === 0 || filtroLlamado.includes(l.estado),
  );
  const actasFiltradas = actas.filter(
    (a) => filtroActa.length === 0 || filtroActa.includes(a.estado),
  );

  const opcionesEstadoExcusa = contarOpciones(excusas.map((e) => e.estado));
  const opcionesEstadoLlamado = contarOpciones(llamados.map((l) => l.estado));
  const opcionesEstadoActa = contarOpciones(actas.map((a) => a.estado));

  const tarjeta = (
    seleccion: Seccion,
    titulo: string,
    valor: number,
    detalle: string,
  ) => (
    <button
      type="button"
      onClick={() => setSeccion(seleccion)}
      aria-pressed={seccion === seleccion}
      className={`rounded-xl bg-white p-4 border text-left shadow-sm transition-all cursor-pointer ${
        seccion === seleccion
          ? 'border-[#A3161A] ring-2 ring-[#A3161A]/15'
          : 'border-[#CCCCCC]/70 hover:border-[#A3161A]/50'
      }`}
    >
      <p className="text-xs font-bold text-[#595959]">{titulo}</p>
      <p className="mt-1 text-2xl font-extrabold tabular-nums text-[#A3161A]">
        {valor}
      </p>
      <p className="mt-1 text-[11px] font-semibold text-[#595959]">{detalle}</p>
    </button>
  );

  return (
    <div className="space-y-6">
      <dialog
        ref={dialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setAccionDialogo(null);
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) setAccionDialogo(null);
        }}
        aria-labelledby="disciplina-dialog-titulo"
        className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
      >
        {accionDialogo && (
          <form onSubmit={confirmarDialogo} className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
              <h3 id="disciplina-dialog-titulo" className="text-base font-bold text-[#262626]">
                {tituloDialogo}
              </h3>
              <button
                type="button"
                onClick={() => setAccionDialogo(null)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor="disciplina-dialog-texto"
                className="block text-xs font-semibold text-[#595959]"
              >
                {etiquetaDialogo}
              </label>
              <textarea
                id="disciplina-dialog-texto"
                rows={3}
                value={textoDialogo}
                onChange={(e) => {
                  setTextoDialogo(e.target.value);
                  setErrorDialogo(null);
                }}
                required={accionDialogo.tipo === 'LEVANTAR' || accionDialogo.tipo === 'REVOCAR'}
                placeholder="Escribe aquí..."
                className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
              />
              {errorDialogo && <EstadoMensaje mensaje={errorDialogo} ok={false} />}
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setAccionDialogo(null)}
                className="rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-semibold text-[#595959] hover:text-[#262626] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={pendiente}
                className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
              >
                Confirmar
              </button>
            </div>
          </form>
        )}
      </dialog>

      {/* Diálogo Emitir llamado manual */}
      <dialog
        ref={emitirDialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setEmitirAbierto(false);
        }}
        onClick={(e) => {
          if (e.target === emitirDialogRef.current) setEmitirAbierto(false);
        }}
        aria-labelledby="emitir-dialog-titulo"
        className="m-auto w-[min(92vw,28rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
      >
        <form action={accionLlamado} className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
            <h3 id="emitir-dialog-titulo" className="text-base font-bold text-[#262626] flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 text-[#A3161A]" />
              Emitir llamado de atención
            </h3>
            <button
              type="button"
              onClick={() => setEmitirAbierto(false)}
              aria-label="Cerrar ventana"
              className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <SelectorBecario
            name="becarioId"
            required
            value={becarioSel}
            onChange={setBecarioSel}
            opciones={opcionesBecario}
            ariaLabel="Seleccionar becario"
            placeholder="Buscar becario..."
          />
          <textarea
            name="motivo"
            aria-label="Motivo del llamado de atención"
            required
            minLength={5}
            rows={3}
            placeholder="Motivo del llamado de atención..."
            className="w-full rounded-lg border border-[#CCCCCC] p-2.5 text-sm focus:border-[#A3161A] focus:ring-2 focus:ring-[#A3161A]/20 focus:outline-none"
          />
          <EstadoMensaje mensaje={msgLlamado} />
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setEmitirAbierto(false)}
              className="rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-semibold text-[#595959] hover:text-[#262626] cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={cargandoLlamado || !becarioSel}
              className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
            >
              {cargandoLlamado ? 'Emitiendo...' : 'Emitir llamado'}
            </button>
          </div>
        </form>
      </dialog>

      {/* Diálogo Plantillas de acta (preview + emisión) */}
      <dialog
        ref={plantillaDialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setPlantillaActiva(null);
        }}
        onClick={(e) => {
          if (e.target === plantillaDialogRef.current) setPlantillaActiva(null);
        }}
        aria-labelledby="plantillas-dialog-titulo"
        className="m-auto w-[min(92vw,44rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
      >
        {actaEnEdicion && (
          <div className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
              <h3
                id="plantillas-dialog-titulo"
                className="text-base font-bold text-[#262626] flex items-center gap-2"
              >
                <FileText className="h-4 w-4 text-[#A3161A]" />
                Emitir acta · {actaEnEdicion.becarioNombre} (ciclo #{actaEnEdicion.numeroCiclo})
              </h3>
              <button
                type="button"
                onClick={() => setPlantillaActiva(null)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <label className="block space-y-1 text-xs font-bold text-[#595959]">
              <span>Plantilla de acta</span>
              <select
                value={plantillaSel}
                onChange={(e) => setPlantillaSel(e.target.value)}
                className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
              >
                <option value="">Selecciona una plantilla...</option>
                {plantillas.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nombre}
                  </option>
                ))}
              </select>
            </label>

            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-[#595959]">
                Llamados vinculados (selecciona 3) · {llamadosSel.length}/3
              </span>
              {llamadosDisponibles.length === 0 ? (
                <p className="text-xs text-[#595959]">
                  No hay llamados vigentes para este becario en el periodo.
                </p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {llamadosDisponibles.map((l) => {
                    const marcado = llamadosSel.includes(l.id);
                    return (
                      <label
                        key={l.id}
                        className="flex items-start gap-2 rounded-lg border border-[#CCCCCC]/60 bg-white p-2.5 text-xs cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={marcado}
                          onChange={() =>
                            setLlamadosSel((prev) =>
                              marcado
                                ? prev.filter((x) => x !== l.id)
                                : prev.length >= 3
                                  ? prev
                                  : [...prev, l.id],
                            )
                          }
                          className="mt-0.5 h-3.5 w-3.5 accent-[#A3161A] cursor-pointer"
                        />
                        <span className="min-w-0">
                          <span className="block font-bold text-[#262626]">
                            {l.eventoNombre ?? l.jornadaStaffNombre ?? 'Llamado institucional'}
                          </span>
                          <span className="text-[#595959]">{l.motivo}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <label className="block space-y-1 text-xs font-bold text-[#595959]">
              <span>Fecha de generación</span>
              <input
                type="date"
                value={fechaGeneracion}
                onChange={(e) => setFechaGeneracion(e.target.value)}
                className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
              />
            </label>

            {previewUrl && (
              <div className="space-y-2">
                <p className="text-xs font-bold text-[#262626]">Vista previa</p>
                <iframe
                  title="Vista previa del acta"
                  src={previewUrl}
                  className="h-72 w-full rounded-lg border border-[#CCCCCC]/70 bg-white"
                />
              </div>
            )}

            {errorPlantilla && <EstadoMensaje mensaje={errorPlantilla} ok={false} />}

            <div className="flex flex-wrap justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={generarPreview}
                disabled={cargandoPreview || !plantillaSel || llamadosSel.length !== 3}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] disabled:opacity-50 cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                {cargandoPreview ? 'Generando...' : 'Vista previa'}
              </button>
              <button
                type="button"
                onClick={confirmarEmision}
                disabled={!plantillaSel || llamadosSel.length !== 3 || !previewUrl}
                className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
              >
                Emitir acta
              </button>
            </div>
          </div>
        )}
      </dialog>

      <EstadoMensaje mensaje={aviso} variante="banner" />

      {/* Tarjetas resumen como pestañas */}
      <div className="grid gap-3 sm:grid-cols-3">
        {tarjeta('llamados', 'Llamados de atención', vigentes, `${llamados.length} registros · vigentes destacados`)}
        {tarjeta('excusas', 'Excusas radicadas', excusasPendientes, `${excusas.length} registros · pendientes destacadas`)}
        {tarjeta('actas', 'Actas de compromiso', actasActivas, `${actas.length} registros · activas destacadas`)}
      </div>

      {seccion === 'llamados' && (
        <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-[#262626]">
              Llamados de atención ({llamadosFiltrados.length})
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <FiltroColumnaExcel
                titulo="Estado"
                ordenActivo={null}
                onOrdenar={() => {}}
                opciones={opcionesEstadoLlamado}
                seleccionados={filtroLlamado}
                onAplicarFiltro={setFiltroLlamado}
              />
              <button
                type="button"
                onClick={() => {
                  setEmitirAbierto(true);
                  setBecarioSel('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                Emitir llamado
              </button>
            </div>
          </div>

          {llamadosFiltrados.length === 0 ? (
            <p className="text-xs text-[#595959]">No hay llamados en este periodo.</p>
          ) : (
            <div className="space-y-2">
              {llamadosFiltrados.map((l) => (
                <div
                  key={l.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#CCCCCC]/60 bg-[#F7F7F7]/60 p-4"
                >
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#262626]">
                        {l.becarioNombre}
                      </span>
                      <span className="text-xs text-[#595959]">({l.becarioDocumento})</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          l.estado === 'VIGENTE'
                            ? 'bg-[#A3161A]/15 text-[#A3161A]'
                            : 'bg-[#EAEAEA] text-[#595959]'
                        }`}
                      >
                        {l.estado}
                      </span>
                    </div>
                    {(l.eventoNombre || l.jornadaStaffNombre) && (
                      <p className="text-xs font-semibold text-[#A3161A]">
                        {l.eventoNombre
                          ? `Reunión: ${l.eventoNombre}`
                          : `Jornada Staff: ${l.jornadaStaffNombre}`}
                      </p>
                    )}
                    <p className="text-xs text-[#262626]">{l.motivo}</p>
                    <p className="text-[11px] text-[#595959]">
                      Emitido: {l.creadoEnTexto}
                      {l.motivoAnulacion ? ` · Levantado: ${l.motivoAnulacion}` : ''}
                    </p>
                  </div>
                  {l.estado === 'VIGENTE' && (
                    <button
                      type="button"
                      disabled={pendiente}
                      onClick={() => abrirDialogo({ tipo: 'LEVANTAR', id: l.id })}
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-3 py-1.5 font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>Levantar</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {seccion === 'excusas' && (
        <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-[#262626]">
              Excusas radicadas ({excusasFiltradas.length})
            </h2>
            <FiltroColumnaExcel
              titulo="Estado"
              ordenActivo={null}
              onOrdenar={() => {}}
              opciones={opcionesEstadoExcusa}
              seleccionados={filtroExcusa}
              onAplicarFiltro={setFiltroExcusa}
            />
          </div>

          {excusasFiltradas.length === 0 ? (
            <p className="text-xs text-[#595959]">No hay excusas en este periodo.</p>
          ) : (
            <div className="space-y-2.5">
              {excusasFiltradas.map((ex) => (
                <article
                  key={ex.id}
                  className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#CCCCCC]/60 bg-[#F7F7F7]/60 p-4"
                >
                  <div className="space-y-1 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-bold text-sm text-[#262626]">
                        {ex.becarioNombre}
                      </span>
                      <span className="text-xs text-[#595959]">({ex.becarioDocumento})</span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                          ex.estado === 'APROBADA'
                            ? 'bg-[#078930]/15 text-[#078930]'
                            : ex.estado === 'RECHAZADA'
                              ? 'bg-[#A3161A]/15 text-[#A3161A]'
                              : 'bg-[#FCD116]/30 text-[#262626]'
                        }`}
                      >
                        {ex.estado}
                      </span>
                    </div>
                    {(ex.eventoNombre || ex.jornadaStaffNombre) && (
                      <p className="text-xs font-semibold text-[#A3161A]">
                        {ex.eventoNombre
                          ? `Reunión: ${ex.eventoNombre}`
                          : `Jornada Staff: ${ex.jornadaStaffNombre}`}
                      </p>
                    )}
                    <p className="text-xs text-[#262626]">{ex.motivo}</p>
                    <p className="text-[11px] text-[#595959]">
                      Radicada: {ex.creadoEnTexto}
                      {ex.observacionAdmin ? ` · Obs OP-A: ${ex.observacionAdmin}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <a
                      href={`/api/excusas/${ex.id}/soporte`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-3 py-1.5 text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>Ver soporte</span>
                    </a>
                    {ex.estado === 'PENDIENTE' && (
                      <>
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => abrirDialogo({ tipo: 'REVISAR', id: ex.id, decision: 'APROBADA' })}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#078930] px-3 py-1.5 text-white hover:opacity-90 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Aprobar</span>
                        </button>
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => abrirDialogo({ tipo: 'REVISAR', id: ex.id, decision: 'RECHAZADA' })}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#A3161A] px-3 py-1.5 text-white hover:bg-[#7A1013] cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Rechazar</span>
                        </button>
                      </>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {seccion === 'actas' && (
        <div className="rounded-xl bg-white p-5 shadow-sm border border-[#CCCCCC]/70 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-extrabold text-[#262626]">
              Actas de Compromiso (3 llamados = 1 acta) ({actasFiltradas.length})
            </h2>
            <FiltroColumnaExcel
              titulo="Estado"
              ordenActivo={null}
              onOrdenar={() => {}}
              opciones={opcionesEstadoActa}
              seleccionados={filtroActa}
              onAplicarFiltro={setFiltroActa}
            />
          </div>

          {actasFiltradas.length === 0 ? (
            <p className="text-xs text-[#595959]">
              Ningún becario ha alcanzado 3 llamados vigentes en este periodo.
            </p>
          ) : (
            <div className="space-y-2">
              {actasFiltradas.map((a) => {
                const esBorrador = a.estado === 'PENDIENTE' && !a.emitida;
                const puedeEmitir = esBorrador;
                const puedeFirmar = a.estado === 'PENDIENTE' && a.emitida && !a.revocada;
                const puedeRevocar =
                  (a.estado === 'PENDIENTE' || a.estado === 'FIRMADA') &&
                  a.emitida &&
                  !a.revocada;
                const puedeDescargar = a.emitida;
                return (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#CCCCCC]/60 p-3.5 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="font-extrabold text-[#262626]">
                        {a.becarioNombre} ({a.becarioDocumento}) · Ciclo #{a.numeroCiclo}
                        <span className="ml-2 rounded-full bg-[#A3161A]/10 px-2 py-0.5 text-[10px] font-bold text-[#A3161A]">
                          {a.revocada ? 'Revocada' : a.emitida ? 'Emitida' : 'Borrador'}
                        </span>
                      </p>
                      <p className="text-[#595959]">
                        Estado: <strong>{a.estado}</strong> · Generada: {a.creadoEnTexto}
                      </p>
                      {a.motivoAnulacion && (
                        <p className="text-[#078930] italic">Anulación: {a.motivoAnulacion}</p>
                      )}
                      {a.observaciones && <p className="text-[#595959]">{a.observaciones}</p>}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {puedeDescargar && (
                        <a
                          href={`/api/disciplina/actas/${a.id}/pdf`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-3 py-1.5 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>PDF</span>
                        </a>
                      )}
                      {puedeEmitir && (
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => abrirPlantillas(a.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#A3161A] px-3 py-1.5 font-bold text-white hover:bg-[#7A1013] cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Plantillas de acta</span>
                        </button>
                      )}
                      {puedeFirmar && (
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => abrirDialogo({ tipo: 'FIRMAR', id: a.id })}
                          className="rounded-lg bg-[#078930] px-3 py-1.5 font-bold text-white hover:opacity-90 cursor-pointer"
                        >
                          Marcar firmada
                        </button>
                      )}
                      {puedeRevocar && (
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => abrirDialogo({ tipo: 'REVOCAR', id: a.id })}
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] px-3 py-1.5 font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          <span>Revocar</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

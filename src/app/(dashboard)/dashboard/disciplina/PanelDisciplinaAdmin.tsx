'use client';
import { useActionState, useCallback, useEffect, useRef, useState, useTransition } from 'react';
import {
  Check,
  ExternalLink,
  FileText,
  Pencil,
  Plus,
  Printer,
  ShieldAlert,
  Undo2,
  X,
} from 'lucide-react';
import {
  emitirActaCompromiso,
  emitirLlamadoManual,
  guardarPlantillaActa,
  levantarLlamado,
  marcarActaFirmada,
  prepararActaCompromiso,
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
  becarioId: string;
  becarioNombre: string;
  becarioDocumento: string;
  eventoNombre: string | null;
  jornadaStaffNombre: string | null;
  motivo: string;
  estado: 'VIGENTE' | 'ANULADO';
  motivoAnulacion: string | null;
  vinculadoActaActiva: boolean;
  creadoEnTexto: string;
};

export type ActaAdminItem = {
  id: string;
  becarioId: string;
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
  activa: boolean;
};

type Seccion = 'llamados' | 'excusas' | 'actas';

type AccionDialogo =
  | { tipo: 'REVISAR'; id: string; decision: 'APROBADA' | 'RECHAZADA' }
  | { tipo: 'LEVANTAR'; id: string }
  | { tipo: 'FIRMAR'; id: string }
  | { tipo: 'REVOCAR'; id: string }
  | null;

const PLACEHOLDERS_PLANTILLA = [
  '{nombre}',
  '{documento}',
  '{promocion}',
  '{fecha_acta}',
  '{fechas_llamados}',
  '{motivos_llamados}',
] as const;

function contarOpciones(valores: string[]): OpcionFiltroColumna[] {
  const mapa = new Map<string, number>();
  for (const v of valores) mapa.set(v, (mapa.get(v) ?? 0) + 1);
  return Array.from(mapa.entries())
    .sort(([a], [b]) => a.localeCompare(b, 'es'))
    .map(([value, count]) => ({ value, label: value, count }));
}

function ordenarPorEstado<T extends { estado: string }>(
  items: T[],
  orden: 'asc' | 'desc' | null,
): T[] {
  if (!orden) return items;
  return [...items].sort((a, b) =>
    orden === 'asc'
      ? a.estado.localeCompare(b.estado, 'es')
      : b.estado.localeCompare(a.estado, 'es'),
  );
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
  const [ordenExcusa, setOrdenExcusa] = useState<'asc' | 'desc' | null>(null);
  const [ordenLlamado, setOrdenLlamado] = useState<'asc' | 'desc' | null>(null);
  const [ordenActa, setOrdenActa] = useState<'asc' | 'desc' | null>(null);

  const [becarioSel, setBecarioSel] = useState('');
  const [emitirAbierto, setEmitirAbierto] = useState(false);
  const emitirFormRef = useRef<HTMLFormElement>(null);
  const [msgLlamado, accionLlamado, cargandoLlamado] = useActionState(
    emitirLlamadoManual,
    undefined,
  );

  const [accionDialogo, setAccionDialogo] = useState<AccionDialogo>(null);
  const [textoDialogo, setTextoDialogo] = useState('');
  const [recrearBorrador, setRecrearBorrador] = useState(false);
  const [errorDialogo, setErrorDialogo] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const emitirDialogRef = useRef<HTMLDialogElement>(null);

  // Emisión de actas (preview + edición opcional + snapshot)
  const [plantillaActiva, setPlantillaActiva] = useState<string | null>(null);
  const [plantillaSel, setPlantillaSel] = useState('');
  const [llamadosSel, setLlamadosSel] = useState<string[]>([]);
  const [fechaGeneracion, setFechaGeneracion] = useState(hoyBogotaYmd());
  const [cuerpoFinal, setCuerpoFinal] = useState('');
  const [textoPreparado, setTextoPreparado] = useState(false);
  const [preparandoTexto, setPreparandoTexto] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [cargandoPreview, setCargandoPreview] = useState(false);
  const [errorPlantilla, setErrorPlantilla] = useState<string | null>(null);
  const plantillaDialogRef = useRef<HTMLDialogElement>(null);
  const previewUrlRef = useRef<string | null>(null);
  const previewAbortRef = useRef<AbortController | null>(null);
  const previewSeqRef = useRef(0);

  // CRUD de plantillas de acta
  const [crudAbierto, setCrudAbierto] = useState(false);
  const crudDialogRef = useRef<HTMLDialogElement>(null);
  const [tplEditId, setTplEditId] = useState<string | null>(null);
  const [tplNombre, setTplNombre] = useState('');
  const [tplDescripcion, setTplDescripcion] = useState('');
  const [tplCuerpo, setTplCuerpo] = useState('');
  const [tplActiva, setTplActiva] = useState(true);
  const [msgPlantillaCrud, setMsgPlantillaCrud] = useState<{
    ok: boolean;
    mensaje: string;
  } | null>(null);

  const limpiarPreview = useCallback(() => {
    previewSeqRef.current += 1;
    if (previewAbortRef.current) {
      previewAbortRef.current.abort();
      previewAbortRef.current = null;
    }
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
    setPreviewUrl(null);
    setCargandoPreview(false);
  }, []);

  const establecerPreviewUrl = useCallback((url: string | null) => {
    if (previewUrlRef.current && previewUrlRef.current !== url) {
      URL.revokeObjectURL(previewUrlRef.current);
    }
    previewUrlRef.current = url;
    setPreviewUrl(url);
  }, []);

  useEffect(() => {
    return () => {
      if (previewAbortRef.current) previewAbortRef.current.abort();
      if (previewUrlRef.current) URL.revokeObjectURL(previewUrlRef.current);
    };
  }, []);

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
      limpiarPreview();
      setLlamadosSel([]);
      setPlantillaSel('');
      setCuerpoFinal('');
      setTextoPreparado(false);
      setErrorPlantilla(null);
    }
  }, [plantillaActiva, limpiarPreview]);

  useEffect(() => {
    const dlg = crudDialogRef.current;
    if (!dlg) return;
    if (crudAbierto) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [crudAbierto]);

  useEffect(() => {
    const dlg = emitirDialogRef.current;
    if (!dlg) return;
    if (emitirAbierto) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [emitirAbierto]);

  // Cierra y limpia el formulario de "emitir llamado" al tener éxito.
  useEffect(() => {
    if (typeof msgLlamado === 'string' && msgLlamado.includes('emitido')) {
      setAviso({ ok: true, mensaje: msgLlamado });
      setEmitirAbierto(false);
      setBecarioSel('');
      emitirFormRef.current?.reset();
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
  const actasActivas = actas.filter((a) => a.estado !== 'ANULADA').length;
  const plantillasActivas = plantillas.filter((p) => p.activa);

  function abrirDialogo(accion: Exclude<AccionDialogo, null>) {
    setTextoDialogo('');
    setRecrearBorrador(false);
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
    const recrear = recrearBorrador;
    setErrorDialogo(null);
    setAviso(null);
    iniciarTransicion(async () => {
      try {
        const res =
          actual.tipo === 'REVISAR'
            ? await revisarExcusa(actual.id, actual.decision, texto)
            : actual.tipo === 'LEVANTAR'
              ? await levantarLlamado(actual.id, texto)
              : actual.tipo === 'REVOCAR'
                ? await revocarActaCompromiso(actual.id, texto, recrear)
                : await marcarActaFirmada(actual.id, texto);

        if (!res.ok) {
          setErrorDialogo(res.mensaje);
          return;
        }
        setAviso({ ok: true, mensaje: res.mensaje });
        setAccionDialogo(null);
      } catch {
        setErrorDialogo('No se pudo completar la operación.');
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

  function abrirEmisionActa(actaId: string) {
    limpiarPreview();
    setPlantillaSel('');
    setLlamadosSel([]);
    setFechaGeneracion(hoyBogotaYmd());
    setCuerpoFinal('');
    setTextoPreparado(false);
    setErrorPlantilla(null);
    setPlantillaActiva(actaId);
  }

  function reiniciarFormularioEmision() {
    setCuerpoFinal('');
    setTextoPreparado(false);
    limpiarPreview();
    setErrorPlantilla(null);
  }

  function abrirCrudPlantillas() {
    setTplEditId(null);
    setTplNombre('');
    setTplDescripcion('');
    setTplCuerpo('');
    setTplActiva(true);
    setMsgPlantillaCrud(null);
    setCrudAbierto(true);
  }

  function cargarPlantillaEnEditor(p: PlantillaActaItem) {
    setTplEditId(p.id);
    setTplNombre(p.nombre);
    setTplDescripcion(p.descripcion ?? '');
    setTplCuerpo(p.cuerpoTexto);
    setTplActiva(p.activa);
    setMsgPlantillaCrud(null);
  }

  function guardarPlantillaSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsgPlantillaCrud(null);
    iniciarTransicion(async () => {
      try {
        const res = await guardarPlantillaActa(
          {
            nombre: tplNombre,
            descripcion: tplDescripcion.trim() || null,
            cuerpoTexto: tplCuerpo,
            activa: tplActiva,
          },
          tplEditId ?? undefined,
        );
        setMsgPlantillaCrud({ ok: res.ok, mensaje: res.mensaje });
        if (res.ok && !tplEditId) {
          setTplNombre('');
          setTplDescripcion('');
          setTplCuerpo('');
          setTplActiva(true);
        }
      } catch {
        setMsgPlantillaCrud({
          ok: false,
          mensaje: 'No se pudo guardar la plantilla.',
        });
      }
    });
  }

  const actaEnEdicion = actas.find((a) => a.id === plantillaActiva);
  const llamadosDisponibles = actaEnEdicion
    ? llamados.filter(
        (l) =>
          l.becarioId === actaEnEdicion.becarioId &&
          l.estado === 'VIGENTE' &&
          !l.vinculadoActaActiva,
      )
    : [];

  async function manejarPrepararTexto() {
    if (!plantillaActiva || !plantillaSel || llamadosSel.length !== 3) {
      setErrorPlantilla('Selecciona una plantilla y exactamente 3 llamados vigentes.');
      return;
    }
    setPreparandoTexto(true);
    setErrorPlantilla(null);
    try {
      const res = await prepararActaCompromiso({
        actaId: plantillaActiva,
        plantillaId: plantillaSel,
        llamadoIds: llamadosSel,
        fechaGeneracion,
      });
      if (!res.ok) {
        setErrorPlantilla(res.mensaje);
        return;
      }
      limpiarPreview();
      setCuerpoFinal(res.texto);
      setTextoPreparado(true);
    } catch {
      setErrorPlantilla('No se pudo preparar el texto del acta.');
    } finally {
      setPreparandoTexto(false);
    }
  }

  async function generarPreview() {
    if (!plantillaActiva || !plantillaSel || llamadosSel.length !== 3) {
      setErrorPlantilla('Selecciona una plantilla y exactamente 3 llamados vigentes.');
      return;
    }
    const seq = ++previewSeqRef.current;
    if (previewAbortRef.current) {
      previewAbortRef.current.abort();
    }
    const controller = new AbortController();
    previewAbortRef.current = controller;

    setCargandoPreview(true);
    setErrorPlantilla(null);
    try {
      const res = await fetch('/api/disciplina/actas/preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          actaId: plantillaActiva,
          plantillaId: plantillaSel,
          llamadoIds: llamadosSel,
          fechaGeneracion,
          cuerpoFinal: cuerpoFinal.trim() ? cuerpoFinal : undefined,
        }),
      });
      if (seq !== previewSeqRef.current) return;
      if (!res.ok) {
        let mensajeError = 'No se pudo generar la vista previa del acta.';
        try {
          const body = (await res.json()) as { error?: string };
          if (body?.error) mensajeError = body.error;
        } catch {
          // Mantiene mensaje por defecto si la respuesta no es JSON.
        }
        establecerPreviewUrl(null);
        setErrorPlantilla(mensajeError);
        return;
      }
      const blob = await res.blob();
      if (seq !== previewSeqRef.current) return;
      establecerPreviewUrl(URL.createObjectURL(blob));
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      if (seq !== previewSeqRef.current) return;
      establecerPreviewUrl(null);
      setErrorPlantilla('No se pudo generar la vista previa del acta.');
    } finally {
      if (seq === previewSeqRef.current) {
        setCargandoPreview(false);
        previewAbortRef.current = null;
      }
    }
  }

  function confirmarEmision() {
    if (!plantillaActiva || !plantillaSel || llamadosSel.length !== 3 || !previewUrl) return;
    setErrorPlantilla(null);
    setAviso(null);
    iniciarTransicion(async () => {
      try {
        const res = await emitirActaCompromiso({
          actaId: plantillaActiva,
          plantillaId: plantillaSel,
          llamadoIds: llamadosSel,
          fechaGeneracion,
          cuerpoFinal: cuerpoFinal.trim() ? cuerpoFinal : undefined,
        });
        if (!res.ok) {
          setErrorPlantilla(res.mensaje);
          return;
        }
        setAviso({ ok: true, mensaje: res.mensaje });
        setPlantillaActiva(null);
      } catch {
        setErrorPlantilla('No se pudo emitir el acta.');
      }
    });
  }

  const excusasFiltradas = ordenarPorEstado(
    excusas.filter(
      (e) => filtroExcusa.length === 0 || filtroExcusa.includes(e.estado),
    ),
    ordenExcusa,
  );
  const llamadosFiltrados = ordenarPorEstado(
    llamados.filter(
      (l) => filtroLlamado.length === 0 || filtroLlamado.includes(l.estado),
    ),
    ordenLlamado,
  );
  const actasFiltradas = ordenarPorEstado(
    actas.filter(
      (a) => filtroActa.length === 0 || filtroActa.includes(a.estado),
    ),
    ordenActa,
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
              {accionDialogo.tipo === 'REVOCAR' && (
                <label className="mt-2 flex items-center gap-2 text-xs font-semibold text-[#262626] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={recrearBorrador}
                    onChange={(e) => setRecrearBorrador(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[#A3161A] cursor-pointer"
                  />
                  <span>Crear nuevo borrador para reemitir</span>
                </label>
              )}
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
        <form ref={emitirFormRef} action={accionLlamado} className="p-5 space-y-4">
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

      {/* Diálogo CRUD de plantillas de acta */}
      <dialog
        ref={crudDialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setCrudAbierto(false);
        }}
        onClick={(e) => {
          if (e.target === crudDialogRef.current) setCrudAbierto(false);
        }}
        aria-labelledby="crud-plantillas-titulo"
        className="m-auto w-[min(94vw,52rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
      >
        <div className="p-5 space-y-4">
          <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
            <h3
              id="crud-plantillas-titulo"
              className="text-base font-bold text-[#262626] flex items-center gap-2"
            >
              <FileText className="h-4 w-4 text-[#A3161A]" />
              Plantillas de acta
            </h3>
            <button
              type="button"
              onClick={() => setCrudAbierto(false)}
              aria-label="Cerrar ventana"
              className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#595959]">
                  Plantillas registradas ({plantillas.length})
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setTplEditId(null);
                    setTplNombre('');
                    setTplDescripcion('');
                    setTplCuerpo('');
                    setTplActiva(true);
                    setMsgPlantillaCrud(null);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1 text-[11px] font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Nueva plantilla
                </button>
              </div>
              {plantillas.length === 0 ? (
                <p className="text-xs text-[#595959]">Aún no hay plantillas creadas.</p>
              ) : (
                <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                  {plantillas.map((p) => (
                    <div
                      key={p.id}
                      className={`rounded-lg border p-3 text-xs space-y-1 ${
                        tplEditId === p.id
                          ? 'border-[#A3161A] bg-[#A3161A]/5'
                          : 'border-[#CCCCCC]/70 bg-[#F7F7F7]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-[#262626] truncate">{p.nombre}</p>
                          <span
                            className={`mt-0.5 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              p.activa
                                ? 'bg-[#078930]/15 text-[#078930]'
                                : 'bg-neutral-200 text-[#595959]'
                            }`}
                          >
                            {p.activa ? 'Activa' : 'Inactiva'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => cargarPlantillaEnEditor(p)}
                          className="inline-flex shrink-0 items-center gap-1 rounded-md border border-[#CCCCCC] bg-white px-2 py-1 text-[11px] font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                        >
                          <Pencil className="h-3 w-3" />
                          Editar
                        </button>
                      </div>
                      {p.descripcion && (
                        <p className="text-[#595959] line-clamp-2">{p.descripcion}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <form onSubmit={guardarPlantillaSubmit} className="space-y-3">
              <p className="text-xs font-bold text-[#262626]">
                {tplEditId ? 'Editar plantilla' : 'Crear nueva plantilla'}
              </p>
              <label className="block space-y-1 text-xs font-bold text-[#595959]">
                <span>Nombre</span>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={tplNombre}
                  onChange={(e) => setTplNombre(e.target.value)}
                  placeholder="Ej. Inasistencia reiterada"
                  className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
                />
              </label>
              <label className="block space-y-1 text-xs font-bold text-[#595959]">
                <span>Descripción (opcional)</span>
                <input
                  type="text"
                  maxLength={300}
                  value={tplDescripcion}
                  onChange={(e) => setTplDescripcion(e.target.value)}
                  placeholder="Cuándo usar esta plantilla..."
                  className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
                />
              </label>
              <label className="block space-y-1 text-xs font-bold text-[#595959]">
                <span>Cuerpo de la plantilla (texto plano)</span>
                <textarea
                  required
                  rows={6}
                  maxLength={2800}
                  value={tplCuerpo}
                  onChange={(e) => setTplCuerpo(e.target.value)}
                  placeholder="Escribe el texto del acta..."
                  className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-xs font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
                />
              </label>
              <p className="text-[11px] text-[#595959]">
                Marcadores permitidos:{' '}
                <span className="font-mono text-[#262626]">
                  {PLACEHOLDERS_PLANTILLA.join(', ')}
                </span>
              </p>
              <label className="flex items-center gap-2 text-xs font-semibold text-[#262626] cursor-pointer">
                <input
                  type="checkbox"
                  checked={tplActiva}
                  onChange={(e) => setTplActiva(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#A3161A] cursor-pointer"
                />
                <span>Plantilla activa para emitir actas</span>
              </label>
              <EstadoMensaje mensaje={msgPlantillaCrud} />
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCrudAbierto(false)}
                  className="rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-semibold text-[#595959] hover:text-[#262626] cursor-pointer"
                >
                  Cerrar
                </button>
                <button
                  type="submit"
                  disabled={pendiente}
                  className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
                >
                  {pendiente ? 'Guardando...' : tplEditId ? 'Guardar cambios' : 'Crear plantilla'}
                </button>
              </div>
            </form>
          </div>
        </div>
      </dialog>

      {/* Diálogo Emisión de acta (preview + edición opcional + emisión) */}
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
        className="m-auto w-[min(92vw,46rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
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
                onChange={(e) => {
                  setPlantillaSel(e.target.value);
                  reiniciarFormularioEmision();
                }}
                className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
              >
                <option value="">Selecciona una plantilla...</option>
                {plantillasActivas.map((p) => (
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
                  No hay llamados vigentes libres para este becario en el periodo.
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
                          onChange={() => {
                            setLlamadosSel((prev) =>
                              marcado
                                ? prev.filter((x) => x !== l.id)
                                : prev.length >= 3
                                  ? prev
                                  : [...prev, l.id],
                            );
                            reiniciarFormularioEmision();
                          }}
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
                onChange={(e) => {
                  setFechaGeneracion(e.target.value);
                  reiniciarFormularioEmision();
                }}
                className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
              />
            </label>

            {textoPreparado && (
              <label className="block space-y-1 text-xs font-bold text-[#595959]">
                <span>Texto final del acta (editable antes de previsualizar y emitir)</span>
                <textarea
                  rows={8}
                  maxLength={12000}
                  value={cuerpoFinal}
                  onChange={(e) => {
                    setCuerpoFinal(e.target.value);
                    limpiarPreview();
                    setErrorPlantilla(null);
                  }}
                  className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-xs font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
                />
              </label>
            )}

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
                onClick={manejarPrepararTexto}
                disabled={preparandoTexto || !plantillaSel || llamadosSel.length !== 3}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] disabled:opacity-50 cursor-pointer"
              >
                <Pencil className="h-3.5 w-3.5" />
                {preparandoTexto ? 'Preparando...' : 'Preparar texto'}
              </button>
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
                disabled={!plantillaSel || llamadosSel.length !== 3 || !previewUrl || pendiente}
                className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
              >
                {pendiente ? 'Emitiendo...' : 'Emitir acta'}
              </button>
            </div>
          </div>
        )}
      </dialog>

      <EstadoMensaje mensaje={aviso} variante="banner" />

      {/* Tarjetas resumen como pestañas */}
      <div className="grid gap-3 sm:grid-cols-3">
        {tarjeta('llamados', 'Llamados vigentes', vigentes, `${llamados.length} registros · vigentes destacados`)}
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
                ordenActivo={ordenLlamado}
                onOrdenar={setOrdenLlamado}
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
              ordenActivo={ordenExcusa}
              onOrdenar={setOrdenExcusa}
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
            <div className="flex flex-wrap items-center gap-2">
              <FiltroColumnaExcel
                titulo="Estado"
                ordenActivo={ordenActa}
                onOrdenar={setOrdenActa}
                opciones={opcionesEstadoActa}
                seleccionados={filtroActa}
                onAplicarFiltro={setFiltroActa}
              />
              <button
                type="button"
                onClick={abrirCrudPlantillas}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 py-1.5 text-xs font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
              >
                <FileText className="h-3.5 w-3.5" />
                Plantillas de acta
              </button>
            </div>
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
                const etiquetaBadge = a.revocada
                  ? 'Revocada'
                  : a.estado === 'ANULADA'
                    ? 'Anulada'
                    : a.emitida
                      ? 'Emitida'
                      : 'Borrador';
                return (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-[#CCCCCC]/60 p-3.5 text-xs"
                  >
                    <div className="space-y-0.5 min-w-0 flex-1">
                      <p className="font-extrabold text-[#262626]">
                        {a.becarioNombre} ({a.becarioDocumento}) · Ciclo #{a.numeroCiclo}
                        <span className="ml-2 rounded-full bg-[#A3161A]/10 px-2 py-0.5 text-[10px] font-bold text-[#A3161A]">
                          {etiquetaBadge}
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
                      {puedeEmitir && (
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() => abrirEmisionActa(a.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#A3161A] px-3 py-1.5 font-bold text-white hover:bg-[#7A1013] cursor-pointer"
                        >
                          <FileText className="h-3.5 w-3.5" />
                          <span>Emitir acta</span>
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

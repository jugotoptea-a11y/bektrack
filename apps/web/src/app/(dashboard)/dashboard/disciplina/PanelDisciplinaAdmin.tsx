'use client';

import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  useTransition,
} from 'react';
import { useRouter } from 'next/navigation';
import {
  Check,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  FileUp,
  Filter,
  RotateCcw,
  Search,
  ShieldAlert,
  Undo2,
  X,
} from 'lucide-react';
import {
  cambiarVisibilidadActa,
  emitirActaCompromiso,
  emitirLlamadoManual,
  levantarLlamado,
  marcarActaFirmada,
  revisarExcusa,
  revocarActaCompromiso,
} from '@/modules/disciplina/actions';
import type { ActaAdminFila, LlamadoAdminFila } from '@/modules/disciplina/queries';
import { SelectorBecario } from '@/components/ui/SelectorBecario';
import { EstadoMensaje } from '@/components/ui/EstadoMensaje';
import { hoyBogotaYmd } from '@/lib/fechas';
import {
  actualizarOrdenMultiple,
  compararTextoONulo,
  contarOpciones,
  obtenerEstadoOrden,
  ordenarPorCriterios,
  quitarOrdenMultiple,
  type CriterioOrden,
  type DireccionOrden,
} from '@/lib/tabla-orden';
import { FiltroColumnaExcel } from '../crm/FiltroColumnaExcel';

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

type Seccion = 'llamados' | 'excusas' | 'actas';

type ColumnaActa =
  | 'numeroAparicion'
  | 'promocion'
  | 'documento'
  | 'becarioNombre'
  | 'correo'
  | 'semestre'
  | 'fechaIso'
  | 'estadoEtiqueta';

type ColumnaLlamado =
  | 'promocion'
  | 'documento'
  | 'becarioNombre'
  | 'correo'
  | 'semestre'
  | 'fechaIso'
  | 'tipoEvento'
  | 'motivo'
  | 'estado';

const ETIQUETA_COL_ACTA: Record<ColumnaActa, string> = {
  numeroAparicion: 'N° Aparición',
  promocion: 'Promoción',
  documento: 'Documento',
  becarioNombre: 'Becario',
  correo: 'Correo',
  semestre: 'Semestre',
  fechaIso: 'Fecha',
  estadoEtiqueta: 'Estado',
};

const ETIQUETA_COL_LLAMADO: Record<ColumnaLlamado, string> = {
  promocion: 'Promoción',
  documento: 'Documento',
  becarioNombre: 'Becario',
  correo: 'Correo',
  semestre: 'Semestre',
  fechaIso: 'Fecha',
  tipoEvento: 'Tipo de evento',
  motivo: 'Motivo',
  estado: 'Estado',
};

type AccionDialogo =
  | { tipo: 'REVISAR'; id: string; decision: 'APROBADA' | 'RECHAZADA' }
  | { tipo: 'LEVANTAR'; id: string }
  | { tipo: 'FIRMAR'; id: string }
  | { tipo: 'REVOCAR'; id: string }
  | null;

const MAX_BYTES_PDF_CLIENTE = 3 * 1024 * 1024;

function compararNumeroONulo(
  a: number | null,
  b: number | null,
  dir: DireccionOrden,
): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return dir === 'asc' ? a - b : b - a;
}

function ordenarExcusasPorEstado(
  items: ExcusaAdminItem[],
  orden: 'asc' | 'desc' | null,
): ExcusaAdminItem[] {
  if (!orden) return items;
  return [...items].sort((a, b) =>
    orden === 'asc'
      ? a.estado.localeCompare(b.estado, 'es')
      : b.estado.localeCompare(a.estado, 'es'),
  );
}

export function PanelDisciplinaAdmin({
  periodoCodigo,
  r2Listo,
  excusas,
  llamados,
  actas,
  becarios,
}: {
  periodoCodigo: string;
  r2Listo: boolean;
  excusas: ExcusaAdminItem[];
  llamados: LlamadoAdminFila[];
  actas: ActaAdminFila[];
  becarios: { id: string; nombre: string; documento: string; programa: string }[];
}) {
  const router = useRouter();
  const [seccion, setSeccion] = useState<Seccion>('llamados');
  const [pendiente, iniciarTransicion] = useTransition();
  const [aviso, setAviso] = useState<{ ok: boolean; mensaje: string } | null>(
    null,
  );

  // Filtros y orden de Excusas
  const [filtroExcusa, setFiltroExcusa] = useState<string[]>([]);
  const [ordenExcusa, setOrdenExcusa] = useState<'asc' | 'desc' | null>(null);

  // Filtros, búsqueda, toggle y multi-orden de Llamados (paridad CRM)
  const [busquedaLlamados, setBusquedaLlamados] = useState('');
  const [mostrarLlamadosAnulados, setMostrarLlamadosAnulados] = useState(false);
  const [selPromLlamados, setSelPromLlamados] = useState<string[]>([]);
  const [selSemLlamados, setSelSemLlamados] = useState<string[]>([]);
  const [selTipoLlamados, setSelTipoLlamados] = useState<string[]>([]);
  const [selEstadoLlamados, setSelEstadoLlamados] = useState<string[]>([]);
  const [criteriosLlamados, setCriteriosLlamados] = useState<
    CriterioOrden<ColumnaLlamado>[]
  >([]);

  // Filtros, búsqueda, toggle y multi-orden de Actas (paridad CRM)
  const [busquedaActas, setBusquedaActas] = useState('');
  const [mostrarActasAnuladas, setMostrarActasAnuladas] = useState(false);
  const [selAparActas, setSelAparActas] = useState<string[]>([]);
  const [selPromActas, setSelPromActas] = useState<string[]>([]);
  const [selSemActas, setSelSemActas] = useState<string[]>([]);
  const [selEstadoActas, setSelEstadoActas] = useState<string[]>([]);
  const [criteriosActas, setCriteriosActas] = useState<
    CriterioOrden<ColumnaActa>[]
  >([]);

  // Emitir llamado manual
  const [becarioSel, setBecarioSel] = useState('');
  const [emitirAbierto, setEmitirAbierto] = useState(false);
  const emitirFormRef = useRef<HTMLFormElement>(null);
  const [msgLlamado, accionLlamado, cargandoLlamado] = useActionState(
    emitirLlamadoManual,
    undefined,
  );

  // Diálogo de confirmación (revisar excusa, levantar llamado, firmar, revocar)
  const [accionDialogo, setAccionDialogo] = useState<AccionDialogo>(null);
  const [textoDialogo, setTextoDialogo] = useState('');
  const [recrearBorrador, setRecrearBorrador] = useState(false);
  const [errorDialogo, setErrorDialogo] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const emitirDialogRef = useRef<HTMLDialogElement>(null);

  // Modal de emisión / edición de acta PDF en R2
  const [actaModalId, setActaModalId] = useState<string | null>(null);
  const [llamadosSel, setLlamadosSel] = useState<string[]>([]);
  const [fechaGeneracion, setFechaGeneracion] = useState(hoyBogotaYmd());
  const [visibleAlEmitir, setVisibleAlEmitir] = useState(false);
  const [archivoPdf, setArchivoPdf] = useState<File | null>(null);
  const [errorEmision, setErrorEmision] = useState<string | null>(null);
  const actaDialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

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
    const dlg = emitirDialogRef.current;
    if (!dlg) return;
    if (emitirAbierto) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [emitirAbierto]);

  useEffect(() => {
    const dlg = actaDialogRef.current;
    if (!dlg) return;
    if (actaModalId) {
      if (!dlg.open) dlg.showModal();
    } else if (dlg.open) {
      dlg.close();
    }
  }, [actaModalId]);

  useEffect(() => {
    if (typeof msgLlamado === 'string' && msgLlamado.includes('emitido')) {
      setAviso({ ok: true, mensaje: msgLlamado });
      setEmitirAbierto(false);
      setBecarioSel('');
      emitirFormRef.current?.reset();
      router.refresh();
    }
  }, [msgLlamado, router]);

  const opcionesBecario = useMemo(
    () =>
      becarios.map((b) => ({
        id: b.id,
        valor: b.id,
        nombre: b.nombre,
        documento: b.documento,
        programa: b.programa,
      })),
    [becarios],
  );

  // Contadores de resumen
  const vigentes = useMemo(
    () => llamados.filter((l) => l.estado === 'VIGENTE').length,
    [llamados],
  );
  const excusasPendientes = useMemo(
    () => excusas.filter((e) => e.estado === 'PENDIENTE').length,
    [excusas],
  );
  const actasActivas = useMemo(
    () => actas.filter((a) => a.estado !== 'ANULADA' && !a.revocada).length,
    [actas],
  );

  // --- Lógica tabla de LLAMADOS ---
  const llamadosBase = useMemo(
    () =>
      mostrarLlamadosAnulados
        ? llamados
        : llamados.filter((l) => l.estado === 'VIGENTE'),
    [llamados, mostrarLlamadosAnulados],
  );

  const opcionesPromLlamados = useMemo(
    () => contarOpciones(llamadosBase.map((l) => l.promocion), true),
    [llamadosBase],
  );
  const opcionesSemLlamados = useMemo(
    () =>
      contarOpciones(
        llamadosBase.map((l) => (l.semestre != null ? String(l.semestre) : '—')),
        true,
      ),
    [llamadosBase],
  );
  const opcionesTipoLlamados = useMemo(
    () => contarOpciones(llamadosBase.map((l) => l.tipoEvento)),
    [llamadosBase],
  );
  const opcionesEstadoLlamados = useMemo(
    () =>
      contarOpciones(
        llamadosBase.map((l) => (l.estado === 'VIGENTE' ? 'Vigente' : 'Anulado')),
      ),
    [llamadosBase],
  );

  const chipsLlamados = useMemo(() => {
    const chips: { clave: string; texto: string; limpiar: () => void }[] = [];
    if (selPromLlamados.length > 0) {
      chips.push({
        clave: 'promocion',
        texto: `Promoción: ${selPromLlamados.join(', ')}`,
        limpiar: () => setSelPromLlamados([]),
      });
    }
    if (selSemLlamados.length > 0) {
      chips.push({
        clave: 'semestre',
        texto: `Semestre: ${selSemLlamados.join(', ')}`,
        limpiar: () => setSelSemLlamados([]),
      });
    }
    if (selTipoLlamados.length > 0) {
      chips.push({
        clave: 'tipo',
        texto: `Tipo de evento: ${selTipoLlamados.join(', ')}`,
        limpiar: () => setSelTipoLlamados([]),
      });
    }
    if (selEstadoLlamados.length > 0) {
      chips.push({
        clave: 'estado',
        texto: `Estado: ${selEstadoLlamados.join(', ')}`,
        limpiar: () => setSelEstadoLlamados([]),
      });
    }
    return chips;
  }, [selPromLlamados, selSemLlamados, selTipoLlamados, selEstadoLlamados]);

  const hayFiltrosLlamados =
    busquedaLlamados.trim() !== '' ||
    chipsLlamados.length > 0 ||
    criteriosLlamados.length > 0;

  function limpiarTodoLlamados() {
    setBusquedaLlamados('');
    setSelPromLlamados([]);
    setSelSemLlamados([]);
    setSelTipoLlamados([]);
    setSelEstadoLlamados([]);
    setCriteriosLlamados([]);
  }

  const propsOrdenLlamado = (col: ColumnaLlamado) => {
    const estado = obtenerEstadoOrden(criteriosLlamados, col);
    return {
      ordenActivo: estado.dir,
      prioridadOrden: estado.prioridad,
      onOrdenar: (d: DireccionOrden) =>
        setCriteriosLlamados((prev) => actualizarOrdenMultiple(prev, col, d)),
      onQuitarOrden: () =>
        setCriteriosLlamados((prev) => quitarOrdenMultiple(prev, col)),
    };
  };

  const llamadosFiltradosYOrdenados = useMemo(() => {
    const q = busquedaLlamados.trim().toLowerCase();
    const filtrados = llamadosBase.filter((l) => {
      if (q) {
        const semStr = l.semestre != null ? String(l.semestre) : '';
        const coincide =
          l.becarioNombre.toLowerCase().includes(q) ||
          l.documento.toLowerCase().includes(q) ||
          l.correo.toLowerCase().includes(q) ||
          l.promocion.toLowerCase().includes(q) ||
          l.fechaIso.toLowerCase().includes(q) ||
          l.tipoEvento.toLowerCase().includes(q) ||
          l.motivo.toLowerCase().includes(q) ||
          l.motivoDetalle.toLowerCase().includes(q) ||
          semStr.includes(q);
        if (!coincide) return false;
      }
      if (selPromLlamados.length > 0 && !selPromLlamados.includes(l.promocion)) {
        return false;
      }
      const semEtiqueta = l.semestre != null ? String(l.semestre) : '—';
      if (selSemLlamados.length > 0 && !selSemLlamados.includes(semEtiqueta)) {
        return false;
      }
      if (selTipoLlamados.length > 0 && !selTipoLlamados.includes(l.tipoEvento)) {
        return false;
      }
      const estEtiqueta = l.estado === 'VIGENTE' ? 'Vigente' : 'Anulado';
      if (
        selEstadoLlamados.length > 0 &&
        !selEstadoLlamados.includes(estEtiqueta)
      ) {
        return false;
      }
      return true;
    });

    return ordenarPorCriterios(
      filtrados,
      criteriosLlamados,
      (a, b, col, dir) => {
        switch (col) {
          case 'promocion':
            return compararTextoONulo(a.promocion, b.promocion, true, dir);
          case 'documento':
            return compararTextoONulo(a.documento, b.documento, true, dir);
          case 'becarioNombre':
            return compararTextoONulo(a.becarioNombre, b.becarioNombre, false, dir);
          case 'correo':
            return compararTextoONulo(a.correo, b.correo, false, dir);
          case 'semestre':
            return compararNumeroONulo(a.semestre, b.semestre, dir);
          case 'fechaIso':
            return compararTextoONulo(a.fechaIso, b.fechaIso, false, dir);
          case 'tipoEvento':
            return compararTextoONulo(a.tipoEvento, b.tipoEvento, false, dir);
          case 'motivo':
            return compararTextoONulo(a.motivo, b.motivo, false, dir);
          case 'estado':
            return compararTextoONulo(a.estado, b.estado, false, dir);
        }
      },
      (a, b) =>
        b.fechaIso.localeCompare(a.fechaIso) ||
        a.becarioNombre.localeCompare(b.becarioNombre, 'es'),
    );
  }, [
    llamadosBase,
    busquedaLlamados,
    selPromLlamados,
    selSemLlamados,
    selTipoLlamados,
    selEstadoLlamados,
    criteriosLlamados,
  ]);

  // --- Lógica tabla de ACTAS ---
  const actasBase = useMemo(
    () =>
      mostrarActasAnuladas
        ? actas
        : actas.filter((a) => a.estado !== 'ANULADA' && !a.revocada),
    [actas, mostrarActasAnuladas],
  );

  const opcionesAparActas = useMemo(
    () =>
      contarOpciones(
        actasBase.map((a) =>
          a.numeroAparicion != null ? String(a.numeroAparicion) : '—',
        ),
        true,
      ),
    [actasBase],
  );
  const opcionesPromActas = useMemo(
    () => contarOpciones(actasBase.map((a) => a.promocion), true),
    [actasBase],
  );
  const opcionesSemActas = useMemo(
    () =>
      contarOpciones(
        actasBase.map((a) => (a.semestre != null ? String(a.semestre) : '—')),
        true,
      ),
    [actasBase],
  );
  const opcionesEstadoActas = useMemo(
    () => contarOpciones(actasBase.map((a) => a.estadoEtiqueta)),
    [actasBase],
  );

  const chipsActas = useMemo(() => {
    const chips: { clave: string; texto: string; limpiar: () => void }[] = [];
    if (selAparActas.length > 0) {
      chips.push({
        clave: 'aparicion',
        texto: `N° Aparición: ${selAparActas.join(', ')}`,
        limpiar: () => setSelAparActas([]),
      });
    }
    if (selPromActas.length > 0) {
      chips.push({
        clave: 'promocion',
        texto: `Promoción: ${selPromActas.join(', ')}`,
        limpiar: () => setSelPromActas([]),
      });
    }
    if (selSemActas.length > 0) {
      chips.push({
        clave: 'semestre',
        texto: `Semestre: ${selSemActas.join(', ')}`,
        limpiar: () => setSelSemActas([]),
      });
    }
    if (selEstadoActas.length > 0) {
      chips.push({
        clave: 'estado',
        texto: `Estado: ${selEstadoActas.join(', ')}`,
        limpiar: () => setSelEstadoActas([]),
      });
    }
    return chips;
  }, [selAparActas, selPromActas, selSemActas, selEstadoActas]);

  const hayFiltrosActas =
    busquedaActas.trim() !== '' ||
    chipsActas.length > 0 ||
    criteriosActas.length > 0;

  function limpiarTodoActas() {
    setBusquedaActas('');
    setSelAparActas([]);
    setSelPromActas([]);
    setSelSemActas([]);
    setSelEstadoActas([]);
    setCriteriosActas([]);
  }

  const propsOrdenActa = (col: ColumnaActa) => {
    const estado = obtenerEstadoOrden(criteriosActas, col);
    return {
      ordenActivo: estado.dir,
      prioridadOrden: estado.prioridad,
      onOrdenar: (d: DireccionOrden) =>
        setCriteriosActas((prev) => actualizarOrdenMultiple(prev, col, d)),
      onQuitarOrden: () =>
        setCriteriosActas((prev) => quitarOrdenMultiple(prev, col)),
    };
  };

  const actasFiltradasYOrdenadas = useMemo(() => {
    const q = busquedaActas.trim().toLowerCase();
    const filtradas = actasBase.filter((a) => {
      if (q) {
        const aparStr = a.numeroAparicion != null ? String(a.numeroAparicion) : '';
        const semStr = a.semestre != null ? String(a.semestre) : '';
        const coincide =
          a.becarioNombre.toLowerCase().includes(q) ||
          a.documento.toLowerCase().includes(q) ||
          a.correo.toLowerCase().includes(q) ||
          a.promocion.toLowerCase().includes(q) ||
          a.fechaIso.toLowerCase().includes(q) ||
          a.estadoEtiqueta.toLowerCase().includes(q) ||
          (a.archivoNombre ?? '').toLowerCase().includes(q) ||
          aparStr.includes(q) ||
          semStr.includes(q);
        if (!coincide) return false;
      }
      const aparEtiqueta =
        a.numeroAparicion != null ? String(a.numeroAparicion) : '—';
      if (selAparActas.length > 0 && !selAparActas.includes(aparEtiqueta)) {
        return false;
      }
      if (selPromActas.length > 0 && !selPromActas.includes(a.promocion)) {
        return false;
      }
      const semEtiqueta = a.semestre != null ? String(a.semestre) : '—';
      if (selSemActas.length > 0 && !selSemActas.includes(semEtiqueta)) {
        return false;
      }
      if (
        selEstadoActas.length > 0 &&
        !selEstadoActas.includes(a.estadoEtiqueta)
      ) {
        return false;
      }
      return true;
    });

    return ordenarPorCriterios(
      filtradas,
      criteriosActas,
      (a, b, col, dir) => {
        switch (col) {
          case 'numeroAparicion':
            return compararNumeroONulo(a.numeroAparicion, b.numeroAparicion, dir);
          case 'promocion':
            return compararTextoONulo(a.promocion, b.promocion, true, dir);
          case 'documento':
            return compararTextoONulo(a.documento, b.documento, true, dir);
          case 'becarioNombre':
            return compararTextoONulo(a.becarioNombre, b.becarioNombre, false, dir);
          case 'correo':
            return compararTextoONulo(a.correo, b.correo, false, dir);
          case 'semestre':
            return compararNumeroONulo(a.semestre, b.semestre, dir);
          case 'fechaIso':
            return compararTextoONulo(a.fechaIso, b.fechaIso, false, dir);
          case 'estadoEtiqueta':
            return compararTextoONulo(
              a.estadoEtiqueta,
              b.estadoEtiqueta,
              false,
              dir,
            );
        }
      },
      (a, b) =>
        a.becarioNombre.localeCompare(b.becarioNombre, 'es') ||
        a.numeroCiclo - b.numeroCiclo,
    );
  }, [
    actasBase,
    busquedaActas,
    selAparActas,
    selPromActas,
    selSemActas,
    selEstadoActas,
    criteriosActas,
  ]);

  // --- Excusas ---
  const excusasFiltradas = useMemo(
    () =>
      ordenarExcusasPorEstado(
        excusas.filter(
          (e) => filtroExcusa.length === 0 || filtroExcusa.includes(e.estado),
        ),
        ordenExcusa,
      ),
    [excusas, filtroExcusa, ordenExcusa],
  );
  const opcionesEstadoExcusa = useMemo(
    () => contarOpciones(excusas.map((e) => e.estado)),
    [excusas],
  );

  // --- Modal de confirmación genérico ---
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
        router.refresh();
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

  // --- Modal Emitir / Editar acta PDF ---
  const actaEnEdicion = useMemo(
    () => actas.find((a) => a.id === actaModalId) ?? null,
    [actas, actaModalId],
  );

  const llamadosDisponiblesActa = useMemo(() => {
    if (!actaEnEdicion) return [];
    return llamados.filter(
      (l) =>
        l.becarioId === actaEnEdicion.becarioId &&
        l.estado === 'VIGENTE' &&
        (l.actaActivaId === null || l.actaActivaId === actaEnEdicion.id),
    );
  }, [actaEnEdicion, llamados]);

  function abrirModalEmision(acta: ActaAdminFila) {
    setActaModalId(acta.id);
    setLlamadosSel(acta.llamadosVinculadosIds.slice(0, 3));
    setFechaGeneracion(acta.fechaGeneracionIso ?? hoyBogotaYmd());
    setVisibleAlEmitir(false);
    setArchivoPdf(null);
    setErrorEmision(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  }

  function manejarSeleccionArchivo(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    setErrorEmision(null);
    if (!file) {
      setArchivoPdf(null);
      return;
    }
    if (file.type !== 'application/pdf') {
      setArchivoPdf(null);
      e.target.value = '';
      setErrorEmision('Solo se permiten archivos en formato PDF.');
      return;
    }
    if (file.size > MAX_BYTES_PDF_CLIENTE) {
      setArchivoPdf(null);
      e.target.value = '';
      setErrorEmision(
        'El archivo PDF supera el límite máximo de 3 MB. Comprímelo antes de subirlo.',
      );
      return;
    }
    setArchivoPdf(file);
  }

  function enviarEmisionActa(e: React.FormEvent) {
    e.preventDefault();
    if (!actaEnEdicion) return;
    if (llamadosSel.length !== 3) {
      setErrorEmision('Selecciona exactamente 3 llamados vigentes libres.');
      return;
    }
    if (!archivoPdf && !actaEnEdicion.tienePdf) {
      setErrorEmision('Debes adjuntar el archivo PDF del acta (máx. 3 MB).');
      return;
    }
    if (archivoPdf && archivoPdf.size > MAX_BYTES_PDF_CLIENTE) {
      setErrorEmision('El archivo PDF supera el límite máximo de 3 MB.');
      return;
    }

    const fd = new FormData();
    fd.set('actaId', actaEnEdicion.id);
    fd.set('fechaGeneracion', fechaGeneracion);
    fd.set('visibleBecario', visibleAlEmitir ? 'true' : 'false');
    for (const id of llamadosSel) {
      fd.append('llamadoIds', id);
    }
    if (archivoPdf) {
      fd.set('archivo', archivoPdf);
    }

    setErrorEmision(null);
    setAviso(null);
    iniciarTransicion(async () => {
      try {
        const res = await emitirActaCompromiso(fd);
        if (!res.ok) {
          setErrorEmision(res.mensaje);
          return;
        }
        setAviso({ ok: true, mensaje: res.mensaje });
        setActaModalId(null);
        router.refresh();
      } catch (err) {
        console.error('[disciplina] Error inesperado al emitir acta:', err);
        setErrorEmision(
          'No se pudo guardar la emisión del acta. Intenta nuevamente o revisa los logs del servidor.',
        );
      }
    });
  }

  function alternarVisibilidad(acta: ActaAdminFila) {
    setAviso(null);
    iniciarTransicion(async () => {
      try {
        const res = await cambiarVisibilidadActa(acta.id, !acta.visibleBecario);
        setAviso({ ok: res.ok, mensaje: res.mensaje });
        if (res.ok) router.refresh();
      } catch {
        setAviso({
          ok: false,
          mensaje: 'No se pudo actualizar la visibilidad del acta.',
        });
      }
    });
  }

  const urlExcelActas = `/api/disciplina/exportar?tipo=actas&periodo=${encodeURIComponent(periodoCodigo)}${mostrarActasAnuladas ? '&incluirAnulados=true' : ''}`;
  const urlExcelLlamados = `/api/disciplina/exportar?tipo=llamados&periodo=${encodeURIComponent(periodoCodigo)}${mostrarLlamadosAnulados ? '&incluirAnulados=true' : ''}`;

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
      {/* Diálogo genérico de confirmación */}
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
              <h3
                id="disciplina-dialog-titulo"
                className="text-base font-bold text-[#262626]"
              >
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
                maxLength={1000}
                value={textoDialogo}
                onChange={(e) => {
                  setTextoDialogo(e.target.value);
                  setErrorDialogo(null);
                }}
                required={
                  accionDialogo.tipo === 'LEVANTAR' ||
                  accionDialogo.tipo === 'REVOCAR'
                }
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
            <h3
              id="emitir-dialog-titulo"
              className="text-base font-bold text-[#262626] flex items-center gap-2"
            >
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

      {/* Diálogo Emitir / Actualizar acta con PDF en R2 */}
      <dialog
        ref={actaDialogRef}
        onCancel={(e) => {
          e.preventDefault();
          setActaModalId(null);
        }}
        onClick={(e) => {
          if (e.target === actaDialogRef.current) setActaModalId(null);
        }}
        aria-labelledby="emision-acta-titulo"
        className="m-auto w-[min(94vw,42rem)] rounded-2xl border border-[#CCCCCC] bg-white p-0 text-left shadow-2xl"
      >
        {actaEnEdicion && (
          <form onSubmit={enviarEmisionActa} className="p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-neutral-200 pb-3">
              <div>
                <h3
                  id="emision-acta-titulo"
                  className="text-base font-bold text-[#262626] flex items-center gap-2"
                >
                  <FileUp className="h-4 w-4 text-[#A3161A]" />
                  {actaEnEdicion.tienePdf
                    ? 'Actualizar acta PDF'
                    : 'Emitir acta de compromiso'}
                </h3>
                <p className="mt-0.5 text-xs text-[#595959]">
                  {actaEnEdicion.becarioNombre} ({actaEnEdicion.documento}) ·{' '}
                  {actaEnEdicion.numeroAparicion
                    ? `Aparición #${actaEnEdicion.numeroAparicion}`
                    : `Ciclo #${actaEnEdicion.numeroCiclo}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActaModalId(null)}
                aria-label="Cerrar ventana"
                className="rounded-lg p-1 text-[#595959] hover:bg-neutral-100 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {!r2Listo && (
              <EstadoMensaje
                mensaje="Cloudflare R2 no está configurado en el servidor. No se podrán subir PDFs."
                ok={false}
              />
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1 text-xs font-bold text-[#595959]">
                <span>
                  Archivo PDF del acta{' '}
                  {actaEnEdicion.tienePdf
                    ? '(opcional para reemplazar, máx. 3 MB)'
                    : '(obligatorio, máx. 3 MB)'}
                </span>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  required={!actaEnEdicion.tienePdf}
                  disabled={!r2Listo}
                  onChange={manejarSeleccionArchivo}
                  className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2 text-xs text-[#262626] file:mr-2 file:rounded-md file:border-0 file:bg-[#A3161A] file:px-2.5 py-1.5 file:text-xs file:font-bold file:text-white hover:file:bg-[#7A1013]"
                />
                {actaEnEdicion.archivoNombre && (
                  <span className="block text-[11px] font-normal text-[#595959]">
                    Actual: <strong>{actaEnEdicion.archivoNombre}</strong>
                  </span>
                )}
              </label>

              <label className="block space-y-1 text-xs font-bold text-[#595959]">
                <span>Fecha del acta</span>
                <input
                  type="date"
                  required
                  value={fechaGeneracion}
                  onChange={(e) => setFechaGeneracion(e.target.value)}
                  className="w-full rounded-lg border border-[#CCCCCC] bg-white p-2.5 text-sm font-normal text-[#262626] focus:border-[#A3161A] focus:outline-none"
                />
              </label>
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-bold text-[#595959]">
                Llamados vinculados (selecciona exactamente 3) ·{' '}
                <strong
                  className={
                    llamadosSel.length === 3
                      ? 'text-[#078930]'
                      : 'text-[#A3161A]'
                  }
                >
                  {llamadosSel.length}/3
                </strong>
              </span>
              {llamadosDisponiblesActa.length === 0 ? (
                <p className="text-xs text-[#595959]">
                  No hay llamados vigentes libres para este becario en el periodo.
                </p>
              ) : (
                <div className="max-h-48 space-y-1.5 overflow-y-auto pr-1">
                  {llamadosDisponiblesActa.map((l) => {
                    const marcado = llamadosSel.includes(l.id);
                    return (
                      <label
                        key={l.id}
                        className={`flex items-start gap-2 rounded-lg border p-2.5 text-xs cursor-pointer transition-colors ${
                          marcado
                            ? 'border-[#A3161A] bg-[#A3161A]/5'
                            : 'border-[#CCCCCC]/60 bg-white hover:bg-[#F7F7F7]'
                        }`}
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
                            setErrorEmision(null);
                          }}
                          className="mt-0.5 h-3.5 w-3.5 accent-[#A3161A] cursor-pointer"
                        />
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5 font-bold text-[#262626]">
                            <span>{l.fechaIso}</span>
                            <span className="rounded bg-[#F0F0F0] px-1.5 py-0.5 text-[10px] font-semibold text-[#595959]">
                              {l.tipoEvento}
                            </span>
                          </span>
                          <span className="block text-[#595959]">{l.motivo}</span>
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <label className="flex items-center gap-2 rounded-lg border border-[#CCCCCC]/70 bg-[#F7F7F7] px-3 py-2 text-xs font-semibold text-[#262626] cursor-pointer">
              <input
                type="checkbox"
                checked={visibleAlEmitir}
                onChange={(e) => setVisibleAlEmitir(e.target.checked)}
                className="h-3.5 w-3.5 accent-[#A3161A] cursor-pointer"
              />
              <span>
                Hacer visible al becario inmediatamente (habilita visualización y firma digital)
              </span>
            </label>

            {errorEmision && <EstadoMensaje mensaje={errorEmision} ok={false} />}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setActaModalId(null)}
                className="rounded-lg border border-[#CCCCCC] bg-white px-3.5 py-2 text-xs font-semibold text-[#595959] hover:text-[#262626] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={
                  pendiente ||
                  llamadosSel.length !== 3 ||
                  (!archivoPdf && !actaEnEdicion.tienePdf) ||
                  (!r2Listo && Boolean(archivoPdf))
                }
                className="rounded-lg bg-[#A3161A] px-4 py-2 text-xs font-bold text-white hover:bg-[#7A1013] disabled:opacity-50 cursor-pointer"
              >
                {pendiente
                  ? 'Guardando...'
                  : actaEnEdicion.tienePdf
                    ? 'Guardar cambios'
                    : 'Emitir acta'}
              </button>
            </div>
          </form>
        )}
      </dialog>

      <EstadoMensaje mensaje={aviso} variante="banner" />

      {/* Tarjetas resumen como pestañas */}
      <div className="grid gap-3 sm:grid-cols-3">
        {tarjeta(
          'llamados',
          'Llamados vigentes',
          vigentes,
          `${llamados.length} registros en el periodo`,
        )}
        {tarjeta(
          'excusas',
          'Excusas radicadas',
          excusasPendientes,
          `${excusas.length} registros · pendientes destacadas`,
        )}
        {tarjeta(
          'actas',
          'Actas de compromiso',
          actasActivas,
          `${actas.length} registros · activas destacadas`,
        )}
      </div>

      {/* PESTAÑA LLAMADOS (vista estilo Excel con paridad CRM) */}
      {seccion === 'llamados' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-white p-3.5 shadow-sm border border-[#CCCCCC]/70 space-y-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="h-4 w-4 text-[#595959] absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={busquedaLlamados}
                  onChange={(e) => setBusquedaLlamados(e.target.value)}
                  placeholder="Buscar llamado por becario, documento, correo, promoción, tipo o motivo..."
                  className="w-full rounded-lg border border-[#CCCCCC] pl-10 pr-4 py-2 text-sm focus:border-[#A3161A] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-[#595959]">
                <Filter className="h-3.5 w-3.5 text-[#A3161A]" />
                <span>
                  Mostrando{' '}
                  <strong className="text-[#262626]">
                    {llamadosFiltradosYOrdenados.length}
                  </strong>{' '}
                  de{' '}
                  <strong className="text-[#262626]">
                    {llamadosBase.length}
                  </strong>{' '}
                  llamados
                </span>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#595959] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={mostrarLlamadosAnulados}
                  onChange={(e) => setMostrarLlamadosAnulados(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#A3161A] cursor-pointer"
                />
                <span>Mostrar anulados</span>
              </label>

              {hayFiltrosLlamados && (
                <button
                  type="button"
                  onClick={limpiarTodoLlamados}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Limpiar todo</span>
                </button>
              )}

              <a
                href={urlExcelLlamados}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 py-1.5 text-xs font-bold text-[#262626] hover:border-[#078930] hover:text-[#078930]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Descargar Excel</span>
              </a>

              <button
                type="button"
                onClick={() => {
                  setEmitirAbierto(true);
                  setBecarioSel('');
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#A3161A] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#7A1013] cursor-pointer"
              >
                <ShieldAlert className="h-3.5 w-3.5" />
                <span>Emitir llamado</span>
              </button>
            </div>

            {(chipsLlamados.length > 0 || criteriosLlamados.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#CCCCCC]/50">
                {criteriosLlamados.length > 0 && (
                  <>
                    <span className="text-[11px] font-bold text-[#595959] mr-1">
                      Orden activo:
                    </span>
                    {criteriosLlamados.map((c, idx) => (
                      <span
                        key={`orden-llamado-${c.col}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#A3161A]/30 bg-white px-2.5 py-0.5 text-xs font-bold text-[#A3161A]"
                      >
                        <span>
                          {idx + 1}. {ETIQUETA_COL_LLAMADO[c.col]}{' '}
                          {c.dir === 'asc' ? '↑' : '↓'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCriteriosLlamados((prev) =>
                              quitarOrdenMultiple(prev, c.col),
                            )
                          }
                          aria-label={`Quitar orden ${ETIQUETA_COL_LLAMADO[c.col]}`}
                          className="rounded-full p-0.5 hover:bg-[#A3161A] hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </>
                )}
                {chipsLlamados.length > 0 && (
                  <>
                    <span className="text-[11px] font-bold text-[#595959] mr-1 ml-1">
                      Filtros activos:
                    </span>
                    {chipsLlamados.map((c) => (
                      <span
                        key={c.clave}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-bold text-[#A3161A]"
                      >
                        <span>{c.texto}</span>
                        <button
                          type="button"
                          onClick={c.limpiar}
                          aria-label={`Quitar filtro ${c.clave}`}
                          className="rounded-full p-0.5 hover:bg-[#A3161A] hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70">
                <tr>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Promoción"
                      numerico
                      {...propsOrdenLlamado('promocion')}
                      opciones={opcionesPromLlamados}
                      seleccionados={selPromLlamados}
                      onAplicarFiltro={setSelPromLlamados}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Documento"
                      numerico
                      {...propsOrdenLlamado('documento')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Becario"
                      {...propsOrdenLlamado('becarioNombre')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Correo"
                      {...propsOrdenLlamado('correo')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Semestre"
                      numerico
                      {...propsOrdenLlamado('semestre')}
                      opciones={opcionesSemLlamados}
                      seleccionados={selSemLlamados}
                      onAplicarFiltro={setSelSemLlamados}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Fecha"
                      {...propsOrdenLlamado('fechaIso')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Tipo de evento"
                      {...propsOrdenLlamado('tipoEvento')}
                      opciones={opcionesTipoLlamados}
                      seleccionados={selTipoLlamados}
                      onAplicarFiltro={setSelTipoLlamados}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Motivo"
                      {...propsOrdenLlamado('motivo')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Estado"
                      {...propsOrdenLlamado('estado')}
                      opciones={opcionesEstadoLlamados}
                      seleccionados={selEstadoLlamados}
                      onAplicarFiltro={setSelEstadoLlamados}
                      alinearDerecha
                    />
                  </th>
                  <th className="p-2.5 text-right text-xs font-bold uppercase text-[#595959]">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {llamadosFiltradosYOrdenados.map((l) => (
                  <tr
                    key={l.id}
                    className={`border-t border-[#CCCCCC]/50 transition-colors ${
                      l.estado === 'ANULADO'
                        ? 'bg-neutral-50 text-[#595959]'
                        : 'hover:bg-[#F7F7F7]/50'
                    }`}
                  >
                    <td className="p-3 font-semibold text-[#595959] whitespace-nowrap">
                      {l.promocion}
                    </td>
                    <td className="p-3 font-mono font-bold text-xs whitespace-nowrap">
                      {l.documento}
                    </td>
                    <td className="p-3 font-bold text-[#262626] whitespace-nowrap">
                      {l.becarioNombre}
                    </td>
                    <td className="p-3 text-xs text-[#595959] whitespace-nowrap">
                      {l.correo}
                    </td>
                    <td className="p-3 text-xs font-semibold tabular-nums text-[#595959] whitespace-nowrap">
                      {l.semestre ?? '—'}
                    </td>
                    <td className="p-3 font-mono text-xs text-[#595959] whitespace-nowrap">
                      {l.fechaIso}
                    </td>
                    <td className="p-3 text-xs whitespace-nowrap">
                      <span className="inline-flex rounded-md bg-[#F0F0F0] px-2 py-0.5 font-semibold text-[#262626]">
                        {l.tipoEvento}
                      </span>
                    </td>
                    <td className="p-3 text-xs text-[#262626] max-w-xs">
                      <p className="font-medium">{l.motivo}</p>
                      {l.motivoAnulacion && (
                        <p className="mt-0.5 text-[11px] italic text-[#078930]">
                          Levantado: {l.motivoAnulacion}
                        </p>
                      )}
                    </td>
                    <td className="p-3 whitespace-nowrap">
                      <div className="flex flex-col items-start gap-1">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                            l.estado === 'VIGENTE'
                              ? 'bg-[#A3161A]/15 text-[#A3161A]'
                              : 'bg-neutral-200 text-[#595959]'
                          }`}
                        >
                          {l.estado === 'VIGENTE' ? 'Vigente' : 'Anulado'}
                        </span>
                        {l.vinculadoActaActiva && (
                          <span className="rounded bg-amber-50 border border-amber-200 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                            En acta activa
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="p-3 text-right whitespace-nowrap">
                      {l.estado === 'VIGENTE' && (
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() =>
                            abrirDialogo({ tipo: 'LEVANTAR', id: l.id })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1 text-xs font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                        >
                          <Undo2 className="h-3.5 w-3.5" />
                          <span>Levantar</span>
                        </button>
                      )}
                    </td>
                  </tr>
                ))}

                {llamadosFiltradosYOrdenados.length === 0 && (
                  <tr>
                    <td
                      colSpan={10}
                      className="p-8 text-center text-sm text-[#595959]"
                    >
                      No hay llamados que coincidan con los filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* PESTAÑA EXCUSAS */}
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
            <p className="text-xs text-[#595959]">
              No hay excusas en este periodo.
            </p>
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
                      <span className="text-xs text-[#595959]">
                        ({ex.becarioDocumento})
                      </span>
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
                      {ex.observacionAdmin
                        ? ` · Obs OP-A: ${ex.observacionAdmin}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-bold">
                    <a
                      href={`/api/excusas/${ex.id}/soporte`}
                      target="_blank"
                      rel="noopener noreferrer"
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
                          onClick={() =>
                            abrirDialogo({
                              tipo: 'REVISAR',
                              id: ex.id,
                              decision: 'APROBADA',
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg bg-[#078930] px-3 py-1.5 text-white hover:opacity-90 cursor-pointer"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Aprobar</span>
                        </button>
                        <button
                          type="button"
                          disabled={pendiente}
                          onClick={() =>
                            abrirDialogo({
                              tipo: 'REVISAR',
                              id: ex.id,
                              decision: 'RECHAZADA',
                            })
                          }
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

      {/* PESTAÑA ACTAS (vista estilo Excel con paridad CRM + PDF R2 + visibilidad) */}
      {seccion === 'actas' && (
        <div className="space-y-3">
          <div className="rounded-xl bg-white p-3.5 shadow-sm border border-[#CCCCCC]/70 space-y-2.5">
            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 min-w-[240px]">
                <Search className="h-4 w-4 text-[#595959] absolute left-3.5 top-2.5" />
                <input
                  type="text"
                  value={busquedaActas}
                  onChange={(e) => setBusquedaActas(e.target.value)}
                  placeholder="Buscar acta por becario, documento, correo, promoción, fecha o estado..."
                  className="w-full rounded-lg border border-[#CCCCCC] pl-10 pr-4 py-2 text-sm focus:border-[#A3161A] focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-2 text-xs font-bold text-[#595959]">
                <Filter className="h-3.5 w-3.5 text-[#A3161A]" />
                <span>
                  Mostrando{' '}
                  <strong className="text-[#262626]">
                    {actasFiltradasYOrdenadas.length}
                  </strong>{' '}
                  de{' '}
                  <strong className="text-[#262626]">{actasBase.length}</strong>{' '}
                  actas
                </span>
              </div>

              <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#595959] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={mostrarActasAnuladas}
                  onChange={(e) => setMostrarActasAnuladas(e.target.checked)}
                  className="h-3.5 w-3.5 accent-[#A3161A] cursor-pointer"
                />
                <span>Mostrar anuladas/revocadas</span>
              </label>

              {hayFiltrosActas && (
                <button
                  type="button"
                  onClick={limpiarTodoActas}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#A3161A] px-3 py-1.5 text-xs font-bold text-[#A3161A] hover:bg-[#A3161A] hover:text-white cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Limpiar todo</span>
                </button>
              )}

              <a
                href={urlExcelActas}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCCCCC] bg-white px-3 py-1.5 text-xs font-bold text-[#262626] hover:border-[#078930] hover:text-[#078930]"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Descargar Excel</span>
              </a>
            </div>

            {(chipsActas.length > 0 || criteriosActas.length > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#CCCCCC]/50">
                {criteriosActas.length > 0 && (
                  <>
                    <span className="text-[11px] font-bold text-[#595959] mr-1">
                      Orden activo:
                    </span>
                    {criteriosActas.map((c, idx) => (
                      <span
                        key={`orden-acta-${c.col}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-[#A3161A]/30 bg-white px-2.5 py-0.5 text-xs font-bold text-[#A3161A]"
                      >
                        <span>
                          {idx + 1}. {ETIQUETA_COL_ACTA[c.col]}{' '}
                          {c.dir === 'asc' ? '↑' : '↓'}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setCriteriosActas((prev) =>
                              quitarOrdenMultiple(prev, c.col),
                            )
                          }
                          aria-label={`Quitar orden ${ETIQUETA_COL_ACTA[c.col]}`}
                          className="rounded-full p-0.5 hover:bg-[#A3161A] hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </>
                )}
                {chipsActas.length > 0 && (
                  <>
                    <span className="text-[11px] font-bold text-[#595959] mr-1 ml-1">
                      Filtros activos:
                    </span>
                    {chipsActas.map((c) => (
                      <span
                        key={c.clave}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#A3161A]/10 px-2.5 py-0.5 text-xs font-bold text-[#A3161A]"
                      >
                        <span>{c.texto}</span>
                        <button
                          type="button"
                          onClick={c.limpiar}
                          aria-label={`Quitar filtro ${c.clave}`}
                          className="rounded-full p-0.5 hover:bg-[#A3161A] hover:text-white cursor-pointer"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </>
                )}
              </div>
            )}
          </div>

          <div className="rounded-xl bg-white shadow-sm border border-[#CCCCCC]/70 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-[#F7F7F7] border-b border-[#CCCCCC]/70">
                <tr>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="N° Aparición"
                      numerico
                      {...propsOrdenActa('numeroAparicion')}
                      opciones={opcionesAparActas}
                      seleccionados={selAparActas}
                      onAplicarFiltro={setSelAparActas}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Promoción"
                      numerico
                      {...propsOrdenActa('promocion')}
                      opciones={opcionesPromActas}
                      seleccionados={selPromActas}
                      onAplicarFiltro={setSelPromActas}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Documento"
                      numerico
                      {...propsOrdenActa('documento')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Becario"
                      {...propsOrdenActa('becarioNombre')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Correo"
                      {...propsOrdenActa('correo')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Semestre"
                      numerico
                      {...propsOrdenActa('semestre')}
                      opciones={opcionesSemActas}
                      seleccionados={selSemActas}
                      onAplicarFiltro={setSelSemActas}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Fecha"
                      {...propsOrdenActa('fechaIso')}
                    />
                  </th>
                  <th className="p-2.5">
                    <FiltroColumnaExcel
                      titulo="Estado"
                      {...propsOrdenActa('estadoEtiqueta')}
                      opciones={opcionesEstadoActas}
                      seleccionados={selEstadoActas}
                      onAplicarFiltro={setSelEstadoActas}
                      alinearDerecha
                    />
                  </th>
                  <th className="p-2.5 text-right text-xs font-bold uppercase text-[#595959]">
                    Acciones
                  </th>
                </tr>
              </thead>
              <tbody>
                {actasFiltradasYOrdenadas.map((a) => {
                  const esActiva = a.estado !== 'ANULADA' && !a.revocada;
                  const puedeEditar =
                    a.estado === 'PENDIENTE' &&
                    !a.revocada &&
                    !a.visibleBecario;
                  const puedeAlternarVisibilidad =
                    esActiva && (a.tienePdf || a.estado === 'FIRMADA');
                  const puedeFirmar =
                    a.estado === 'PENDIENTE' && a.emitida && !a.revocada;
                  const puedeRevocar =
                    !a.revocada &&
                    (a.estado === 'FIRMADA' ||
                      (a.estado === 'PENDIENTE' && a.emitida));

                  return (
                    <tr
                      key={a.id}
                      className={`border-t border-[#CCCCCC]/50 transition-colors ${
                        !esActiva
                          ? 'bg-neutral-50 text-[#595959]'
                          : 'hover:bg-[#F7F7F7]/50'
                      }`}
                    >
                      <td className="p-3 font-extrabold tabular-nums text-[#A3161A] whitespace-nowrap">
                        {a.numeroAparicion ?? '—'}
                      </td>
                      <td className="p-3 font-semibold text-[#595959] whitespace-nowrap">
                        {a.promocion}
                      </td>
                      <td className="p-3 font-mono font-bold text-xs whitespace-nowrap">
                        {a.documento}
                      </td>
                      <td className="p-3">
                        <p className="font-bold text-[#262626] whitespace-nowrap">
                          {a.becarioNombre}
                        </p>
                        {a.motivoRevocacion && (
                          <p className="text-[11px] italic text-[#A3161A]">
                            Revocada: {a.motivoRevocacion}
                          </p>
                        )}
                        {!a.motivoRevocacion && a.motivoAnulacion && (
                          <p className="text-[11px] italic text-[#595959]">
                            {a.motivoAnulacion}
                          </p>
                        )}
                        {a.observaciones && (
                          <p className="text-[11px] text-[#595959]">
                            Obs: {a.observaciones}
                          </p>
                        )}
                      </td>
                      <td className="p-3 text-xs text-[#595959] whitespace-nowrap">
                        {a.correo}
                      </td>
                      <td className="p-3 text-xs font-semibold tabular-nums text-[#595959] whitespace-nowrap">
                        {a.semestre ?? '—'}
                      </td>
                      <td className="p-3 font-mono text-xs text-[#595959] whitespace-nowrap">
                        {a.fechaIso}
                      </td>
                      <td className="p-3 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              a.estadoEtiqueta === 'Firmada'
                                ? 'bg-[#078930]/15 text-[#078930]'
                                : a.estadoEtiqueta === 'No firmada'
                                  ? 'bg-amber-100 text-amber-800'
                                  : a.estadoEtiqueta === 'Revocada'
                                    ? 'bg-[#A3161A]/15 text-[#A3161A]'
                                    : 'bg-neutral-200 text-[#595959]'
                            }`}
                          >
                            {a.estadoEtiqueta}
                          </span>
                          {esActiva && (
                            <span className="text-[10px] font-semibold text-[#595959]">
                              {!a.tienePdf && a.estado === 'PENDIENTE'
                                ? 'Borrador sin PDF'
                                : a.visibleBecario
                                  ? 'Visible al becario'
                                  : 'Oculta al becario'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <div className="flex flex-wrap items-center justify-end gap-1.5 text-xs">
                          {puedeEditar && (
                            <button
                              type="button"
                              disabled={pendiente}
                              onClick={() => abrirModalEmision(a)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#A3161A] px-2.5 py-1 font-bold text-white hover:bg-[#7A1013] cursor-pointer"
                            >
                              <FileUp className="h-3.5 w-3.5" />
                              <span>
                                {a.tienePdf ? 'Editar PDF' : 'Emitir acta'}
                              </span>
                            </button>
                          )}
                          {puedeAlternarVisibilidad && (
                            <button
                              type="button"
                              disabled={pendiente}
                              onClick={() => alternarVisibilidad(a)}
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                            >
                              {a.visibleBecario ? (
                                <>
                                  <EyeOff className="h-3.5 w-3.5" />
                                  <span>Ocultar</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3.5 w-3.5" />
                                  <span>Hacer visible</span>
                                </>
                              )}
                            </button>
                          )}
                          {a.tienePdf && (
                            <>
                              <a
                                href={`/api/disciplina/actas/${a.id}/pdf?modo=ver`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1 font-bold text-[#262626] hover:border-[#A3161A] hover:text-[#A3161A]"
                              >
                                <ExternalLink className="h-3.5 w-3.5" />
                                <span>Ver PDF</span>
                              </a>
                              <a
                                href={`/api/disciplina/actas/${a.id}/pdf`}
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2 py-1 font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A]"
                                title="Descargar PDF"
                                aria-label={`Descargar PDF del acta de ${a.becarioNombre}`}
                              >
                                <Download className="h-3.5 w-3.5" />
                              </a>
                            </>
                          )}
                          {puedeFirmar && (
                            <button
                              type="button"
                              disabled={pendiente}
                              onClick={() =>
                                abrirDialogo({ tipo: 'FIRMAR', id: a.id })
                              }
                              className="rounded-lg bg-[#078930] px-2.5 py-1 font-bold text-white hover:opacity-90 cursor-pointer"
                            >
                              Marcar firmada
                            </button>
                          )}
                          {puedeRevocar && (
                            <button
                              type="button"
                              disabled={pendiente}
                              onClick={() =>
                                abrirDialogo({ tipo: 'REVOCAR', id: a.id })
                              }
                              className="inline-flex items-center gap-1 rounded-lg border border-[#CCCCCC] bg-white px-2.5 py-1 font-bold text-[#595959] hover:border-[#A3161A] hover:text-[#A3161A] cursor-pointer"
                            >
                              <Undo2 className="h-3.5 w-3.5" />
                              <span>Revocar</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {actasFiltradasYOrdenadas.length === 0 && (
                  <tr>
                    <td
                      colSpan={9}
                      className="p-8 text-center text-sm text-[#595959]"
                    >
                      No hay actas que coincidan con los filtros seleccionados.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

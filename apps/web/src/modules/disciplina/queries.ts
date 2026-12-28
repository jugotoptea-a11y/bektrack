import { db } from '@/lib/db';
import { fechaYmdBogota } from '@/lib/fechas';
import { calcularVersionActa, WHERE_ACTA_EMITIDA_ACTIVA } from './reglas';

export type TipoEventoLlamado =
  | 'Reunión'
  | 'Apoyo Staff'
  | 'Institucional / Manual';

export type EstadoEtiquetaActa =
  | 'Firmada'
  | 'No firmada'
  | 'Revocada'
  | 'Anulada';

export type ActaAdminFila = {
  id: string;
  becarioId: string;
  numeroAparicion: number | null;
  numeroCiclo: number;
  promocion: string;
  documento: string;
  becarioNombre: string;
  correo: string;
  semestre: number | null;
  fechaIso: string;
  fechaGeneracionIso: string | null;
  estado: 'PENDIENTE' | 'FIRMADA' | 'ANULADA';
  estadoEtiqueta: EstadoEtiquetaActa;
  emitida: boolean;
  tienePdf: boolean;
  archivoNombre: string | null;
  visibleBecario: boolean;
  revocada: boolean;
  firmadaEnIso: string | null;
  observaciones: string | null;
  motivoAnulacion: string | null;
  motivoRevocacion: string | null;
  llamadosVinculadosIds: string[];
  creadoEnTexto: string;
};

export type LlamadoAdminFila = {
  id: string;
  becarioId: string;
  promocion: string;
  documento: string;
  becarioNombre: string;
  correo: string;
  semestre: number | null;
  fechaIso: string;
  tipoEvento: TipoEventoLlamado;
  motivo: string;
  motivoDetalle: string;
  estado: 'VIGENTE' | 'ANULADO';
  motivoAnulacion: string | null;
  actaActivaId: string | null;
  vinculadoActaActiva: boolean;
};

export type LlamadoActaBecarioItem = {
  id: string;
  fechaIso: string;
  tipoEvento: TipoEventoLlamado;
  motivo: string;
};

export type ActaBecarioItem = {
  id: string;
  numeroCiclo: number;
  numeroAparicion: number | null;
  estado: 'PENDIENTE' | 'FIRMADA';
  fechaIso: string;
  tienePdf: boolean;
  archivoNombre: string | null;
  puedeFirmar: boolean;
  versionDocumento: string;
  firmadaEnIso: string | null;
  observaciones: string | null;
  llamados: LlamadoActaBecarioItem[];
};

function resolverTipoYMotivoLlamado(l: {
  motivo: string;
  evento?: { nombre: string } | null;
  jornadaStaff?: { orden: number; solicitud: { nombreEvento: string } } | null;
}): { tipoEvento: TipoEventoLlamado; motivo: string } {
  if (l.evento) {
    return { tipoEvento: 'Reunión', motivo: l.evento.nombre };
  }
  if (l.jornadaStaff) {
    return {
      tipoEvento: 'Apoyo Staff',
      motivo: `${l.jornadaStaff.solicitud.nombreEvento} (J${l.jornadaStaff.orden})`,
    };
  }
  return { tipoEvento: 'Institucional / Manual', motivo: l.motivo };
}

async function mapaEstudiantesPorDocumento(
  documentos: string[],
): Promise<Map<string, { promo: string | null; correo: string | null }>> {
  const unicos = [...new Set(documentos.filter(Boolean))];
  if (unicos.length === 0) return new Map();
  const estudiantes = await db.student.findMany({
    where: { id: { in: unicos } },
    select: { id: true, promo: true, correo: true },
  });
  return new Map(
    estudiantes.map((e) => [e.id, { promo: e.promo, correo: e.correo }]),
  );
}

/**
 * Calcula el `N° Aparición` acumulado histórico por becario sobre actas no anuladas
 * ni revocadas (1.ª, 2.ª, 3.ª...), ordenado inmutablemente por `creadoEn ASC, numeroCiclo ASC, id ASC`.
 */
export async function calcularNumerosAparicion(
  becarioIds: string[],
): Promise<Map<string, number>> {
  const unicos = [...new Set(becarioIds.filter(Boolean))];
  if (unicos.length === 0) return new Map();

  const historicas = await db.actaCompromiso.findMany({
    where: {
      becarioId: { in: unicos },
      estado: { not: 'ANULADA' },
      revocadaEn: null,
    },
    select: { id: true, becarioId: true, numeroCiclo: true, creadoEn: true },
    orderBy: [{ creadoEn: 'asc' }, { numeroCiclo: 'asc' }, { id: 'asc' }],
  });

  const ordenadas = [...historicas].sort(
    (a, b) =>
      a.creadoEn.getTime() - b.creadoEn.getTime() ||
      a.numeroCiclo - b.numeroCiclo ||
      a.id.localeCompare(b.id),
  );

  const conteoPorBecario = new Map<string, number>();
  const resultado = new Map<string, number>();
  for (const acta of ordenadas) {
    const siguiente = (conteoPorBecario.get(acta.becarioId) ?? 0) + 1;
    conteoPorBecario.set(acta.becarioId, siguiente);
    resultado.set(acta.id, siguiente);
  }
  return resultado;
}

export async function obtenerActasAdmin(
  periodoId: string,
  { incluirAnuladas = false }: { incluirAnuladas?: boolean } = {},
): Promise<ActaAdminFila[]> {
  const actas = await db.actaCompromiso.findMany({
    where: {
      periodoId,
      ...(incluirAnuladas
        ? {}
        : { estado: { not: 'ANULADA' }, revocadaEn: null }),
    },
    orderBy: { creadoEn: 'desc' },
    include: {
      becario: {
        select: {
          id: true,
          documento: true,
          promocion: true,
          semestre: true,
          usuario: { select: { nombre: true, email: true } },
        },
      },
      llamadosVinculados: { select: { llamadoId: true } },
    },
  });

  if (actas.length === 0) return [];

  const [apariciones, estudiantes] = await Promise.all([
    calcularNumerosAparicion(actas.map((a) => a.becarioId)),
    mapaEstudiantesPorDocumento(actas.map((a) => a.becario.documento)),
  ]);

  return actas.map((a) => {
    const est = estudiantes.get(a.becario.documento);
    const promocion = a.becario.promocion?.trim() || est?.promo?.trim() || '—';
    const correo = a.becario.usuario.email?.trim() || est?.correo?.trim() || '—';
    const revocada = Boolean(a.revocadaEn);
    const estadoEtiqueta: EstadoEtiquetaActa = revocada
      ? 'Revocada'
      : a.estado === 'ANULADA'
        ? 'Anulada'
        : a.estado === 'FIRMADA'
          ? 'Firmada'
          : 'No firmada';

    return {
      id: a.id,
      becarioId: a.becarioId,
      numeroAparicion: apariciones.get(a.id) ?? null,
      numeroCiclo: a.numeroCiclo,
      promocion,
      documento: a.becario.documento,
      becarioNombre: a.becario.usuario.nombre,
      correo,
      semestre: a.becario.semestre ?? null,
      fechaIso: fechaYmdBogota(a.fechaGeneracion ?? a.creadoEn),
      fechaGeneracionIso: a.fechaGeneracion
        ? fechaYmdBogota(a.fechaGeneracion)
        : null,
      estado: a.estado,
      estadoEtiqueta,
      emitida: Boolean(a.emitidaEn && a.archivoStorageKey),
      tienePdf: Boolean(a.archivoStorageKey),
      archivoNombre: a.archivoNombre ?? null,
      visibleBecario: a.visibleBecario,
      revocada,
      firmadaEnIso: a.firmadaEn ? fechaYmdBogota(a.firmadaEn) : null,
      observaciones: a.observaciones,
      motivoAnulacion: a.motivoAnulacion,
      motivoRevocacion: a.motivoRevocacion,
      llamadosVinculadosIds: a.llamadosVinculados.map((v) => v.llamadoId),
      creadoEnTexto: a.creadoEn.toLocaleDateString('es-CO', {
        timeZone: 'America/Bogota',
      }),
    };
  });
}

export async function obtenerLlamadosAdmin(
  periodoId: string,
  { incluirAnulados = false }: { incluirAnulados?: boolean } = {},
): Promise<LlamadoAdminFila[]> {
  const llamados = await db.llamadoAtencion.findMany({
    where: {
      periodoId,
      ...(incluirAnulados ? {} : { estado: 'VIGENTE' }),
    },
    orderBy: { creadoEn: 'desc' },
    include: {
      becario: {
        select: {
          id: true,
          documento: true,
          promocion: true,
          semestre: true,
          usuario: { select: { nombre: true, email: true } },
        },
      },
      evento: { select: { nombre: true } },
      jornadaStaff: {
        select: {
          orden: true,
          solicitud: { select: { nombreEvento: true } },
        },
      },
      actasVinculadas: {
        where: { acta: WHERE_ACTA_EMITIDA_ACTIVA },
        select: { actaId: true },
      },
    },
  });

  if (llamados.length === 0) return [];

  const estudiantes = await mapaEstudiantesPorDocumento(
    llamados.map((l) => l.becario.documento),
  );

  return llamados.map((l) => {
    const est = estudiantes.get(l.becario.documento);
    const promocion = l.becario.promocion?.trim() || est?.promo?.trim() || '—';
    const correo = l.becario.usuario.email?.trim() || est?.correo?.trim() || '—';
    const { tipoEvento, motivo } = resolverTipoYMotivoLlamado(l);
    const actaActivaId = l.actasVinculadas[0]?.actaId ?? null;

    return {
      id: l.id,
      becarioId: l.becarioId,
      promocion,
      documento: l.becario.documento,
      becarioNombre: l.becario.usuario.nombre,
      correo,
      semestre: l.becario.semestre ?? null,
      fechaIso: fechaYmdBogota(l.creadoEn),
      tipoEvento,
      motivo,
      motivoDetalle: l.motivo,
      estado: l.estado,
      motivoAnulacion: l.motivoAnulacion,
      actaActivaId,
      vinculadoActaActiva: actaActivaId !== null,
    };
  });
}

export async function obtenerActasBecario(
  becarioId: string,
  periodoId: string,
): Promise<ActaBecarioItem[]> {
  const actas = await db.actaCompromiso.findMany({
    where: {
      becarioId,
      periodoId,
      visibleBecario: true,
      revocadaEn: null,
      estado: { not: 'ANULADA' },
    },
    orderBy: { numeroCiclo: 'desc' },
    include: {
      llamadosVinculados: {
        orderBy: { llamado: { creadoEn: 'asc' } },
        select: {
          llamado: {
            select: {
              id: true,
              creadoEn: true,
              motivo: true,
              evento: { select: { nombre: true } },
              jornadaStaff: {
                select: {
                  orden: true,
                  solicitud: { select: { nombreEvento: true } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (actas.length === 0) return [];

  const apariciones = await calcularNumerosAparicion([becarioId]);

  return actas.map((a) => {
    const tienePdf = Boolean(a.archivoStorageKey);
    const estado: 'PENDIENTE' | 'FIRMADA' =
      a.estado === 'FIRMADA' ? 'FIRMADA' : 'PENDIENTE';
    return {
      id: a.id,
      numeroCiclo: a.numeroCiclo,
      numeroAparicion: apariciones.get(a.id) ?? null,
      estado,
      fechaIso: fechaYmdBogota(a.fechaGeneracion ?? a.creadoEn),
      tienePdf,
      archivoNombre: a.archivoNombre ?? null,
      puedeFirmar: estado === 'PENDIENTE' && Boolean(a.emitidaEn && a.archivoStorageKey),
      versionDocumento: calcularVersionActa({
        archivoStorageKey: a.archivoStorageKey,
        actualizadoEn: a.actualizadoEn,
      }),
      firmadaEnIso: a.firmadaEn ? fechaYmdBogota(a.firmadaEn) : null,
      observaciones: a.observaciones,
      llamados: a.llamadosVinculados.map(({ llamado }) => {
        const { tipoEvento, motivo } = resolverTipoYMotivoLlamado(llamado);
        return {
          id: llamado.id,
          fechaIso: fechaYmdBogota(llamado.creadoEn),
          tipoEvento,
          motivo,
        };
      }),
    };
  });
}

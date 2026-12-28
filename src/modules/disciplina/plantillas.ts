import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { fechaYmdBogota } from '@/lib/fechas';

export const VARIABLES_ACTA = [
  'nombre', 'documento', 'promocion', 'fecha_acta',
  'fechas_llamados', 'motivos_llamados',
] as const;
type VariableActa = (typeof VARIABLES_ACTA)[number];
export type VariablesActa = Record<VariableActa, string>;

export class ActaPdfValidacionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ActaPdfValidacionError';
  }
}

export function normalizarSaltosLinea(texto: string): string {
  return texto.replace(/\r\n?/g, '\n');
}

export function sanitizarValorActa(valor: string): string {
  return normalizarSaltosLinea(valor)
    .replace(/[{}<>\x00-\x08\x0B-\x1F\x7F]/g, ' ')
    .trim();
}

export function validarPlantillaTexto(texto: string): string | null {
  const normalizado = normalizarSaltosLinea(texto);
  if (!normalizado.trim() || normalizado.length > 2800) return 'El texto debe tener entre 1 y 2800 caracteres.';
  for (let i = 0; i < normalizado.length; i++) {
    const c = normalizado[i];
    if ((c.charCodeAt(0) < 32 && c !== '\n' && c !== '\t') || c === '<' || c === '>' || c === '}') {
      return 'El texto contiene caracteres o marcadores inválidos.';
    }
    if (c === '{') {
      const fin = normalizado.indexOf('}', i + 1);
      if (fin < 0 || !VARIABLES_ACTA.includes(normalizado.slice(i + 1, fin) as VariableActa)) {
        return 'La plantilla contiene un marcador inválido.';
      }
      i = fin;
    }
  }
  return null;
}

export const PlantillaActaSchema = z.object({
  nombre: z.string().trim().min(1).max(120),
  descripcion: z.preprocess(
    (v) => (typeof v === 'string' ? normalizarSaltosLinea(v).trim() : v),
    z
      .string()
      .max(300)
      .superRefine((s, ctx) => {
        if (/[\x00-\x08\x0B-\x1F\x7F]/.test(s)) {
          ctx.addIssue({
            code: 'custom',
            message: 'La descripción contiene caracteres inválidos.',
          });
        }
      })
      .nullable()
      .optional()
      .transform((v) => v || null),
  ),
  cuerpoTexto: z.preprocess(
    (v) => (typeof v === 'string' ? normalizarSaltosLinea(v) : v),
    z.string().trim().superRefine((texto, ctx) => {
      const error = validarPlantillaTexto(texto);
      if (error) ctx.addIssue({ code: 'custom', message: error });
    }),
  ),
  activa: z.boolean().default(true),
});

export const PlantillaActaUpdateSchema = PlantillaActaSchema.omit({
  activa: true,
}).extend({
  activa: z.boolean(),
});

export function resolverPlantilla(texto: string, variables: VariablesActa): string {
  const normalizado = normalizarSaltosLinea(texto);
  const error = validarPlantillaTexto(normalizado);
  if (error) throw new ActaPdfValidacionError(error);
  return normalizado.replace(/\{(\w+)\}/g, (_, clave: VariableActa) => variables[clave]);
}

export function fechaLargaActa(fecha: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric',
  }).format(fecha);
}

export function errorTextoResuelto(texto: string): string | null {
  const normalizado = normalizarSaltosLinea(texto);
  if (!normalizado.trim()) return 'El texto final no puede estar vacío.';
  if (normalizado.length > 12000) return 'El texto final supera el límite de 12000 caracteres.';
  if (/[{}<>\x00-\x08\x0B-\x1F\x7F]/.test(normalizado)) {
    return 'El texto final contiene caracteres inválidos.';
  }
  return null;
}

export function validarTextoResuelto(texto: string): boolean {
  return errorTextoResuelto(texto) === null;
}

export const SolicitudActaSchema = z.object({
  actaId: z.string().min(1),
  plantillaId: z.string().min(1),
  llamadoIds: z.array(z.string().min(1)).length(3).refine(ids => new Set(ids).size === 3),
  fechaGeneracion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cuerpoFinal: z
    .string()
    .optional()
    .transform((v) => (v === undefined ? undefined : normalizarSaltosLinea(v)))
    .transform((v) => (v && v.trim() ? v : undefined))
    .pipe(z.string().max(12000).optional()),
});
export type SolicitudActa = z.infer<typeof SolicitudActaSchema>;

export async function obtenerDatosActa(
  tx: Prisma.TransactionClient,
  datos: SolicitudActa,
  fecha: Date,
  opciones?: { ignorarCuerpoFinal?: boolean },
) {
  const acta = await tx.actaCompromiso.findUnique({
    where: { id: datos.actaId },
    include: { becario: { include: { usuario: { select: { nombre: true } } } } },
  });
  if (!acta || acta.estado !== 'PENDIENTE' || acta.fechaGeneracion || acta.revocadaEn) {
    throw new ActaPdfValidacionError('El acta no es un borrador disponible.');
  }
  const plantilla = await tx.plantillaActa.findFirst({ where: { id: datos.plantillaId, activa: true } });
  if (!plantilla) throw new ActaPdfValidacionError('Selecciona una plantilla activa.');
  const llamados = await tx.llamadoAtencion.findMany({
    where: { id: { in: datos.llamadoIds }, becarioId: acta.becarioId, periodoId: acta.periodoId, estado: 'VIGENTE' },
    include: {
      evento: { select: { fecha: true, nombre: true } },
      jornadaStaff: { include: { solicitud: { select: { nombreEvento: true } } } },
      actasVinculadas: { include: { acta: { select: { fechaGeneracion: true, revocadaEn: true } } } },
    },
  });
  if (llamados.length !== 3 || llamados.some(l => l.actasVinculadas.some(v => v.acta.fechaGeneracion && !v.acta.revocadaEn))) {
    throw new ActaPdfValidacionError('Selecciona tres llamados vigentes y libres del mismo becario y periodo.');
  }
  const ordenados = llamados.map(l => ({
    id: l.id,
    fechaYmd: fechaYmdBogota(l.evento?.fecha ?? l.jornadaStaff?.fecha ?? l.creadoEn),
    motivo: sanitizarValorActa(l.motivo),
    origenTitulo: (() => {
      const titulo = l.evento?.nombre ?? l.jornadaStaff?.solicitud.nombreEvento ?? null;
      return titulo ? sanitizarValorActa(titulo) : null;
    })(),
    creadoEn: l.creadoEn,
  })).sort((a, b) => a.fechaYmd.localeCompare(b.fechaYmd) ||
    a.creadoEn.getTime() - b.creadoEn.getTime() || a.id.localeCompare(b.id));
  const snapshot = ordenados.map(({ creadoEn: _creadoEn, ...l }) => l);
  const nombre = sanitizarValorActa(acta.becario.usuario.nombre);
  const documento = sanitizarValorActa(acta.becario.documento);
  const promocion = sanitizarValorActa(acta.becario.promocion ?? 'Sin promoción');
  const cuerpoEditado = opciones?.ignorarCuerpoFinal ? undefined : datos.cuerpoFinal;
  const texto = normalizarSaltosLinea(
    cuerpoEditado ?? resolverPlantilla(plantilla.cuerpoTexto, {
      nombre,
      documento,
      promocion,
      fecha_acta: fechaLargaActa(fecha),
      fechas_llamados: ordenados.map(l => fechaLargaActa(new Date(l.fechaYmd + 'T12:00:00-05:00'))).join('\n'),
      motivos_llamados: ordenados.map(l => l.motivo).join('\n'),
    }),
  );
  const errorTexto = errorTextoResuelto(texto);
  if (errorTexto) throw new ActaPdfValidacionError(errorTexto);
  return { acta, texto, nombre, snapshot };
}

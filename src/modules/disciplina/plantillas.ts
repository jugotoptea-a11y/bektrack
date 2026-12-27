import { z } from 'zod';
import type { Prisma } from '@prisma/client';
import { fechaYmdBogota } from '@/lib/fechas';

export const VARIABLES_ACTA = [
  'nombre', 'documento', 'promocion', 'fecha_acta',
  'fechas_llamados', 'motivos_llamados',
] as const;
type VariableActa = (typeof VARIABLES_ACTA)[number];
export type VariablesActa = Record<VariableActa, string>;

export function validarPlantillaTexto(texto: string): string | null {
  if (!texto.trim() || texto.length > 2800) return 'El texto debe tener entre 1 y 2800 caracteres.';
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if ((c.charCodeAt(0) < 32 && c !== '\n' && c !== '\t') || c === '<' || c === '>' || c === '}') {
      return 'El texto contiene caracteres o marcadores inválidos.';
    }
    if (c === '{') {
      const fin = texto.indexOf('}', i + 1);
      if (fin < 0 || !VARIABLES_ACTA.includes(texto.slice(i + 1, fin) as VariableActa)) {
        return 'La plantilla contiene un marcador inválido.';
      }
      i = fin;
    }
  }
  return null;
}

export const PlantillaActaSchema = z.object({
  nombre: z.string().trim().min(1).max(120),
  descripcion: z.string().trim().max(300).optional(),
  cuerpoTexto: z.string().trim().superRefine((texto, ctx) => {
    const error = validarPlantillaTexto(texto);
    if (error) ctx.addIssue({ code: 'custom', message: error });
  }),
  activa: z.boolean().default(true),
});

export function resolverPlantilla(texto: string, variables: VariablesActa): string {
  const error = validarPlantillaTexto(texto);
  if (error) throw new Error(error);
  return texto.replace(/\{(\w+)\}/g, (_, clave: VariableActa) => variables[clave]);
}

export function fechaLargaActa(fecha: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric',
  }).format(fecha);
}

export function validarTextoResuelto(texto: string): boolean {
  return !!texto.trim() && texto.length <= 12000 &&
    !/[{}<>\x00-\x08\x0B-\x1F\x7F]/.test(texto);
}

export const SolicitudActaSchema = z.object({
  actaId: z.string().min(1),
  plantillaId: z.string().min(1),
  llamadoIds: z.array(z.string().min(1)).length(3).refine(ids => new Set(ids).size === 3),
  fechaGeneracion: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  cuerpoFinal: z.string().optional(),
});
export type SolicitudActa = z.infer<typeof SolicitudActaSchema>;

export async function obtenerDatosActa(tx: Prisma.TransactionClient, datos: SolicitudActa, fecha: Date) {
  const acta = await tx.actaCompromiso.findUnique({
    where: { id: datos.actaId },
    include: { becario: { include: { usuario: { select: { nombre: true } } } } },
  });
  if (!acta || acta.estado !== 'PENDIENTE' || acta.fechaGeneracion || acta.revocadaEn) {
    throw new Error('El acta no es un borrador disponible.');
  }
  const plantilla = await tx.plantillaActa.findFirst({ where: { id: datos.plantillaId, activa: true } });
  if (!plantilla) throw new Error('Selecciona una plantilla activa.');
  const llamados = await tx.llamadoAtencion.findMany({
    where: { id: { in: datos.llamadoIds }, becarioId: acta.becarioId, periodoId: acta.periodoId, estado: 'VIGENTE' },
    include: {
      evento: { select: { fecha: true, nombre: true } },
      jornadaStaff: { include: { solicitud: { select: { nombreEvento: true } } } },
      actasVinculadas: { include: { acta: { select: { fechaGeneracion: true, revocadaEn: true } } } },
    },
  });
  if (llamados.length !== 3 || llamados.some(l => l.actasVinculadas.some(v => v.acta.fechaGeneracion && !v.acta.revocadaEn))) {
    throw new Error('Selecciona tres llamados vigentes y libres del mismo becario y periodo.');
  }
  const ordenados = llamados.map(l => ({
    id: l.id,
    fechaYmd: fechaYmdBogota(l.evento?.fecha ?? l.jornadaStaff?.fecha ?? l.creadoEn),
    motivo: l.motivo,
    origenTitulo: l.evento?.nombre ?? l.jornadaStaff?.solicitud.nombreEvento ?? null,
    creadoEn: l.creadoEn,
  })).sort((a, b) => a.fechaYmd.localeCompare(b.fechaYmd) ||
    a.creadoEn.getTime() - b.creadoEn.getTime() || a.id.localeCompare(b.id));
  const snapshot = ordenados.map(({ creadoEn: _creadoEn, ...l }) => l);
  const nombre = acta.becario.usuario.nombre;
  const texto = datos.cuerpoFinal ?? resolverPlantilla(plantilla.cuerpoTexto, {
    nombre, documento: acta.becario.documento, promocion: acta.becario.promocion ?? 'Sin promoción',
    fecha_acta: fechaLargaActa(fecha),
    fechas_llamados: ordenados.map(l => fechaLargaActa(new Date(l.fechaYmd + 'T12:00:00-05:00'))).join('\n'),
    motivos_llamados: ordenados.map(l => l.motivo).join('\n'),
  });
  if (!validarTextoResuelto(texto)) throw new Error('El texto final contiene caracteres inválidos.');
  return { acta, texto, nombre, snapshot };
}

import {
  HorarioDisponibilidadQuerySchema,
  type HorarioDisponibilidadResponse,
} from '@becatrack/contracts';
import { db } from '@/lib/db';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { toMin } from './constants';
import { normalizarHora24 } from '@/modules/solicitudes-staff/queries';

function parseHoraMinutos(raw?: string): number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const from12 = toMin(trimmed);
  if (from12 !== null && Number.isFinite(from12)) return from12;
  const h24 = normalizarHora24(trimmed);
  if (!h24) return null;
  const [hh, mm] = h24.split(':').map(Number);
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return hh * 60 + mm;
}

/**
 * Consulta de solo lectura de disponibilidad horaria para `GET /api/v1/horario/disponibilidad`.
 * La carga masiva de CSV (5 MB) y PDFs (150 archivos / 50 MB) permanece exclusivamente web-only
 * en `src/modules/horario/actions.ts`.
 */
export async function consultarDisponibilidadHorarioService(
  actor: ActorContext,
  queryInput: unknown,
): Promise<ServiceResult<HorarioDisponibilidadResponse>> {
  if (actor.rol !== 'ADMIN') {
    return fail('FORBIDDEN', 'Solo Directiva OP-A consulta disponibilidad de horarios.');
  }

  const parsed = HorarioDisponibilidadQuerySchema.safeParse(queryInput);
  if (!parsed.success) {
    return fail(
      'VALIDATION_ERROR',
      parsed.error.issues[0]?.message ?? 'Parámetros de disponibilidad inválidos.',
    );
  }

  const { dia, horaInicio, horaFin, promo, q, soloDisponibles } = parsed.data;
  const inicioMin = parseHoraMinutos(horaInicio);
  const finMin = parseHoraMinutos(horaFin);
  if (
    inicioMin !== null &&
    finMin !== null &&
    finMin <= inicioMin
  ) {
    return fail(
      'VALIDATION_ERROR',
      'La hora de finalización debe ser posterior a la hora de inicio.',
    );
  }

  const [students, promsRaw] = await Promise.all([
    db.student.findMany({
      where: promo ? { promo } : undefined,
      orderBy: { nombre_norm: 'asc' },
      select: {
        id: true,
        nombre_completo: true,
        promo: true,
        programa: true,
        correo: true,
        contacto: true,
        municipio: true,
        schedules: {
          orderBy: [{ dia: 'asc' }, { hora_inicio_min: 'asc' }],
          select: {
            id: true,
            dia: true,
            hora_inicio: true,
            hora_fin: true,
            hora_inicio_min: true,
            hora_fin_min: true,
            materia: true,
            docente: true,
            codigo_clase: true,
            periodo: true,
          },
        },
      },
    }),
    db.student.findMany({
      select: { promo: true },
      where: { promo: { not: '' } },
      distinct: ['promo'],
    }),
  ]);

  const promociones = promsRaw
    .map((p) => p.promo)
    .filter((p): p is string => Boolean(p))
    .sort()
    .reverse();

  const qNorm = q?.trim().toLowerCase() ?? '';
  const evaluados = students
    .filter((s) => {
      if (!qNorm) return true;
      return (
        s.nombre_completo.toLowerCase().includes(qNorm) ||
        s.id.toLowerCase().includes(qNorm) ||
        (s.programa ?? '').toLowerCase().includes(qNorm)
      );
    })
    .map((s) => {
      const conflictos = s.schedules.filter((sc) => {
        if (dia && sc.dia.toUpperCase() !== dia) return false;
        if (inicioMin !== null && finMin !== null) {
          return sc.hora_inicio_min < finMin && sc.hora_fin_min > inicioMin;
        }
        return Boolean(dia);
      });
      const disponible =
        dia && inicioMin !== null && finMin !== null
          ? conflictos.length === 0
          : conflictos.length === 0;
      return {
        id: s.id,
        nombreCompleto: s.nombre_completo,
        promo: s.promo,
        programa: s.programa,
        correo: s.correo,
        contacto: s.contacto,
        municipio: s.municipio,
        disponible,
        clasesEnRango: conflictos.length,
        schedules: s.schedules.map((sc) => ({
          id: sc.id,
          dia: sc.dia,
          horaInicio: sc.hora_inicio,
          horaFin: sc.hora_fin,
          horaInicioMin: sc.hora_inicio_min,
          horaFinMin: sc.hora_fin_min,
          materia: sc.materia,
          docente: sc.docente,
          codigoClase: sc.codigo_clase,
          periodo: sc.periodo,
        })),
      };
    });

  const filtrados =
    dia && soloDisponibles
      ? evaluados.filter((e) => e.disponible)
      : evaluados;

  return ok({
    promociones,
    totalEstudiantes: students.length,
    totalCoincidencias: filtrados.length,
    estudiantes: filtrados,
    webOnlyNotice:
      'La ingesta masiva de horarios CSV y PDFs está disponible exclusivamente en la versión web de escritorio.',
  });
}

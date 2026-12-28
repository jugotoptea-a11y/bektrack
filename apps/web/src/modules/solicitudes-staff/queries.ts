import { db } from '@/lib/db';
import { fechaYmdBogota, parseFechaBogota } from '@/lib/fechas';
import { toMin } from '@/modules/horario/constants';

const HORA_12_RE = /^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i;
const HORA_FIN_RE = /^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/;

/**
 * Normaliza una hora en formato 12 h (`'06:00 PM'`, `'10:00AM'`) o 24 h (`'18:00'`, `'18:00:00'`)
 * a formato 24 h (`'HH:mm'` o `'HH:mm:ss'`). Retorna `null` si el valor no es válido.
 */
export function normalizarHora24(hora: string): string | null {
  const limpio = hora.trim();
  const match12 = HORA_12_RE.exec(limpio);
  if (match12) {
    const h12 = match12[1].padStart(2, '0');
    const mm = match12[2];
    const ampm = match12[3].toUpperCase();
    const min = toMin(`${h12}:${mm} ${ampm}`);
    if (min === null || !Number.isFinite(min) || min < 0 || min >= 1440) {
      return null;
    }
    const hh = String(Math.floor(min / 60)).padStart(2, '0');
    const rest = String(min % 60).padStart(2, '0');
    return `${hh}:${rest}`;
  }

  const match24 = HORA_FIN_RE.exec(limpio);
  if (match24) {
    const hh = match24[1].padStart(2, '0');
    const mm = match24[2];
    const ss = match24[3];
    return ss ? `${hh}:${mm}:${ss}` : `${hh}:${mm}`;
  }

  return null;
}

export function calcularValoracionPendiente(
  estadoSolicitud: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA',
  fecha: Date,
  horaFin: string,
  asignados: { calificacion?: number | null }[],
  ahoraMs: number = Date.now(),
): boolean {
  if (estadoSolicitud !== 'APROBADA' || asignados.length === 0) return false;
  if (asignados.every((b) => b.calificacion != null)) return false;
  const horaNorm = normalizarHora24(horaFin) ?? '23:59:59';
  const fin = parseFechaBogota(`${fechaYmdBogota(fecha)}T${horaNorm}`);
  if (Number.isNaN(fin.getTime())) return false;
  return fin.getTime() <= ahoraMs;
}

const DIAS_SEMANA: Record<number, string> = {
  1: 'LUNES',
  2: 'MARTES',
  3: 'MIERCOLES',
  4: 'JUEVES',
  5: 'VIERNES',
  6: 'SABADO',
};

export function diaSemanaDeFecha(fecha: Date): string | null {
  // Calcula el día de la semana en America/Bogota (UTC-5)
  const bogotaMs = fecha.getTime() - 5 * 3600 * 1000;
  const diaNum = new Date(bogotaMs).getUTCDay();
  return DIAS_SEMANA[diaNum] ?? null;
}

export interface BecarioDisponibleDTO {
  id: string;
  documento: string;
  nombre: string;
  programa: string;
  promocion: string | null;
  correo: string | null;
  contacto: string | null;
  calificacion?: number | null;
  observacion?: string | null;
  evaluadoEn?: string | null;
}

export interface JornadaSolicitudDTO {
  id: string;
  orden: number;
  fecha: Date;
  fechaTexto: string;
  diaSemana: string;
  horaInicio: string;
  horaFin: string;
  cantidadRequerida: number;
  asignados: BecarioDisponibleDTO[];
  valoracionPendiente: boolean;
}

export async function obtenerDatosSolicitudesStaff(
  rol: 'ADMIN' | 'DEPENDENCIA' | 'BECARIO',
  usuarioId: string,
  wherePeriodo: Record<string, unknown> = {},
) {
  const esAdmin = rol === 'ADMIN';

  const [solicitudes, becariosActivos, dependencias] =
    await Promise.all([
      db.solicitudStaff.findMany({
        where: esAdmin
          ? { ...wherePeriodo }
          : { dependencia: { usuarioId }, ...wherePeriodo },
        include: {
          dependencia: {
            select: {
              id: true,
              nombre: true,
              responsable: true,
              email: true,
              esInstitucional: true,
            },
          },
          jornadas: {
            orderBy: { orden: 'asc' },
            include: {
              becarios: {
                select: {
                  calificacion: true,
                  observacion: true,
                  evaluadoEn: true,
                  becario: {
                    select: {
                      id: true,
                      documento: true,
                      programa: true,
                      promocion: true,
                      telefono: true,
                      usuario: { select: { nombre: true, email: true } },
                    },
                  },
                },
                orderBy: { becario: { usuario: { nombre: 'asc' } } },
              },
            },
          },
          becarios: {
            select: {
              jornadaId: true,
              calificacion: true,
              observacion: true,
              evaluadoEn: true,
              becario: {
                select: {
                  id: true,
                  documento: true,
                  programa: true,
                  promocion: true,
                  telefono: true,
                  usuario: { select: { nombre: true, email: true } },
                },
              },
            },
            orderBy: { becario: { usuario: { nombre: 'asc' } } },
          },
        },
        orderBy: [{ estado: 'asc' }, { fecha: 'asc' }, { creadoEn: 'desc' }],
      }),
      esAdmin
        ? db.becario.findMany({
            where: { usuario: { activo: true } },
            select: {
              id: true,
              documento: true,
              programa: true,
              promocion: true,
              telefono: true,
              usuario: { select: { nombre: true, email: true } },
            },
            orderBy: { usuario: { nombre: 'asc' } },
          })
        : Promise.resolve([]),
      esAdmin
        ? db.dependencia.findMany({
            where: { activa: true },
            select: { id: true, nombre: true },
            orderBy: { nombre: 'asc' },
          })
        : Promise.resolve(undefined),
    ]);

  const docsRelevantes = new Set<string>();
  for (const b of becariosActivos) docsRelevantes.add(b.documento);
  for (const s of solicitudes) {
    for (const j of s.jornadas) {
      for (const a of j.becarios) docsRelevantes.add(a.becario.documento);
    }
    for (const a of s.becarios) docsRelevantes.add(a.becario.documento);
  }
  const estudiantes =
    docsRelevantes.size > 0
      ? await db.student.findMany({
          where: { id: { in: Array.from(docsRelevantes) } },
          select: { id: true, promo: true, correo: true, contacto: true },
        })
      : [];

  const mapaStudent = new Map(estudiantes.map((s) => [s.id, s]));

  const mapearBecario = (b: {
    id: string;
    documento: string;
    programa: string;
    promocion: string | null;
    telefono: string | null;
    usuario: { nombre: string; email: string | null };
  }): BecarioDisponibleDTO => {
    const st = mapaStudent.get(b.documento);
    return {
      id: b.id,
      documento: b.documento,
      nombre: b.usuario.nombre,
      programa: b.programa || 'Sin programa registrado',
      promocion: b.promocion ?? st?.promo ?? null,
      correo: b.usuario.email ?? st?.correo ?? null,
      contacto: b.telefono ?? st?.contacto ?? null,
    };
  };

  const catalogoBecarios: BecarioDisponibleDTO[] = esAdmin
    ? becariosActivos.map(mapearBecario)
    : [];

  const solicitudesMapeadas = solicitudes.map((sol) => {
    const jornadas: JornadaSolicitudDTO[] =
      sol.jornadas.length > 0
        ? sol.jornadas.map((j) => {
            const asignadosDirectos = j.becarios.map((x) => ({
              ...mapearBecario(x.becario),
              calificacion: x.calificacion,
              observacion: x.observacion,
              evaluadoEn: x.evaluadoEn ? x.evaluadoEn.toISOString() : null,
            }));
            // Si había asignados legacy sin jornadaId en la primera jornada, los incluimos
            const asignadosLegacy =
              j.orden === 1
                ? sol.becarios
                    .filter((x) => !x.jornadaId)
                    .map((x) => ({
                      ...mapearBecario(x.becario),
                      calificacion: x.calificacion,
                      observacion: x.observacion,
                      evaluadoEn: x.evaluadoEn ? x.evaluadoEn.toISOString() : null,
                    }))
                : [];
            const mapaUnicos = new Map<string, BecarioDisponibleDTO>();
            for (const a of [...asignadosDirectos, ...asignadosLegacy]) {
              mapaUnicos.set(a.id, a);
            }
            const asignadosFinal = Array.from(mapaUnicos.values());
            return {
              id: j.id,
              orden: j.orden,
              fecha: j.fecha,
              fechaTexto: j.fecha.toLocaleDateString('es-CO', {
                timeZone: 'America/Bogota',
              }),
              diaSemana: diaSemanaDeFecha(j.fecha) ?? 'DOMINGO',
              horaInicio: j.horaInicio,
              horaFin: j.horaFin,
              cantidadRequerida: j.cantidadRequerida,
              asignados: asignadosFinal,
              valoracionPendiente: calcularValoracionPendiente(
                sol.estado,
                j.fecha,
                j.horaFin,
                asignadosFinal,
              ),
            };
          })
        : [
            (() => {
              const asignadosLegacy = sol.becarios.map((x) => ({
                ...mapearBecario(x.becario),
                calificacion: x.calificacion,
                observacion: x.observacion,
                evaluadoEn: x.evaluadoEn ? x.evaluadoEn.toISOString() : null,
              }));
              return {
                id: sol.id,
                orden: 1,
                fecha: sol.fecha,
                fechaTexto: sol.fecha.toLocaleDateString('es-CO', {
                  timeZone: 'America/Bogota',
                }),
                diaSemana: diaSemanaDeFecha(sol.fecha) ?? 'DOMINGO',
                horaInicio: sol.horaInicio,
                horaFin: sol.horaFin,
                cantidadRequerida: sol.cantidadRequerida,
                asignados: asignadosLegacy,
                valoracionPendiente: calcularValoracionPendiente(
                  sol.estado,
                  sol.fecha,
                  sol.horaFin,
                  asignadosLegacy,
                ),
              };
            })(),
          ];

    return {
      id: sol.id,
      nombreEvento: sol.nombreEvento,
      descripcion: sol.descripcion,
      estado: sol.estado,
      observacionAdmin: sol.observacionAdmin,
      dependencia: sol.dependencia,
      jornadas,
    };
  });

  return {
    solicitudes: solicitudesMapeadas,
    catalogoBecarios,
    dependencias,
  };
}
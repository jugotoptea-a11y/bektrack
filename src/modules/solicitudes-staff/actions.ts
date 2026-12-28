'use server';

import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { enviarNotificacionesExpo } from '@/lib/expo-push';
import { ejecutarPostRespuesta } from '@/lib/post-response';
import { requireModule } from '@/lib/guards';
import { fechaYmdBogota, parseFechaBogota } from '@/lib/fechas';
import { obtenerPeriodoActivo } from '@/lib/periodo';
import { HORAS, toMin } from '@/modules/horario/constants';
import {
  EvaluacionesJornadaSchema,
  type EvaluacionesJornadaInput,
} from './evaluacion';

const RUTA = '/dashboard/solicitudes-staff';

const JornadaInputSchema = z
  .object({
    fecha: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, 'Selecciona una fecha válida en cada jornada.')
      .refine((v) => !Number.isNaN(parseFechaBogota(v).getTime()), 'La fecha de la jornada no existe en el calendario.')
      .transform((v) => parseFechaBogota(v))
      .refine((d) => !Number.isNaN(d.getTime()), 'Fecha inválida en una jornada.'),
    horaInicio: z
      .string()
      .refine((h) => HORAS.includes(h), 'Selecciona la hora de inicio.'),
    horaFin: z
      .string()
      .refine((h) => HORAS.includes(h), 'Selecciona la hora de finalización.'),
    cantidadRequerida: z.coerce
      .number()
      .int()
      .min(1, 'Solicita al menos 1 becario por jornada.')
      .max(50, 'Máximo 50 becarios por jornada.'),
  })
  .refine(
    (d) => {
      const ini = toMin(d.horaInicio);
      const fin = toMin(d.horaFin);
      return ini !== null && fin !== null && fin > ini;
    },
    {
      message:
        'En cada jornada, la hora de finalización debe ser posterior a la hora de inicio.',
    },
  );

const SolicitudSchema = z.object({
  dependenciaId: z.string().optional(),
  nombreEvento: z
    .string()
    .trim()
    .min(3, 'Ingresa el nombre del evento o apoyo.'),
  descripcion: z
    .string()
    .trim()
    .min(5, 'Describe brevemente las funciones o lugar del apoyo.'),
  jornadas: z
    .array(JornadaInputSchema)
    .min(1, 'Agrega al menos una jornada para la actividad.')
    .max(15, 'Máximo 15 jornadas por solicitud.'),
});

export async function crearSolicitudStaff(
  _prev: string | undefined,
  formData: FormData,
) {
  const usuario = await requireModule('solicitudesStaff');

  let jornadasRaw: unknown = [];
  const jsonJornadas = formData.get('jornadas');
  if (typeof jsonJornadas === 'string' && jsonJornadas.trim()) {
    try {
      jornadasRaw = JSON.parse(jsonJornadas);
    } catch {
      return 'Formato de jornadas inválido.';
    }
  } else {
    jornadasRaw = [
      {
        fecha: formData.get('fecha'),
        horaInicio: formData.get('horaInicio'),
        horaFin: formData.get('horaFin'),
        cantidadRequerida: formData.get('cantidadRequerida'),
      },
    ];
  }

  const datos = SolicitudSchema.safeParse({
    dependenciaId: formData.get('dependenciaId') || undefined,
    nombreEvento: formData.get('nombreEvento'),
    descripcion: formData.get('descripcion'),
    jornadas: jornadasRaw,
  });

  if (!datos.success) {
    return datos.error.issues[0]?.message ?? 'Revisa los datos de la solicitud.';
  }

  if (usuario.rol === 'DEPENDENCIA') {
    const hoy = fechaYmdBogota(new Date());
    if (datos.data.jornadas.some((j) => fechaYmdBogota(j.fecha) < hoy)) {
      return 'Las jornadas deben programarse desde el día actual en adelante.';
    }
  }

  const dependencia = await db.dependencia.findFirst({
    where:
      usuario.rol === 'DEPENDENCIA'
        ? { usuarioId: usuario.id, activa: true }
        : { id: datos.data.dependenciaId, activa: true },
    select: { id: true },
  });
  if (!dependencia) {
    return 'No se encontró una dependencia activa asociada.';
  }

  const primera = datos.data.jornadas[0];
  const totalRequeridos = datos.data.jornadas.reduce(
    (acc, j) => acc + j.cantidadRequerida,
    0,
  );

  const periodoActivo = await obtenerPeriodoActivo();

  await db.solicitudStaff.create({
    data: {
      dependenciaId: dependencia.id,
      periodoId: periodoActivo.id,
      nombreEvento: datos.data.nombreEvento,
      fecha: primera.fecha,
      horaInicio: primera.horaInicio,
      horaFin: primera.horaFin,
      cantidadRequerida: totalRequeridos,
      descripcion: datos.data.descripcion,
      jornadas: {
        create: datos.data.jornadas.map((j, idx) => ({
          orden: idx + 1,
          fecha: j.fecha,
          horaInicio: j.horaInicio,
          horaFin: j.horaFin,
          cantidadRequerida: j.cantidadRequerida,
        })),
      },
    },
  });

  revalidatePath(RUTA);
  return 'Solicitud enviada. Directiva OP-A revisará la disponibilidad y asignará el listado por jornada.';
}

export async function aprobarSolicitudStaff(entrada: {
  solicitudId: string;
  asignacionesPorJornada: { jornadaId: string; becarioIds: string[] }[];
  observacionAdmin?: string;
}): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  if (usuario.rol !== 'ADMIN') {
    return {
      ok: false,
      mensaje: 'Solo Directiva OP-A puede aprobar solicitudes.',
    };
  }

  const filas: { solicitudId: string; jornadaId: string; becarioId: string }[] = [];
  for (const item of entrada.asignacionesPorJornada) {
    const unicos = Array.from(new Set(item.becarioIds.filter(Boolean)));
    if (unicos.length === 0) {
      return {
        ok: false,
        mensaje: 'Cada jornada debe tener al menos un becario cargado antes de aprobar.',
      };
    }
    for (const becarioId of unicos) {
      filas.push({
        solicitudId: entrada.solicitudId,
        jornadaId: item.jornadaId,
        becarioId,
      });
    }
  }

  if (filas.length === 0) {
    return {
      ok: false,
      mensaje: 'Pega o selecciona al menos un becario antes de aprobar.',
    };
  }

  const resultadoTx = await db.$transaction(async (tx) => {
    const jornadasDB = await tx.solicitudStaffJornada.findMany({
      where: { solicitudId: entrada.solicitudId },
      select: { id: true },
    });
    let mapaJornadaId = new Set(jornadasDB.map((j) => j.id));
    let idJornadaFallback: string | null = null;

    if (jornadasDB.length === 0) {
      const sol = await tx.solicitudStaff.findUniqueOrThrow({
        where: { id: entrada.solicitudId },
      });
      const creada = await tx.solicitudStaffJornada.create({
        data: {
          solicitudId: sol.id,
          orden: 1,
          fecha: sol.fecha,
          horaInicio: sol.horaInicio,
          horaFin: sol.horaFin,
          cantidadRequerida: sol.cantidadRequerida,
        },
      });
      idJornadaFallback = creada.id;
      mapaJornadaId = new Set([creada.id]);
    } else if (filas.some((f) => !mapaJornadaId.has(f.jornadaId))) {
      return { ok: false as const, mensaje: 'Hay jornadas que no pertenecen a esta solicitud.' };
    }

    const becarioIdsUnicosTx = Array.from(new Set(filas.map((f) => f.becarioId)));
    const becariosActivos = await tx.becario.findMany({
      where: { id: { in: becarioIdsUnicosTx }, usuario: { activo: true } },
      select: { id: true },
    });
    if (becariosActivos.length !== becarioIdsUnicosTx.length) {
      return { ok: false as const, mensaje: 'Uno o más becarios seleccionados no existen o están inactivos.' };
    }

    const filasNormalizadas = filas.map((f) => ({
      solicitudId: f.solicitudId,
      jornadaId: mapaJornadaId.has(f.jornadaId) ? f.jornadaId : idJornadaFallback!,
      becarioId: f.becarioId,
    }));

    // Diff incremental: preserva calificacion/observacion/evaluadoEn de asignaciones existentes.
    const existentes = await tx.solicitudStaffBecario.findMany({
      where: { solicitudId: entrada.solicitudId },
      select: { id: true, jornadaId: true, becarioId: true },
    });
    const nuevasClaves = new Set(
      filasNormalizadas.map((f) => `${f.jornadaId}:${f.becarioId}`),
    );
    const existentesClaves = new Set(
      existentes.map((e) => `${e.jornadaId ?? ''}:${e.becarioId}`),
    );

    const idsEliminar = existentes
      .filter((e) => !nuevasClaves.has(`${e.jornadaId ?? ''}:${e.becarioId}`))
      .map((e) => e.id);
    if (idsEliminar.length > 0) {
      await tx.solicitudStaffBecario.deleteMany({ where: { id: { in: idsEliminar } } });
    }

    const porInsertar = filasNormalizadas.filter(
      (f) => !existentesClaves.has(`${f.jornadaId}:${f.becarioId}`),
    );
    if (porInsertar.length > 0) {
      await tx.solicitudStaffBecario.createMany({ data: porInsertar, skipDuplicates: true });
    }

    await tx.solicitudStaff.update({
      where: { id: entrada.solicitudId },
      data: {
        estado: 'APROBADA',
        observacionAdmin: entrada.observacionAdmin?.trim() || null,
      },
    });
    return { ok: true as const };
  });

  if (!resultadoTx.ok) {
    return resultadoTx;
  }

  // Notificar vía Expo Push Service (gratuito) a los becarios con app móvil vinculada
  const becarioIdsUnicos = Array.from(new Set(filas.map((f) => f.becarioId)));
  const [solInfo, becariosNotif] = await Promise.all([
    db.solicitudStaff.findUnique({
      where: { id: entrada.solicitudId },
      select: { nombreEvento: true, dependencia: { select: { nombre: true } } },
    }),
    db.becario.findMany({
      where: {
        id: { in: becarioIdsUnicos },
        usuario: { expoPushToken: { not: null } },
      },
      select: { usuario: { select: { expoPushToken: true } } },
    }),
  ]);
  if (solInfo && becariosNotif.length > 0) {
    ejecutarPostRespuesta(() =>
      enviarNotificacionesExpo(
        becariosNotif
          .map((b) => b.usuario.expoPushToken)
          .filter((t): t is string => Boolean(t))
          .map((to) => ({
            to,
            title: 'Nuevo Apoyo Staff asignado',
            body: `Fuiste asignado a "${solInfo.nombreEvento}" (${solInfo.dependencia.nombre}).`,
            data: { tipo: 'apoyo_staff', solicitudId: entrada.solicitudId },
          })),
      ),
    );
  }

  revalidatePath(RUTA);
  revalidatePath('/dashboard/apoyos-staff');
  revalidatePath('/dashboard/conteo-horas');
  return {
    ok: true,
    mensaje: `Solicitud aprobada y listado enviado (${filas.length} asignación(es) en ${entrada.asignacionesPorJornada.length} jornada(s)).`,
  };
}

export async function rechazarSolicitudStaff(entrada: {
  solicitudId: string;
  observacionAdmin?: string;
}): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  if (usuario.rol !== 'ADMIN') {
    return {
      ok: false,
      mensaje: 'Solo Directiva OP-A puede rechazar solicitudes.',
    };
  }

  const rechazada = await db.$transaction(async (tx) => {
    const sol = await tx.solicitudStaff.findUnique({
      where: { id: entrada.solicitudId },
      select: { estado: true },
    });
    if (!sol) return { ok: false as const, mensaje: 'La solicitud no existe.' };
    if (sol.estado === 'APROBADA') {
      const evaluadas = await tx.solicitudStaffBecario.count({
        where: { solicitudId: entrada.solicitudId, calificacion: { not: null } },
      });
      if (evaluadas > 0) {
        return {
          ok: false as const,
          mensaje: 'No se puede rechazar una solicitud aprobada que ya tiene valoraciones registradas.',
        };
      }
    }
    await tx.solicitudStaffBecario.deleteMany({
      where: { solicitudId: entrada.solicitudId },
    });
    await tx.solicitudStaff.update({
      where: { id: entrada.solicitudId },
      data: {
        estado: 'RECHAZADA',
        observacionAdmin: entrada.observacionAdmin?.trim() || null,
      },
    });
    return { ok: true as const };
  });

  if (!rechazada.ok) return rechazada;

  revalidatePath(RUTA);
  return { ok: true, mensaje: 'Solicitud marcada como rechazada.' };
}

export async function eliminarSolicitudStaff(
  solicitudId: string,
): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  if (usuario.rol !== 'ADMIN') {
    return {
      ok: false,
      mensaje: 'Solo Directiva OP-A puede eliminar solicitudes.',
    };
  }
  const solicitud = await db.solicitudStaff.findUnique({
    where: { id: solicitudId },
    select: { estado: true },
  });
  if (!solicitud) {
    return { ok: false, mensaje: 'La solicitud no existe.' };
  }
  if (solicitud.estado === 'APROBADA') {
    return {
      ok: false,
      mensaje: 'No se puede eliminar físicamente una solicitud aprobada para preservar su historial.',
    };
  }
  await db.solicitudStaff.deleteMany({ where: { id: solicitudId } });
  revalidatePath(RUTA);
  revalidatePath('/dashboard/apoyos-staff');
  return { ok: true, mensaje: 'Solicitud eliminada.' };
}

export async function guardarEvaluacionesJornada(
  entrada: EvaluacionesJornadaInput,
): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('solicitudesStaff');
  const parsed = EvaluacionesJornadaSchema.safeParse(entrada);
  if (!parsed.success) {
    return {
      ok: false,
      mensaje: parsed.error.issues[0]?.message ?? 'Datos de valoración inválidos.',
    };
  }

  const { solicitudId, jornadaId, evaluaciones } = parsed.data;
  const solicitud = await db.solicitudStaff.findUnique({
    where: { id: solicitudId },
    select: {
      id: true,
      estado: true,
      dependencia: { select: { usuarioId: true, esInstitucional: true } },
    },
  });

  if (!solicitud) {
    return { ok: false, mensaje: 'La solicitud no existe.' };
  }
  if (solicitud.estado !== 'APROBADA') {
    return {
      ok: false,
      mensaje: 'Solo se pueden evaluar becarios en solicitudes aprobadas.',
    };
  }
  const esPropiaDeOpa =
    usuario.rol === 'ADMIN' && solicitud.dependencia.esInstitucional;
  const esPropiaDeDependencia =
    usuario.rol === 'DEPENDENCIA' &&
    solicitud.dependencia.usuarioId === usuario.id;

  if (!esPropiaDeOpa && !esPropiaDeDependencia) {
    return {
      ok: false,
      mensaje:
        'Solo la dependencia solicitante (o Directiva OP-A en sus asignaciones propias) puede valorar este Staff.',
    };
  }

  const jornadaValida = await db.solicitudStaffJornada.findFirst({
    where: { id: jornadaId, solicitudId },
    select: { id: true },
  });
  if (!jornadaValida) {
    return { ok: false, mensaje: 'La jornada no pertenece a esta solicitud.' };
  }

  const ahora = new Date();
  await db.$transaction(
    evaluaciones.map((ev) =>
      db.solicitudStaffBecario.updateMany({
        where: {
          solicitudId,
          becarioId: ev.becarioId,
          jornadaId,
        },
        data: {
          calificacion: ev.calificacion,
          observacion: ev.observacion,
          evaluadoEn: ahora,
        },
      }),
    ),
  );

  revalidatePath(RUTA);
  revalidatePath('/dashboard/crm');
  return {
    ok: true,
    mensaje: `Se guardaron ${evaluaciones.length} valoración(es) correctamente.`,
  };
}

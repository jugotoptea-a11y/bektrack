import { db } from '@/lib/db';
import { estadoAsistencia, contarAsistencia, horasEntre } from './resumen';

/** Becarios activos con su estado en el evento (todos los becarios están convocados). */
export async function detalleEvento(eventoId: string) {
  const [evento, becarios] = await Promise.all([
    db.evento.findUnique({ where: { id: eventoId } }),
    db.becario.findMany({
      where: { usuario: { activo: true } },
      orderBy: { usuario: { nombre: 'asc' } },
      select: {
        id: true,
        documento: true,
        programa: true,
        usuario: { select: { nombre: true } },
        escaneos: { where: { eventoId }, select: { tipo: true, fecha: true } },
      },
    }),
  ]);
  if (!evento) return null;

  const filas = becarios.map((b) => {
    const inicio = b.escaneos.find((e) => e.tipo === 'INICIO')?.fecha;
    const fin = b.escaneos.find((e) => e.tipo === 'FIN')?.fecha;
    return {
      becarioId: b.id,
      nombre: b.usuario.nombre,
      documento: b.documento,
      programa: b.programa,
      inicio,
      fin,
      horas: horasEntre(inicio, fin),
      estado: estadoAsistencia(b.escaneos.map((e) => e.tipo)),
    };
  });
  return { evento, filas, conteo: contarAsistencia(filas.map((f) => f.estado)) };
}

export async function historialBecarioPorId(becarioId: string) {
  const eventos = await db.evento.findMany({
    orderBy: { fecha: 'desc' },
    take: 30,
    select: {
      id: true,
      nombre: true,
      fecha: true,
      horaInicio: true,
      lugar: true,
      escaneos: { where: { becarioId }, select: { tipo: true, fecha: true } },
    },
  });
  return eventos.map((e) => ({
    ...e,
    estado: estadoAsistencia(e.escaneos.map((s) => s.tipo)),
  }));
}

export async function historialBecario(usuarioId: string) {
  const becario = await db.becario.findUnique({
    where: { usuarioId },
    select: { id: true },
  });
  if (!becario) return [];
  return historialBecarioPorId(becario.id);
}

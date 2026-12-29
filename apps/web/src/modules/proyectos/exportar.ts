import ExcelJS from 'exceljs';
import { db } from '@/lib/db';
import { textoExcelSeguro } from '@/lib/excel-seguro';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { listarProyectos } from './queries';

export async function generarExcelProyectosService(
  actor: ActorContext,
  opciones?: {
    proyectoId?: string | null;
    becarioId?: string | null;
    codigoPeriodo?: string;
  },
): Promise<ServiceResult<{ buffer: ArrayBuffer; filename: string }>> {
  if (actor.rol !== 'ADMIN' && actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'No autorizado para exportar proyectos.');
  }
  const rol = actor.rol;
  const proyectoId = opciones?.proyectoId?.trim() || null;
  const becarioId = opciones?.becarioId?.trim() || null;
  const periodoId = proyectoId
    ? undefined
    : (await resolverPeriodoConsulta(rol, opciones?.codigoPeriodo)).seleccionado?.id ??
      null;

  let proyectos = await listarProyectos(rol, actor.id, periodoId);
  if (proyectoId) {
    proyectos = proyectos.filter((p) => p.id === proyectoId);
    if (!proyectos.length) {
      return fail('FORBIDDEN', 'Proyecto no disponible.');
    }
  }
  if (becarioId) {
    if (rol === 'BECARIO') {
      const propio = await db.becario.findUnique({
        where: { usuarioId: actor.id },
        select: { id: true },
      });
      if (propio?.id !== becarioId) {
        return fail('FORBIDDEN', 'No autorizado.');
      }
    }
    const vinculados = await db.proyectoMiembro.findMany({
      where: {
        becarioId,
        activo: true,
        proyectoId: { in: proyectos.map((p) => p.id) },
      },
      select: { proyectoId: true },
    });
    const ids = new Set(vinculados.map((m) => m.proyectoId));
    proyectos = proyectos.filter((p) => ids.has(p.id));
  }

  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Proyectos');
  hoja.columns = [
    { header: 'Proyecto', key: 'nombre', width: 35 },
    { header: 'Estado', key: 'estado', width: 20 },
    { header: 'Periodo', key: 'periodo', width: 14 },
    { header: 'Progreso (%)', key: 'progreso', width: 16 },
    { header: 'En revisión', key: 'revision', width: 14 },
    { header: 'Rechazadas', key: 'rechazadas', width: 14 },
    { header: 'Archivado', key: 'archivado', width: 12 },
  ];
  hoja.getRow(1).font = { bold: true };
  for (const p of proyectos) {
    hoja.addRow({
      nombre: textoExcelSeguro(p.nombre),
      estado: p.estado,
      periodo: textoExcelSeguro(p.periodo ?? ''),
      progreso: p.progresoOficial,
      revision: p.enRevision,
      rechazadas: p.rechazadas,
      archivado: p.archivado ? 'Sí' : 'No',
    });
  }

  const contenido = await libro.xlsx.writeBuffer();
  return ok({ buffer: contenido as ArrayBuffer, filename: 'proyectos.xlsx' });
}

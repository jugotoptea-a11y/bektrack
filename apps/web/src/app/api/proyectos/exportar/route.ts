import ExcelJS from 'exceljs';
import { db } from '@/lib/db';
import { CABECERAS_DESCARGA_PRIVADA, requireApiUser } from '@/lib/api-guards';
import { textoExcelSeguro } from '@/lib/excel-seguro';
import { resolverPeriodoConsulta } from '@/lib/periodo';
import { listarProyectos } from '@/modules/proyectos/queries';

export async function GET(req: Request) {
  const authRes = await requireApiUser(['ADMIN', 'BECARIO']);
  if (!authRes.ok) return authRes.response;
  const user = authRes.usuario;
  const rol = user.rol as 'ADMIN' | 'BECARIO';
  const params = new URL(req.url).searchParams;
  const proyectoId = params.get('proyectoId');
  const becarioId = params.get('becarioId');
  const codigoPeriodo = params.get('periodo')?.trim() || undefined;
  const periodoId = proyectoId
    ? undefined
    : (await resolverPeriodoConsulta(rol, codigoPeriodo)).seleccionado?.id ?? null;
  let proyectos = await listarProyectos(rol, user.id, periodoId);
  if (proyectoId) {
    proyectos = proyectos.filter((p) => p.id === proyectoId);
    if (!proyectos.length) return Response.json({ error: 'Proyecto no disponible' }, { status: 403, headers: CABECERAS_DESCARGA_PRIVADA });
  }
  if (becarioId) {
    if (user.rol === 'BECARIO') {
      const propio = await db.becario.findUnique({ where: { usuarioId: user.id }, select: { id: true } });
      if (propio?.id !== becarioId) return Response.json({ error: 'No autorizado' }, { status: 403, headers: CABECERAS_DESCARGA_PRIVADA });
    }
    const vinculados = await db.proyectoMiembro.findMany({
      where: { becarioId, activo: true, proyectoId: { in: proyectos.map((p) => p.id) } },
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
  for (const p of proyectos) hoja.addRow({
    nombre: textoExcelSeguro(p.nombre), estado: p.estado, periodo: textoExcelSeguro(p.periodo ?? ''),
    progreso: p.progresoOficial, revision: p.enRevision, rechazadas: p.rechazadas, archivado: p.archivado ? 'Sí' : 'No',
  });
  const contenido = await libro.xlsx.writeBuffer();
  return new Response(contenido as ArrayBuffer, { headers: {
    ...CABECERAS_DESCARGA_PRIVADA,
    'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'Content-Disposition': 'attachment; filename="proyectos.xlsx"',
  } });
}

import ExcelJS from 'exceljs';
import { auth } from '@/auth';
import { db } from '@/lib/db';
import { obtenerEstadoUsuario } from '@/lib/estado-usuario';
import { CABECERAS_DESCARGA_PRIVADA, textoExcelSeguro } from '@/lib/excel-seguro';
import { listarProyectos } from '@/modules/proyectos/queries';

export async function GET(req: Request) {
  const session = await auth();
  if (!session?.user) return Response.json({ error: 'No autenticado' }, { status: 401, headers: CABECERAS_DESCARGA_PRIVADA });
  const user = session.user;
  const estado = await obtenerEstadoUsuario(user.id);
  if (!estado.activo || (user.rol !== 'ADMIN' && user.rol !== 'BECARIO')) {
    return Response.json({ error: 'No autorizado' }, { status: 403, headers: CABECERAS_DESCARGA_PRIVADA });
  }
  const params = new URL(req.url).searchParams;
  const proyectoId = params.get('proyectoId');
  const becarioId = params.get('becarioId');
  let proyectos = await listarProyectos(user.rol, user.id);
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

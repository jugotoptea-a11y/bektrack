import { NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireMobileUser } from '@/lib/mobile-auth';
import { resumenHoras } from '@/modules/horas/queries';
import { solicitudesAsignadasBecario } from '@/modules/solicitudes-staff/becario';

export async function GET(request: Request) {
  const authResult = await requireMobileUser(request);
  if (!authResult.ok) return authResult.response;

  const { user } = authResult;
  if (user.rol !== 'BECARIO') {
    return NextResponse.json(
      { error: 'Este endpoint está disponible únicamente para cuentas de becarios.' },
      { status: 403 },
    );
  }

  const becario = await db.becario.findUnique({
    where: { usuarioId: user.id },
    select: {
      id: true,
      documento: true,
      promocion: true,
      programa: true,
      semestre: true,
      telefono: true,
      horasRequeridas: true,
      servicioPeriodoLectivo: true,
    },
  });

  if (!becario) {
    return NextResponse.json(
      { error: 'No se encontró la ficha de becario asociada a tu cuenta.' },
      { status: 404 },
    );
  }

  const [resumen, pendientesAgg, turnosStaff, eventosStaff] = await Promise.all([
    resumenHoras(becario.id),
    db.registroHoras.aggregate({
      where: { becarioId: becario.id, estado: 'PENDIENTE' },
      _sum: { horas: true },
    }),
    solicitudesAsignadasBecario(user.id),
    db.asignacionStaff.findMany({
      where: { becarioId: becario.id },
      orderBy: { evento: { fecha: 'desc' } },
      take: 20,
      select: {
        id: true,
        funcion: true,
        horas: true,
        evento: { select: { id: true, nombre: true, fecha: true, lugar: true } },
      },
    }),
  ]);

  return NextResponse.json({
    perfil: {
      id: becario.id,
      nombre: user.name,
      email: user.email,
      documento: becario.documento,
      promocion: becario.promocion,
      programa: becario.programa,
      semestre: becario.semestre,
      telefono: becario.telefono,
      servicioPeriodoLectivo: becario.servicioPeriodoLectivo,
    },
    horas: {
      horasRegistro: resumen.horasRegistro,
      cantidadStaff: resumen.cantidadStaff,
      horasPendientes: Number(pendientesAgg._sum.horas ?? 0),
      total: resumen.total,
      requeridas: resumen.requeridas,
      porcentaje: resumen.porcentaje,
    },
    turnosStaff,
    eventosStaff: eventosStaff.map((a) => ({
      id: a.id,
      funcion: a.funcion,
      horas: Number(a.horas),
      evento: {
        id: a.evento.id,
        nombre: a.evento.nombre,
        fecha: a.evento.fecha.toISOString(),
        lugar: a.evento.lugar,
      },
    })),
  });
}

import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

/**
 * Script idempotente (Opción A recomendada) para preparar una rama Neon aislada
 * de revisión de Google Play y Apple App Store con las 3 cuentas demo y fixtures mínimos:
 * - ADMIN: login "admin" (preserva el índice único parcial "Usuario_admin_activo")
 * - BECARIO: review.becario@becatrack.cuc.edu.co
 * - DEPENDENCIA: review.dependencia@becatrack.cuc.edu.co
 *
 * IMPORTANTE: Ejecutar ÚNICAMENTE contra una rama/entorno Neon aislado de revisión,
 * nunca contra la base de datos de producción.
 *
 * Uso manual (NO ejecutar automáticamente):
 *   STORE_REVIEW_PASSWORD="tu-clave-temporal-segura" pnpm --filter @becatrack/web exec tsx --env-file=.env prisma/seed-store-review.ts
 */
const prisma = new PrismaClient();

const ETAPAS_PLANTILLA = [
  'Planificación',
  'Ejecución',
  'Seguimiento',
  'Cierre',
];

function sumarDias(base: Date, dias: number): Date {
  return new Date(base.getTime() + dias * 24 * 60 * 60 * 1000);
}

async function main() {
  const reviewPassword = process.env.STORE_REVIEW_PASSWORD?.trim();
  if (!reviewPassword || reviewPassword.length < 10) {
    throw new Error(
      'Define STORE_REVIEW_PASSWORD (mínimo 10 caracteres) para ejecutar seed-store-review.ts.',
    );
  }

  const passwordHash = await bcrypt.hash(reviewPassword, 10);
  const ahora = new Date();

  // 1. Periodo académico operativo: preserva un periodo activo existente o activa 2026-2.
  const periodoActivoExistente = await prisma.periodoAcademico.findFirst({
    where: { activo: true },
  });
  const periodoDemo = await prisma.periodoAcademico.upsert({
    where: { codigo: '2026-2' },
    update: periodoActivoExistente
      ? {}
      : {
          activo: true,
          visibleAdmin: true,
          visibleBecario: true,
          visibleDependencia: true,
        },
    create: {
      codigo: '2026-2',
      nombre: 'Segundo semestre 2026 (Demo Tiendas)',
      activo: !periodoActivoExistente,
      visibleAdmin: true,
      visibleBecario: true,
      visibleDependencia: true,
    },
  });
  const periodoOperativo = periodoActivoExistente ?? periodoDemo;

  // 2. Cuenta ADMIN única (login: "admin" vía acceso.ts, preservando "Usuario_admin_activo").
  const adminExistente = await prisma.usuario.findFirst({
    where: { rol: 'ADMIN' },
    orderBy: [{ activo: 'desc' }, { creadoEn: 'asc' }],
  });
  const admin = adminExistente
    ? await prisma.usuario.update({
        where: { id: adminExistente.id },
        data: { passwordHash, activo: true, debeCambiarClave: false },
      })
    : await prisma.usuario.create({
        data: {
          nombre: 'Directiva OP-A (Demo Tiendas)',
          email: null,
          passwordHash,
          rol: 'ADMIN',
          activo: true,
          debeCambiarClave: false,
        },
      });

  // 3. Cuenta BECARIO demo.
  const usuarioBecario = await prisma.usuario.upsert({
    where: { email: 'review.becario@becatrack.cuc.edu.co' },
    update: { passwordHash, activo: true, debeCambiarClave: false },
    create: {
      nombre: 'Camila Demo Becaria',
      email: 'review.becario@becatrack.cuc.edu.co',
      passwordHash,
      rol: 'BECARIO',
      activo: true,
      debeCambiarClave: false,
    },
  });

  const becario = await prisma.becario.upsert({
    where: { usuarioId: usuarioBecario.id },
    update: {
      programa: 'Ingeniería de Sistemas',
      promocion: '2026',
      semestre: 5,
      municipio: 'Barranquilla',
      horasRequeridas: 100,
    },
    create: {
      usuarioId: usuarioBecario.id,
      documento: '9990001112',
      promocion: '2026',
      programa: 'Ingeniería de Sistemas',
      semestre: 5,
      municipio: 'Barranquilla',
      nivelIngles: 'B2',
      horasRequeridas: 100,
    },
  });

  // 4. Cuenta DEPENDENCIA demo + asignación activa.
  const usuarioDep = await prisma.usuario.upsert({
    where: { email: 'review.dependencia@becatrack.cuc.edu.co' },
    update: { passwordHash, activo: true, debeCambiarClave: false },
    create: {
      nombre: 'Bienestar Demo CUC',
      email: 'review.dependencia@becatrack.cuc.edu.co',
      passwordHash,
      rol: 'DEPENDENCIA',
      activo: true,
      debeCambiarClave: false,
    },
  });

  const dependencia = await prisma.dependencia.upsert({
    where: { email: 'review.dependencia@becatrack.cuc.edu.co' },
    update: {
      activa: true,
      usuarioId: usuarioDep.id,
      responsable: 'Coordinación Bienestar Demo',
    },
    create: {
      nombre: 'Bienestar Universitario (Demo)',
      responsable: 'Coordinación Bienestar Demo',
      email: 'review.dependencia@becatrack.cuc.edu.co',
      activa: true,
      esInstitucional: false,
      usuarioId: usuarioDep.id,
    },
  });

  const asignacionExistente = await prisma.asignacionDependencia.findFirst({
    where: { becarioId: becario.id, fechaFin: null },
  });
  if (!asignacionExistente) {
    await prisma.asignacionDependencia.create({
      data: {
        becarioId: becario.id,
        dependenciaId: dependencia.id,
        periodoId: periodoOperativo.id,
        fechaInicio: sumarDias(ahora, -20),
      },
    });
  }

  // 5. Fixtures demo idempotentes para los 3 roles (Evento, SolicitudStaff, RegistroHoras, Proyecto).
  const nombreEventoDemo = 'Reunión General de Becarios (Demo Tiendas)';
  let eventoDemo = await prisma.evento.findFirst({
    where: { nombre: nombreEventoDemo, periodoId: periodoOperativo.id },
  });
  if (!eventoDemo) {
    eventoDemo = await prisma.evento.create({
      data: {
        nombre: nombreEventoDemo,
        fecha: sumarDias(ahora, 7),
        horaInicio: '10:00 AM',
        horaFin: '11:30 AM',
        lugar: 'Auditorio Principal CUC',
        notas: 'Sesión informativa de seguimiento del semestre.',
        cupos: 50,
        estado: 'ACTIVA',
        criterioConvocatoria: 'Manual',
        periodoId: periodoOperativo.id,
      },
    });
  }
  await prisma.eventoConvocado.upsert({
    where: {
      eventoId_becarioId: {
        eventoId: eventoDemo.id,
        becarioId: becario.id,
      },
    },
    update: {},
    create: {
      eventoId: eventoDemo.id,
      becarioId: becario.id,
    },
  });

  const nombreStaffDemo = 'Feria Institucional CUC (Demo Tiendas)';
  let solicitudDemo = await prisma.solicitudStaff.findFirst({
    where: {
      nombreEvento: nombreStaffDemo,
      dependenciaId: dependencia.id,
      periodoId: periodoOperativo.id,
    },
    include: { jornadas: { orderBy: { orden: 'asc' } } },
  });
  if (!solicitudDemo) {
    const fechaStaff = sumarDias(ahora, 10);
    solicitudDemo = await prisma.solicitudStaff.create({
      data: {
        dependenciaId: dependencia.id,
        periodoId: periodoOperativo.id,
        nombreEvento: nombreStaffDemo,
        fecha: fechaStaff,
        horaInicio: '08:00 AM',
        horaFin: '12:00 PM',
        cantidadRequerida: 2,
        descripcion: 'Apoyo logístico y orientación a visitantes en la feria universitaria.',
        estado: 'APROBADA',
        observacionAdmin: 'Asignación aprobada para revisión de tiendas.',
        jornadas: {
          create: [
            {
              orden: 1,
              fecha: fechaStaff,
              horaInicio: '08:00 AM',
              horaFin: '12:00 PM',
              cantidadRequerida: 2,
            },
          ],
        },
      },
      include: { jornadas: { orderBy: { orden: 'asc' } } },
    });
  }
  const primeraJornada = solicitudDemo.jornadas[0];
  if (primeraJornada) {
    const asignadoStaff = await prisma.solicitudStaffBecario.findFirst({
      where: {
        solicitudId: solicitudDemo.id,
        jornadaId: primeraJornada.id,
        becarioId: becario.id,
      },
    });
    if (!asignadoStaff) {
      await prisma.solicitudStaffBecario.create({
        data: {
          solicitudId: solicitudDemo.id,
          jornadaId: primeraJornada.id,
          becarioId: becario.id,
        },
      });
    }
  }

  const actividadHorasDemo =
    'Apoyo en orientación académica y logística de bienvenida (Demo Tiendas)';
  const registroExistente = await prisma.registroHoras.findFirst({
    where: {
      becarioId: becario.id,
      dependenciaId: dependencia.id,
      periodoId: periodoOperativo.id,
      actividad: actividadHorasDemo,
    },
  });
  if (!registroExistente) {
    await prisma.registroHoras.create({
      data: {
        becarioId: becario.id,
        dependenciaId: dependencia.id,
        periodoId: periodoOperativo.id,
        fecha: sumarDias(ahora, -2),
        horas: 12.0,
        actividad: actividadHorasDemo,
        responsable: dependencia.responsable,
        calificacion: 5,
        comentario: 'Excelente disposición y puntualidad en la jornada.',
        estado: 'APROBADO',
      },
    });
  }

  const nombreProyectoDemo = 'Proyecto de Impacto Comunitario (Demo Tiendas)';
  let proyectoDemo = await prisma.proyecto.findFirst({
    where: { nombre: nombreProyectoDemo, periodoId: periodoOperativo.id },
    include: { etapas: { orderBy: { orden: 'asc' } } },
  });
  if (!proyectoDemo) {
    proyectoDemo = await prisma.proyecto.create({
      data: {
        periodoId: periodoOperativo.id,
        nombre: nombreProyectoDemo,
        estado: 'EN_EJECUCION',
        fechaInicio: sumarDias(ahora, -15),
        fechaFin: sumarDias(ahora, 45),
        objetivo: 'Acompañar jornadas de tutoría estudiantil en programas de primer año.',
        alcance: 'Estudiantes beneficiarios de Opción Atlántico en campus CUC.',
        observaciones: 'Proyecto demo para validación de flujos en tiendas.',
        etapas: {
          create: ETAPAS_PLANTILLA.map((titulo, idx) => ({
            orden: idx + 1,
            titulo,
            fechaLimite: sumarDias(ahora, (idx + 1) * 10),
            estado: idx === 0 ? 'APROBADO' : 'PENDIENTE',
          })),
        },
      },
      include: { etapas: { orderBy: { orden: 'asc' } } },
    });
  }

  const miembroProyecto = await prisma.proyectoMiembro.findFirst({
    where: { proyectoId: proyectoDemo.id, becarioId: becario.id, activo: true },
  });
  if (!miembroProyecto) {
    await prisma.proyectoMiembro.create({
      data: {
        proyectoId: proyectoDemo.id,
        becarioId: becario.id,
        rol: 'LIDER',
        activo: true,
      },
    });
  }

  const tituloTareaDemo = 'Consolidar cronograma de actividades (Demo Tiendas)';
  const tareaProyecto = await prisma.proyectoTarea.findFirst({
    where: {
      proyectoId: proyectoDemo.id,
      asignadoAId: becario.id,
      titulo: tituloTareaDemo,
    },
  });
  if (!tareaProyecto) {
    await prisma.proyectoTarea.create({
      data: {
        proyectoId: proyectoDemo.id,
        etapaId: proyectoDemo.etapas[1]?.id ?? proyectoDemo.etapas[0]?.id ?? null,
        asignadoAId: becario.id,
        titulo: tituloTareaDemo,
        descripcion: 'Definir fechas de sesiones y responsables del equipo.',
        fechaLimite: sumarDias(ahora, 14),
        estado: 'PENDIENTE',
      },
    });
  }

  console.log('Cuentas y fixtures demo de revisión listos:', {
    periodoActivo: periodoOperativo.codigo,
    adminLogin: 'admin',
    adminId: admin.id,
    becario: usuarioBecario.email,
    dependencia: dependencia.email,
    eventoId: eventoDemo.id,
    solicitudStaffId: solicitudDemo.id,
    proyectoId: proyectoDemo.id,
  });
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

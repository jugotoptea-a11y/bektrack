import bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';

/**
 * Script idempotente para crear 3 cuentas demo (ADMIN, BECARIO, DEPENDENCIA)
 * destinadas exclusivamente a los equipos de revisión de Google Play y Apple App Store.
 *
 * Uso manual (NO ejecutar automáticamente):
 *   STORE_REVIEW_PASSWORD="tu-clave-temporal-segura" pnpm --filter @becatrack/web exec tsx --env-file=.env prisma/seed-store-review.ts
 */
const prisma = new PrismaClient();

async function main() {
  const reviewPassword = process.env.STORE_REVIEW_PASSWORD?.trim();
  if (!reviewPassword || reviewPassword.length < 10) {
    throw new Error(
      'Define STORE_REVIEW_PASSWORD (mínimo 10 caracteres) para ejecutar seed-store-review.ts.',
    );
  }

  const passwordHash = await bcrypt.hash(reviewPassword, 10);

  const periodo = await prisma.periodoAcademico.upsert({
    where: { codigo: '2026-2' },
    update: {},
    create: {
      codigo: '2026-2',
      nombre: 'Segundo semestre 2026 (Demo Tiendas)',
      activo: false,
      visibleAdmin: true,
      visibleBecario: true,
      visibleDependencia: true,
    },
  });

  const admin = await prisma.usuario.upsert({
    where: { email: 'review.admin@becatrack.cuc.edu.co' },
    update: { passwordHash, activo: true, debeCambiarClave: false },
    create: {
      nombre: 'Revisor Directiva OP-A',
      email: 'review.admin@becatrack.cuc.edu.co',
      passwordHash,
      rol: 'ADMIN',
      activo: true,
      debeCambiarClave: false,
    },
  });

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
        periodoId: periodo.id,
        fechaInicio: new Date(),
      },
    });
  }

  console.log('Cuentas demo de revisión listas:', {
    periodo: periodo.codigo,
    admin: admin.email,
    becario: usuarioBecario.email,
    dependencia: dependencia.email,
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

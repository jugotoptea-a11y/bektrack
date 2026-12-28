CREATE TYPE "EstadoProyecto" AS ENUM ('NO_INICIADO', 'EN_PLANIFICACION', 'EN_EJECUCION', 'PAUSADO', 'FINALIZADO', 'CANCELADO');

CREATE TYPE "RolProyecto" AS ENUM ('LIDER', 'COLIDER', 'EQUIPO_TRABAJO');

CREATE TYPE "EstadoEtapa" AS ENUM ('PENDIENTE', 'CARGADO', 'EN_REVISION', 'APROBADO', 'RECHAZADO');

CREATE TABLE "Proyecto" (
    "id" TEXT NOT NULL,
    "periodoId" TEXT,
    "nombre" TEXT NOT NULL,
    "estado" "EstadoProyecto" NOT NULL DEFAULT 'NO_INICIADO',
    "fechaInicio" TIMESTAMP(3) NOT NULL,
    "fechaFin" TIMESTAMP(3) NOT NULL,
    "objetivo" TEXT NOT NULL,
    "alcance" TEXT NOT NULL,
    "observaciones" TEXT,
    "archivado" BOOLEAN NOT NULL DEFAULT false,
    "justificacionCierre" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Proyecto_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProyectoMiembro" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "becarioId" TEXT NOT NULL,
    "rol" "RolProyecto" NOT NULL,
    "fechaVinculacion" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fechaDesvinculacion" TIMESTAMP(3),
    "activo" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ProyectoMiembro_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProyectoEtapa" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 1,
    "titulo" TEXT NOT NULL,
    "fechaLimite" TIMESTAMP(3),
    "estado" "EstadoEtapa" NOT NULL DEFAULT 'PENDIENTE',
    "observacionAdmin" TEXT,
    "revisadoPorId" TEXT,
    "revisadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProyectoEtapa_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ProyectoArchivo" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "etapaId" TEXT,
    "nombre" TEXT NOT NULL,
    "mime" TEXT,
    "tamano" INTEGER,
    "storageKey" TEXT,
    "urlExterna" TEXT,
    "subidoPorId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProyectoArchivo_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Proyecto_periodoId_idx" ON "Proyecto"("periodoId");

CREATE INDEX "Proyecto_estado_archivado_idx" ON "Proyecto"("estado", "archivado");

CREATE INDEX "ProyectoMiembro_proyectoId_idx" ON "ProyectoMiembro"("proyectoId");

CREATE INDEX "ProyectoMiembro_becarioId_idx" ON "ProyectoMiembro"("becarioId");

-- Índice único parcial: permite re-vincular a un becario (historial) sin duplicar miembros activos.
CREATE UNIQUE INDEX "ProyectoMiembro_proyectoId_becarioId_activo_key" ON "ProyectoMiembro"("proyectoId", "becarioId") WHERE "activo" = true;

CREATE INDEX "ProyectoEtapa_proyectoId_orden_idx" ON "ProyectoEtapa"("proyectoId", "orden");

CREATE INDEX "ProyectoArchivo_proyectoId_idx" ON "ProyectoArchivo"("proyectoId");

CREATE INDEX "ProyectoArchivo_etapaId_idx" ON "ProyectoArchivo"("etapaId");

ALTER TABLE "Proyecto" ADD CONSTRAINT "Proyecto_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ProyectoMiembro" ADD CONSTRAINT "ProyectoMiembro_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProyectoMiembro" ADD CONSTRAINT "ProyectoMiembro_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProyectoEtapa" ADD CONSTRAINT "ProyectoEtapa_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProyectoArchivo" ADD CONSTRAINT "ProyectoArchivo_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProyectoArchivo" ADD CONSTRAINT "ProyectoArchivo_etapaId_fkey" FOREIGN KEY ("etapaId") REFERENCES "ProyectoEtapa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProyectoArchivo" ADD CONSTRAINT "ProyectoArchivo_subidoPorId_fkey" FOREIGN KEY ("subidoPorId") REFERENCES "Usuario"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

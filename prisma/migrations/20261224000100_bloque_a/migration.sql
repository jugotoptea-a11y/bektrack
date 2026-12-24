CREATE TYPE "EstadoSolicitudStaff" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');

CREATE TYPE "EstadoEvento" AS ENUM ('ACTIVA', 'CANCELADA');

-- Extend existing tables from the last versioned schema.
ALTER TABLE "Usuario" ADD COLUMN "motivoDesactivacion" TEXT, ADD COLUMN "desactivadoEn" TIMESTAMP(3), ADD COLUMN "expoPushToken" TEXT;
ALTER TABLE "Becario" ADD COLUMN "promocion" TEXT, ADD COLUMN "municipio" TEXT, ADD COLUMN "nivelIngles" TEXT, ADD COLUMN "servicioPeriodoLectivo" TEXT NOT NULL DEFAULT 'En curso';
ALTER TABLE "Dependencia" ADD COLUMN "esInstitucional" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "RegistroHoras" ADD COLUMN "diasSemana" TEXT, ADD COLUMN "responsable" TEXT, ADD COLUMN "calificacion" INTEGER, ADD COLUMN "comentario" TEXT, ALTER COLUMN "estado" SET DEFAULT 'APROBADO';
ALTER TABLE "Evento" ADD COLUMN "horaInicio" TEXT NOT NULL DEFAULT '', ADD COLUMN "horaFin" TEXT NOT NULL DEFAULT '', ADD COLUMN "notas" TEXT, ADD COLUMN "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, ALTER COLUMN "fecha" SET DEFAULT CURRENT_TIMESTAMP, ALTER COLUMN "lugar" SET DEFAULT '', ALTER COLUMN "cupos" SET DEFAULT 0;
-- EstadoEvento is created before the following statements.
ALTER TABLE "Evento" ADD COLUMN "estado" "EstadoEvento" NOT NULL DEFAULT 'ACTIVA', ADD COLUMN "criterioConvocatoria" TEXT;
-- Preserve legacy QR attendance when consolidating Reunion into Evento.
INSERT INTO "Evento" ("id","nombre","fecha","lugar","cupos","creadoEn")
SELECT "id","nombre","fecha",'',0,"creadoEn" FROM "Reunion";
ALTER TABLE "Escaneo" DROP CONSTRAINT "Escaneo_reunionId_fkey";
DROP INDEX "Escaneo_reunionId_becarioId_tipo_key";
ALTER TABLE "Escaneo" RENAME COLUMN "reunionId" TO "eventoId";
DROP TABLE "Reunion";
-- Preserve historical task assignments while allowing new unassigned tasks.
ALTER TABLE "Tarea" ALTER COLUMN "becarioId" DROP NOT NULL;
ALTER TABLE "Becario" DROP CONSTRAINT "Becario_usuarioId_fkey";
ALTER TABLE "Becario" ADD CONSTRAINT "Becario_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RegistroHoras" DROP CONSTRAINT "RegistroHoras_becarioId_fkey";
ALTER TABLE "RegistroHoras" ADD CONSTRAINT "RegistroHoras_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AsignacionStaff" DROP CONSTRAINT "AsignacionStaff_becarioId_fkey";
ALTER TABLE "AsignacionStaff" ADD CONSTRAINT "AsignacionStaff_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;


CREATE TABLE "PromedioAcademico" (
    "id" TEXT NOT NULL,
    "becarioId" TEXT NOT NULL,
    "periodo" TEXT NOT NULL,
    "corte" TEXT NOT NULL DEFAULT 'FINAL',
    "promedio" DECIMAL(3,2) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PromedioAcademico_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AsignacionDependencia" (
    "id" TEXT NOT NULL,
    "dependenciaId" TEXT NOT NULL,
    "becarioId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AsignacionDependencia_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SolicitudStaff" (
    "id" TEXT NOT NULL,
    "dependenciaId" TEXT NOT NULL,
    "periodoId" TEXT,
    "nombreEvento" TEXT NOT NULL,
    "fecha" TIMESTAMP(3) NOT NULL,
    "horaInicio" TEXT NOT NULL,
    "horaFin" TEXT NOT NULL,
    "cantidadRequerida" INTEGER NOT NULL,
    "descripcion" TEXT NOT NULL,
    "estado" "EstadoSolicitudStaff" NOT NULL DEFAULT 'PENDIENTE',
    "observacionAdmin" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SolicitudStaff_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SolicitudStaffJornada" (
    "id" TEXT NOT NULL,
    "solicitudId" TEXT NOT NULL,
    "orden" INTEGER NOT NULL DEFAULT 1,
    "fecha" TIMESTAMP(3) NOT NULL,
    "horaInicio" TEXT NOT NULL,
    "horaFin" TEXT NOT NULL,
    "cantidadRequerida" INTEGER NOT NULL,

    CONSTRAINT "SolicitudStaffJornada_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "SolicitudStaffBecario" (
    "id" TEXT NOT NULL,
    "solicitudId" TEXT NOT NULL,
    "jornadaId" TEXT,
    "becarioId" TEXT NOT NULL,
    "calificacion" INTEGER,
    "observacion" TEXT,
    "evaluadoEn" TIMESTAMP(3),

    CONSTRAINT "SolicitudStaffBecario_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EventoConvocado" (
    "id" TEXT NOT NULL,
    "eventoId" TEXT NOT NULL,
    "becarioId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EventoConvocado_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "Usuario_rol_activo_idx" ON "Usuario"("rol", "activo");

CREATE INDEX "PromedioAcademico_becarioId_periodo_idx" ON "PromedioAcademico"("becarioId", "periodo");

CREATE UNIQUE INDEX "PromedioAcademico_becarioId_periodo_corte_key" ON "PromedioAcademico"("becarioId", "periodo", "corte");

CREATE INDEX "Seguimiento_becarioId_fecha_idx" ON "Seguimiento"("becarioId", "fecha" DESC);

CREATE INDEX "Dependencia_activa_idx" ON "Dependencia"("activa");

CREATE INDEX "Dependencia_email_idx" ON "Dependencia"("email");

CREATE INDEX "AsignacionDependencia_dependenciaId_idx" ON "AsignacionDependencia"("dependenciaId");

CREATE INDEX "AsignacionDependencia_becarioId_idx" ON "AsignacionDependencia"("becarioId");

CREATE UNIQUE INDEX "AsignacionDependencia_dependenciaId_becarioId_key" ON "AsignacionDependencia"("dependenciaId", "becarioId");

CREATE INDEX "SolicitudStaff_dependenciaId_idx" ON "SolicitudStaff"("dependenciaId");

CREATE INDEX "SolicitudStaff_estado_fecha_idx" ON "SolicitudStaff"("estado", "fecha");

CREATE INDEX "SolicitudStaffJornada_solicitudId_orden_idx" ON "SolicitudStaffJornada"("solicitudId", "orden");

CREATE INDEX "SolicitudStaffBecario_jornadaId_idx" ON "SolicitudStaffBecario"("jornadaId");

CREATE INDEX "SolicitudStaffBecario_becarioId_idx" ON "SolicitudStaffBecario"("becarioId");

CREATE UNIQUE INDEX "SolicitudStaffBecario_solicitudId_jornadaId_becarioId_key" ON "SolicitudStaffBecario"("solicitudId", "jornadaId", "becarioId");

CREATE INDEX "RegistroHoras_becarioId_estado_idx" ON "RegistroHoras"("becarioId", "estado");

CREATE INDEX "RegistroHoras_creadoEn_idx" ON "RegistroHoras"("creadoEn" DESC);

CREATE INDEX "Evento_fecha_idx" ON "Evento"("fecha" DESC);

CREATE INDEX "Evento_estado_fecha_idx" ON "Evento"("estado", "fecha");

CREATE INDEX "EventoConvocado_becarioId_idx" ON "EventoConvocado"("becarioId");

CREATE INDEX "EventoConvocado_eventoId_idx" ON "EventoConvocado"("eventoId");

CREATE UNIQUE INDEX "EventoConvocado_eventoId_becarioId_key" ON "EventoConvocado"("eventoId", "becarioId");

CREATE INDEX "AsignacionStaff_becarioId_idx" ON "AsignacionStaff"("becarioId");

CREATE INDEX "Tarea_fechaLimite_idx" ON "Tarea"("fechaLimite");

CREATE UNIQUE INDEX "Escaneo_eventoId_becarioId_tipo_key" ON "Escaneo"("eventoId", "becarioId", "tipo");

ALTER TABLE "PromedioAcademico" ADD CONSTRAINT "PromedioAcademico_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AsignacionDependencia" ADD CONSTRAINT "AsignacionDependencia_dependenciaId_fkey" FOREIGN KEY ("dependenciaId") REFERENCES "Dependencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "AsignacionDependencia" ADD CONSTRAINT "AsignacionDependencia_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolicitudStaff" ADD CONSTRAINT "SolicitudStaff_dependenciaId_fkey" FOREIGN KEY ("dependenciaId") REFERENCES "Dependencia"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolicitudStaffJornada" ADD CONSTRAINT "SolicitudStaffJornada_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "SolicitudStaff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolicitudStaffBecario" ADD CONSTRAINT "SolicitudStaffBecario_solicitudId_fkey" FOREIGN KEY ("solicitudId") REFERENCES "SolicitudStaff"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolicitudStaffBecario" ADD CONSTRAINT "SolicitudStaffBecario_jornadaId_fkey" FOREIGN KEY ("jornadaId") REFERENCES "SolicitudStaffJornada"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "SolicitudStaffBecario" ADD CONSTRAINT "SolicitudStaffBecario_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EventoConvocado" ADD CONSTRAINT "EventoConvocado_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "EventoConvocado" ADD CONSTRAINT "EventoConvocado_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Escaneo" ADD CONSTRAINT "Escaneo_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

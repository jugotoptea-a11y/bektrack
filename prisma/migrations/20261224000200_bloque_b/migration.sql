CREATE TYPE "EstadoExcusa" AS ENUM ('PENDIENTE', 'APROBADA', 'RECHAZADA');

CREATE TYPE "EstadoLlamado" AS ENUM ('VIGENTE', 'ANULADO');

CREATE TYPE "EstadoActa" AS ENUM ('PENDIENTE', 'FIRMADA', 'ANULADA');

ALTER TABLE "Evento" ADD COLUMN "periodoId" TEXT;
ALTER TABLE "RegistroHoras" ADD COLUMN "periodoId" TEXT;
-- SolicitudStaff is created with periodoId in Bloque A.

CREATE TABLE "PeriodoAcademico" (
    "id" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "activo" BOOLEAN NOT NULL DEFAULT false,
    "visibleAdmin" BOOLEAN NOT NULL DEFAULT true,
    "visibleBecario" BOOLEAN NOT NULL DEFAULT true,
    "visibleDependencia" BOOLEAN NOT NULL DEFAULT true,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PeriodoAcademico_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Excusa" (
    "id" TEXT NOT NULL,
    "becarioId" TEXT NOT NULL,
    "periodoId" TEXT NOT NULL,
    "eventoId" TEXT,
    "jornadaStaffId" TEXT,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoExcusa" NOT NULL DEFAULT 'PENDIENTE',
    "observacionAdmin" TEXT,
    "soporteNombre" TEXT NOT NULL,
    "soporteMime" TEXT NOT NULL,
    "soporteTamano" INTEGER NOT NULL,
    "soporteStorageKey" TEXT NOT NULL,
    "revisadoPorId" TEXT,
    "revisadoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Excusa_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "LlamadoAtencion" (
    "id" TEXT NOT NULL,
    "becarioId" TEXT NOT NULL,
    "periodoId" TEXT NOT NULL,
    "eventoId" TEXT,
    "jornadaStaffId" TEXT,
    "motivo" TEXT NOT NULL,
    "estado" "EstadoLlamado" NOT NULL DEFAULT 'VIGENTE',
    "excusaId" TEXT,
    "motivoAnulacion" TEXT,
    "anuladoPorId" TEXT,
    "anuladoEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LlamadoAtencion_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "ActaCompromiso" (
    "id" TEXT NOT NULL,
    "becarioId" TEXT NOT NULL,
    "periodoId" TEXT NOT NULL,
    "numeroCiclo" INTEGER NOT NULL DEFAULT 1,
    "estado" "EstadoActa" NOT NULL DEFAULT 'PENDIENTE',
    "observaciones" TEXT,
    "motivoAnulacion" TEXT,
    "anuladaEn" TIMESTAMP(3),
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ActaCompromiso_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "PeriodoAcademico_codigo_key" ON "PeriodoAcademico"("codigo");

CREATE INDEX "PeriodoAcademico_activo_idx" ON "PeriodoAcademico"("activo");

CREATE INDEX "Evento_periodoId_idx" ON "Evento"("periodoId");

CREATE INDEX "Excusa_becarioId_periodoId_idx" ON "Excusa"("becarioId", "periodoId");

CREATE INDEX "Excusa_estado_idx" ON "Excusa"("estado");

CREATE INDEX "LlamadoAtencion_becarioId_periodoId_estado_idx" ON "LlamadoAtencion"("becarioId", "periodoId", "estado");

CREATE UNIQUE INDEX "LlamadoAtencion_becarioId_eventoId_key" ON "LlamadoAtencion"("becarioId", "eventoId");
CREATE UNIQUE INDEX "LlamadoAtencion_becarioId_jornadaStaffId_key" ON "LlamadoAtencion"("becarioId", "jornadaStaffId");

CREATE INDEX "ActaCompromiso_becarioId_periodoId_estado_idx" ON "ActaCompromiso"("becarioId", "periodoId", "estado");

CREATE UNIQUE INDEX "ActaCompromiso_becarioId_periodoId_numeroCiclo_key" ON "ActaCompromiso"("becarioId", "periodoId", "numeroCiclo");

ALTER TABLE "SolicitudStaff" ADD CONSTRAINT "SolicitudStaff_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RegistroHoras" ADD CONSTRAINT "RegistroHoras_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Evento" ADD CONSTRAINT "Evento_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Excusa" ADD CONSTRAINT "Excusa_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "Excusa" ADD CONSTRAINT "Excusa_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Excusa" ADD CONSTRAINT "Excusa_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "Excusa" ADD CONSTRAINT "Excusa_jornadaStaffId_fkey" FOREIGN KEY ("jornadaStaffId") REFERENCES "SolicitudStaffJornada"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LlamadoAtencion" ADD CONSTRAINT "LlamadoAtencion_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "LlamadoAtencion" ADD CONSTRAINT "LlamadoAtencion_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "LlamadoAtencion" ADD CONSTRAINT "LlamadoAtencion_eventoId_fkey" FOREIGN KEY ("eventoId") REFERENCES "Evento"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "LlamadoAtencion" ADD CONSTRAINT "LlamadoAtencion_jornadaStaffId_fkey" FOREIGN KEY ("jornadaStaffId") REFERENCES "SolicitudStaffJornada"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "ActaCompromiso" ADD CONSTRAINT "ActaCompromiso_becarioId_fkey" FOREIGN KEY ("becarioId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ActaCompromiso" ADD CONSTRAINT "ActaCompromiso_periodoId_fkey" FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

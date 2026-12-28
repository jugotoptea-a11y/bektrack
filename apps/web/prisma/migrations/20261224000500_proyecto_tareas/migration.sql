CREATE TABLE "ProyectoTarea" (
    "id" TEXT NOT NULL,
    "proyectoId" TEXT NOT NULL,
    "etapaId" TEXT,
    "asignadoAId" TEXT NOT NULL,
    "titulo" TEXT NOT NULL,
    "descripcion" TEXT,
    "fechaLimite" TIMESTAMP(3) NOT NULL,
    "estado" "EstadoTarea" NOT NULL DEFAULT 'PENDIENTE',
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProyectoTarea_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "ProyectoTarea_proyectoId_idx" ON "ProyectoTarea"("proyectoId");

CREATE INDEX "ProyectoTarea_asignadoAId_idx" ON "ProyectoTarea"("asignadoAId");

CREATE INDEX "ProyectoTarea_fechaLimite_idx" ON "ProyectoTarea"("fechaLimite");

ALTER TABLE "ProyectoTarea" ADD CONSTRAINT "ProyectoTarea_proyectoId_fkey" FOREIGN KEY ("proyectoId") REFERENCES "Proyecto"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProyectoTarea" ADD CONSTRAINT "ProyectoTarea_etapaId_fkey" FOREIGN KEY ("etapaId") REFERENCES "ProyectoEtapa"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "ProyectoTarea" ADD CONSTRAINT "ProyectoTarea_asignadoAId_fkey" FOREIGN KEY ("asignadoAId") REFERENCES "Becario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Cambios aditivos. Se conserva el índice parcial de asignaciones temporales.
CREATE TABLE "PlantillaActa" (
    "id" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "descripcion" TEXT,
    "cuerpoTexto" TEXT NOT NULL,
    "activa" BOOLEAN NOT NULL DEFAULT true,
    "creadoPorId" TEXT,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actualizadoEn" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "PlantillaActa_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "PlantillaActa_nombre_key" ON "PlantillaActa"("nombre");

ALTER TABLE "ActaCompromiso"
    ADD COLUMN "plantillaId" TEXT,
    ADD COLUMN "fechaGeneracion" TIMESTAMP(3),
    ADD COLUMN "emitidaEn" TIMESTAMP(3),
    ADD COLUMN "emitidaPorId" TEXT,
    ADD COLUMN "textoResueltoSnapshot" TEXT,
    ADD COLUMN "nombreSnapshot" TEXT,
    ADD COLUMN "llamadosSnapshot" JSONB,
    ADD COLUMN "revocadaEn" TIMESTAMP(3),
    ADD COLUMN "motivoRevocacion" TEXT;
ALTER TABLE "ActaCompromiso" ADD CONSTRAINT "ActaCompromiso_plantillaId_fkey"
    FOREIGN KEY ("plantillaId") REFERENCES "PlantillaActa"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "ActaLlamado" (
    "id" TEXT NOT NULL,
    "actaId" TEXT NOT NULL,
    "llamadoId" TEXT NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ActaLlamado_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ActaLlamado_actaId_llamadoId_key" ON "ActaLlamado"("actaId", "llamadoId");
CREATE INDEX "ActaLlamado_llamadoId_idx" ON "ActaLlamado"("llamadoId");
ALTER TABLE "ActaLlamado" ADD CONSTRAINT "ActaLlamado_actaId_fkey"
    FOREIGN KEY ("actaId") REFERENCES "ActaCompromiso"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "ActaLlamado" ADD CONSTRAINT "ActaLlamado_llamadoId_fkey"
    FOREIGN KEY ("llamadoId") REFERENCES "LlamadoAtencion"("id") ON DELETE CASCADE ON UPDATE CASCADE;

INSERT INTO "PlantillaActa" ("id", "nombre", "descripcion", "cuerpoTexto", "actualizadoEn") VALUES
('plantilla_base_inasistencia', 'Inasistencia reiterada', 'Compromiso por inasistencias a actividades obligatorias.',
'Barranquilla, {fecha_acta}.

Estimado(a) {nombre}
Promoción {promocion}
Documento {documento}
Universidad de la Costa, CUC.

Cordial saludo.

En la revisión de los requisitos de permanencia del Programa de Becas Opción Atlántico se identificaron inasistencias reiteradas a actividades obligatorias. El artículo 11, literal h, del reglamento establece el deber de asistir a las actividades definidas por el programa.

En su expediente reposan llamados de atención por inasistencia en las siguientes fechas
{fechas_llamados}

Por medio de esta acta, {nombre}, identificado(a) con documento {documento}, deja constancia de haber sido informado(a) del incumplimiento registrado y se compromete a cumplir con la asistencia a las actividades convocadas y los deberes establecidos en el Reglamento del Programa.', CURRENT_TIMESTAMP),
('plantilla_base_mixta', 'Mixta: inasistencia y otros motivos', 'Compromiso por llamados de distintos motivos.',
'Barranquilla, {fecha_acta}.

Estimado(a) {nombre}
Promoción {promocion}
Documento {documento}
Universidad de la Costa, CUC.

Cordial saludo.

Se han registrado llamados de atención en su expediente por los siguientes motivos
{motivos_llamados}

Fechas de los llamados
{fechas_llamados}

Por medio de esta acta, {nombre}, identificado(a) con documento {documento}, deja constancia de haber sido informado(a) de los incumplimientos registrados y se compromete a cumplir los deberes establecidos en el Reglamento del Programa de Becas Opción Atlántico.', CURRENT_TIMESTAMP)
ON CONFLICT ("nombre") DO NOTHING;

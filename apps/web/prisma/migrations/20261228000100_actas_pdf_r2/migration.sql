-- Fase 7: Retiro de PlantillaActa/snapshots, soporte de PDF privado en R2, visibilidad/firma en ActaCompromiso
-- y saneamiento de borradores excedentes (3 llamados vigentes = 1 acta).
-- NOTA: Se preserva el índice único parcial "AsignacionDependencia_becario_activa_key" (WHERE "fechaFin" IS NULL).

-- 1. Retirar FK, columnas de plantilla/snapshot y tabla PlantillaActa
ALTER TABLE "ActaCompromiso"
  DROP CONSTRAINT IF EXISTS "ActaCompromiso_plantillaId_fkey";

ALTER TABLE "ActaCompromiso"
  DROP COLUMN IF EXISTS "plantillaId",
  DROP COLUMN IF EXISTS "textoResueltoSnapshot",
  DROP COLUMN IF EXISTS "nombreSnapshot",
  DROP COLUMN IF EXISTS "llamadosSnapshot";

DROP TABLE IF EXISTS "PlantillaActa";

-- 2. Añadir columnas para PDF en R2, visibilidad y firma digital + índice compuesto
ALTER TABLE "ActaCompromiso"
  ADD COLUMN IF NOT EXISTS "visibleBecario" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "archivoNombre" TEXT,
  ADD COLUMN IF NOT EXISTS "archivoMime" TEXT,
  ADD COLUMN IF NOT EXISTS "archivoTamano" INTEGER,
  ADD COLUMN IF NOT EXISTS "archivoStorageKey" TEXT,
  ADD COLUMN IF NOT EXISTS "firmadaEn" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "firmadaPorId" TEXT;

CREATE INDEX IF NOT EXISTS "ActaCompromiso_becarioId_estado_revocadaEn_idx"
  ON "ActaCompromiso"("becarioId", "estado", "revocadaEn");

-- 3. Limpieza de actas v12 en estado PENDIENTE sin PDF cargado en R2 (vuelven a borrador limpio)
DELETE FROM "ActaLlamado"
WHERE "actaId" IN (
  SELECT "id"
  FROM "ActaCompromiso"
  WHERE "estado" = 'PENDIENTE'
    AND ("emitidaEn" IS NOT NULL OR "fechaGeneracion" IS NOT NULL)
    AND "archivoStorageKey" IS NULL
    AND "revocadaEn" IS NULL
);

UPDATE "ActaCompromiso"
SET
  "emitidaEn" = NULL,
  "fechaGeneracion" = NULL,
  "emitidaPorId" = NULL,
  "visibleBecario" = false,
  "actualizadoEn" = CURRENT_TIMESTAMP
WHERE "estado" = 'PENDIENTE'
  AND ("emitidaEn" IS NOT NULL OR "fechaGeneracion" IS NOT NULL)
  AND "archivoStorageKey" IS NULL
  AND "revocadaEn" IS NULL;

-- 4. Backfill de actas FIRMADA vigentes: visibles al becario y con fecha de firma registrada
UPDATE "ActaCompromiso"
SET
  "visibleBecario" = true,
  "firmadaEn" = COALESCE("firmadaEn", "actualizadoEn"),
  "actualizadoEn" = CURRENT_TIMESTAMP
WHERE "estado" = 'FIRMADA'
  AND "revocadaEn" IS NULL;

-- 5. Saneamiento CTE del Bug #1 (partición disjunta: actas emitidas/firmadas con vínculos + cupoLegacy de firmadas sin vínculos)
WITH llamados_libres AS (
  SELECT
    l."becarioId",
    l."periodoId",
    COUNT(*)::int AS libres
  FROM "LlamadoAtencion" l
  WHERE l."estado" = 'VIGENTE'
    AND NOT EXISTS (
      SELECT 1
      FROM "ActaLlamado" al
      JOIN "ActaCompromiso" ac ON ac."id" = al."actaId"
      WHERE al."llamadoId" = l."id"
        AND ac."estado" <> 'ANULADA'
        AND ac."revocadaEn" IS NULL
        AND (
          ac."estado" = 'FIRMADA'
          OR (ac."emitidaEn" IS NOT NULL AND ac."archivoStorageKey" IS NOT NULL)
        )
    )
  GROUP BY l."becarioId", l."periodoId"
),
legacy_firmadas AS (
  SELECT
    ac."becarioId",
    ac."periodoId",
    COUNT(*)::int AS total_legacy
  FROM "ActaCompromiso" ac
  WHERE ac."estado" = 'FIRMADA'
    AND ac."revocadaEn" IS NULL
    AND NOT EXISTS (
      SELECT 1
      FROM "ActaLlamado" al
      WHERE al."actaId" = ac."id"
    )
  GROUP BY ac."becarioId", ac."periodoId"
),
borradores_rank AS (
  SELECT
    ac."id",
    ac."becarioId",
    ac."periodoId",
    ROW_NUMBER() OVER (
      PARTITION BY ac."becarioId", ac."periodoId"
      ORDER BY ac."numeroCiclo" ASC, ac."creadoEn" ASC, ac."id" ASC
    ) AS rn,
    GREATEST(
      0,
      FLOOR((COALESCE(ll.libres, 0) - COALESCE(lf.total_legacy, 0) * 3) / 3.0)
    )::int AS requeridos
  FROM "ActaCompromiso" ac
  LEFT JOIN llamados_libres ll
    ON ll."becarioId" = ac."becarioId" AND ll."periodoId" = ac."periodoId"
  LEFT JOIN legacy_firmadas lf
    ON lf."becarioId" = ac."becarioId" AND lf."periodoId" = ac."periodoId"
  WHERE ac."estado" = 'PENDIENTE'
    AND ac."emitidaEn" IS NULL
    AND ac."archivoStorageKey" IS NULL
    AND ac."revocadaEn" IS NULL
)
UPDATE "ActaCompromiso" ac
SET
  "estado" = 'ANULADA',
  "visibleBecario" = false,
  "motivoAnulacion" = 'Ajuste automático de consistencia (3 llamados vigentes = 1 acta).',
  "anuladaEn" = CURRENT_TIMESTAMP,
  "actualizadoEn" = CURRENT_TIMESTAMP
FROM borradores_rank br
WHERE ac."id" = br."id"
  AND br.rn > br.requeridos;

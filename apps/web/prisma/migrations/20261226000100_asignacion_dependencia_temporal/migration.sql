-- Fase 4 Etapa 1: Modelo temporal de AsignacionDependencia (Servicio Social)
-- NOTA IMPORTANTE (Drift Prisma 6):
-- Prisma 6 no representa índices únicos parciales ni CHECK constraints en schema.prisma.
-- Futuras migraciones generadas con `prisma migrate dev` pueden intentar emitir
-- `DROP INDEX "AsignacionDependencia_becario_activa_key"`. Verificar siempre en PR/CI.

-- 1. Agregar columnas temporales y FK opcional a PeriodoAcademico
ALTER TABLE "AsignacionDependencia"
  ADD COLUMN IF NOT EXISTS "periodoId" TEXT,
  ADD COLUMN IF NOT EXISTS "fechaInicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ADD COLUMN IF NOT EXISTS "fechaFin" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "motivoCambio" TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'AsignacionDependencia_periodoId_fkey'
  ) THEN
    ALTER TABLE "AsignacionDependencia"
      ADD CONSTRAINT "AsignacionDependencia_periodoId_fkey"
      FOREIGN KEY ("periodoId") REFERENCES "PeriodoAcademico"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- 2. Pre-chequeo defensivo: si algún becario tiene más de una fila activa,
-- conservar solo la más reciente (creadoEn DESC) y cerrar las anteriores con fechaFin = NOW().
WITH ranked AS (
  SELECT
    "id",
    ROW_NUMBER() OVER (
      PARTITION BY "becarioId"
      ORDER BY "creadoEn" DESC, "id" DESC
    ) AS rn
  FROM "AsignacionDependencia"
  WHERE "fechaFin" IS NULL
)
UPDATE "AsignacionDependencia" a
SET
  "fechaFin" = GREATEST(a."fechaInicio", CURRENT_TIMESTAMP),
  "motivoCambio" = COALESCE(a."motivoCambio", 'Cierre automático en migración temporal')
FROM ranked r
WHERE a."id" = r."id"
  AND r.rn > 1;

-- 3. Retirar índice único compuesto anterior e índices simples
DROP INDEX IF EXISTS "AsignacionDependencia_dependenciaId_becarioId_key";
DROP INDEX IF EXISTS "AsignacionDependencia_dependenciaId_idx";
DROP INDEX IF EXISTS "AsignacionDependencia_becarioId_idx";

-- 4. Crear nuevos índices compuestos y restricciones de integridad
CREATE INDEX IF NOT EXISTS "AsignacionDependencia_dependenciaId_fechaFin_idx"
  ON "AsignacionDependencia"("dependenciaId", "fechaFin");

CREATE INDEX IF NOT EXISTS "AsignacionDependencia_becarioId_fechaFin_idx"
  ON "AsignacionDependencia"("becarioId", "fechaFin");

CREATE UNIQUE INDEX IF NOT EXISTS "AsignacionDependencia_becario_activa_key"
  ON "AsignacionDependencia"("becarioId")
  WHERE "fechaFin" IS NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'AsignacionDependencia_fechas_chk'
  ) THEN
    ALTER TABLE "AsignacionDependencia"
      ADD CONSTRAINT "AsignacionDependencia_fechas_chk"
      CHECK ("fechaFin" IS NULL OR "fechaFin" >= "fechaInicio");
  END IF;
END $$;

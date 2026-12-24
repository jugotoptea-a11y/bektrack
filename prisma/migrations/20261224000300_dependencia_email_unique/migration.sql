-- Unicidad de Dependencia.email (normalizado a minúsculas y sin espacios en la capa de aplicación).
--
-- Pre-chequeo: si existen correos que colisionan tras normalizar LOWER(TRIM(email)),
-- la migración se detiene para que se resuelvan manualmente antes de continuar.

DO $$
DECLARE
  colisiones INTEGER;
BEGIN
  SELECT COUNT(*) INTO colisiones
  FROM (
    SELECT LOWER(TRIM(email)) AS clave
    FROM "Dependencia"
    WHERE email IS NOT NULL
    GROUP BY LOWER(TRIM(email))
    HAVING COUNT(*) > 1
  ) duplicados;

  IF colisiones > 0 THEN
    RAISE EXCEPTION 'Dependencia.email contiene duplicados tras normalizar (LOWER/TRIM). Resuélvelos antes de continuar.';
  END IF;
END
$$;

-- Backfill: normaliza los correos existentes (minúsculas y sin espacios) antes de aplicar la unicidad.
UPDATE "Dependencia"
SET "email" = LOWER(TRIM("email"))
WHERE "email" IS NOT NULL;

-- Reemplaza el índice simple por el índice único.
DROP INDEX "Dependencia_email_idx";
CREATE UNIQUE INDEX "Dependencia_email_key" ON "Dependencia"("email");

-- Rollback (manual):
--   DROP INDEX "Dependencia_email_key";
--   CREATE INDEX "Dependencia_email_idx" ON "Dependencia"("email");

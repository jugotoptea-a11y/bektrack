-- Backfill de registros legacy sin periodoId hacia 2026-2 (o el primer periodo disponible)
-- para que el aislamiento estricto por periodo no mezcle datos anteriores al activar un nuevo semestre.
-- NOTA: Se preserva el índice único parcial "AsignacionDependencia_becario_activa_key".

DO $$
DECLARE
  v_periodo_id TEXT;
BEGIN
  SELECT "id" INTO v_periodo_id
  FROM "PeriodoAcademico"
  WHERE "codigo" = '2026-2'
  LIMIT 1;

  IF v_periodo_id IS NULL THEN
    SELECT "id" INTO v_periodo_id
    FROM "PeriodoAcademico"
    ORDER BY "creadoEn" ASC
    LIMIT 1;
  END IF;

  IF v_periodo_id IS NOT NULL THEN
    UPDATE "Evento" SET "periodoId" = v_periodo_id WHERE "periodoId" IS NULL;
    UPDATE "RegistroHoras" SET "periodoId" = v_periodo_id WHERE "periodoId" IS NULL;
    UPDATE "SolicitudStaff" SET "periodoId" = v_periodo_id WHERE "periodoId" IS NULL;
    UPDATE "Proyecto" SET "periodoId" = v_periodo_id WHERE "periodoId" IS NULL;
    UPDATE "AsignacionDependencia" SET "periodoId" = v_periodo_id WHERE "periodoId" IS NULL;
  END IF;
END $$;

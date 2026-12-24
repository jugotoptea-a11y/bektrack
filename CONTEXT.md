# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-24  
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`, commit `a96d4a9`)  
**Estado actual:** Fases 0, 1, 2, 2.5, el cierre técnico y **todo el bloque de auditoría técnica (`A1.1–A1.4` de ACTOR 1 y `A2.1–A2.5` de ACTOR 2) están implementados y commiteados en `a96d4a9`** (`CURRENT_SCHEMA_VERSION = 'v8-dependencia-email-unique'`). Siguiente etapa: **Fase 3 (Futuro)**.

---

## 1. Dónde quedamos

1. Se analizaron los Excels institucionales (`LIBRO_GENERAL.xlsx` y `SERVICIO_SOCIAL.xlsx`).
2. Se reorganizó la documentación en `README.md`, `CONTEXT.md`, `CHANGELOG.md`, `docs/PRD.md`, `docs/SDD.md` y `docs/ROADMAP.md`, y se eliminaron los `.md` temporales/obsoletos (`2026-12-19_DRIFT_REPORT.md`, `2026-12-24_DRIFT_REPORT.md`, `CONTEXT-AGENT.md`, `design_draft_auditoria.md`, `goldfish_review_report.md`).
3. Se verificó una auditoría externa contra el código real (9 hallazgos confirmados, 1 falso positivo sobre `email` en `crearSolicitudStaff` descartado).
4. Se cerraron las 5 decisiones de arquitectura y se consolidaron los ajustes en `docs/SDD.md`, `docs/PRD.md` y `docs/ROADMAP.md` (repartido sin solapamiento entre **ACTOR 1** y **ACTOR 2**).

---

## 2. Decisiones cerradas vigentes

- **Bloque A (Calendario, Servicio Social, CRM):** lista congelada (`EventoConvocado`), cancelación preservando escaneos QR (`CANCELADA`), `BECARIO` no carga horas, tope 500 h, regla `esInstitucional`, `Becario.municipio` sincroniza hacia `Student.municipio`, `nivelIngles`, `PromedioAcademico` manual, fuente única `SolicitudStaffBecario`.
- **Bloque B (Periodos, Disciplina R2, Importador):** `PeriodoAcademico` sin auto-creación ni auto-activación silenciosa, excusas con soporte privado en Cloudflare R2 (3 MB / 9.5 GB), llamados en reuniones y jornadas Staff, actas reversibles, importador CSV/Excel en dos fases.
- **Auditoría técnica (`a96d4a9` — completada):**
  - `Dependencia.email`: `@unique` simple + migración `20261224000300_dependencia_email_unique` (pre-chequeo/backfill/rollback) + retiro de `@@index([email])` + `CURRENT_SCHEMA_VERSION = 'v8-dependencia-email-unique'`.
  - Staff legacy: eliminados `src/modules/staff/actions.ts` y `FormStaff.tsx`.
  - API móvil: eliminados `eventosStaff` y consulta a `AsignacionStaff` en `GET /api/mobile/becario/resumen`.
  - Periodos: eliminadas auto-creación `'2026-2'` y auto-activación silenciosa; añadido `obtenerPeriodoActivoOpcional()` para `obtenerPeriodosVisibles()` y `/dashboard/periodos`.
  - Solicitudes Staff: validada fecha calendario real `YYYY-MM-DD` y bloqueadas fechas pasadas en `America/Bogota` solo para `DEPENDENCIA` (`ADMIN` puede regularizar).
  - Smells y pruebas: `desactivar: boolean` en `alternarActiva`, eliminado `const total = horasRegistro;` en `horas/queries.ts`, comentario aclaratorio en `historialBecarioPorId` y suite `tests/auditoria-hallazgos.test.ts`.
- **Diferido a Fase 3:** Módulo de Proyectos, lector automático de notas académicas, cambios administrativos acotados por `periodoId`, canales privados Pusher, métricas ampliadas y retiro de la tabla legacy `AsignacionStaff`.

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** todo cambio se hace únicamente en `C:\Users\sebas\Downloads\crm-op\bektrack`.
- **Herramientas:** solo open-source *(excepción activa: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

1. En bases previamente sincronizadas con `db push`, establecer línea base según `docs/SDD.md` §4.4 antes de `migrate deploy` (incluyendo `20261224000300_dependencia_email_unique`).
2. Avanzar a **Fase 3 (Futuro)** siguiendo el reparto sin solapamiento en [docs/ROADMAP.md](docs/ROADMAP.md):
   - **ACTOR 1 (`A1.5–A1.7`):** esquema/migración del Módulo de Proyectos, alcance por periodo (si se aprueba) y limpieza de la tabla legacy `AsignacionStaff`.
   - **ACTOR 2 (`A2.6–A2.8`):** lector automático de notas académicas, canales privados Pusher / monitoreo Sandbox, ampliación de `/dashboard/metricas` y actualización de `README.md`.

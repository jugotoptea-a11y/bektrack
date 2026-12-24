# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-24  
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`, commit `87916c9` + cierre técnico local)  
**Estado actual:** Fases 0, 1, 2, 2.5 y el bloque de cierre técnico (migraciones `20261224000100_bloque_a/` y `20261224000200_bloque_b/`, `HoraEventoSchema`, `cerrarJornadaStaff`, `tests/cierre-tecnico.test.ts`) están implementados. Se completó la auditoría técnica (9 hallazgos confirmados, 1 falso positivo descartado) y su diseño quedó cerrado tras 1 iteración de Goldfish Review e integrado directamente en `docs/SDD.md`, `docs/PRD.md` y `docs/ROADMAP.md`. No se ha modificado código de la auditoría todavía.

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
- **Auditoría técnica (pendiente de implementación):**
  - `Dependencia.email`: `@unique` simple + normalización `trim().toLowerCase()` + pre-chequeo/backfill SQL + rollback + retiro de `@@index([email])`.
  - Staff legacy: eliminar `src/modules/staff/actions.ts` y `FormStaff.tsx`.
  - API móvil: eliminar `eventosStaff` y consulta a `AsignacionStaff` en `GET /api/mobile/becario/resumen` (no existe cliente móvil en producción).
  - Periodos: eliminar auto-creación `'2026-2'` y auto-activación silenciosa; agregar `obtenerPeriodoActivoOpcional()` para `/dashboard/periodos`.
  - Solicitudes Staff: validar fecha calendario real `YYYY-MM-DD` y bloquear fechas pasadas en `America/Bogota` solo para `DEPENDENCIA` (`ADMIN` puede regularizar).
  - Smells y pruebas: `desactivar: boolean` en `alternarActiva`, quitar `const total = horasRegistro;` en `horas/queries.ts`, comentario aclaratorio en `historialBecarioPorId` y suite `tests/auditoria-hallazgos.test.ts`.
- **Diferido a Fase 3:** Módulo de Proyectos, lector automático de notas académicas, cambios administrativos acotados por `periodoId`, canales privados Pusher, métricas ampliadas y retiro de la tabla legacy `AsignacionStaff`.

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** todo cambio se hace únicamente en `C:\Users\sebas\Downloads\crm-op\bektrack`.
- **Herramientas:** solo open-source *(excepción activa: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

1. **Ejecutar el bloque de correcciones de auditoría en paralelo sin solapamiento** según [docs/ROADMAP.md](docs/ROADMAP.md):
   - **ACTOR 1:** `A1.1` (`Dependencia.email @unique` + migración SQL + `src/lib/db.ts`), `A1.2` (`dependencias/actions.ts`), `A1.3` (`dependencias/importar.ts`), `A1.4` (`src/lib/periodo.ts` + `dashboard/periodos/page.tsx`).
   - **ACTOR 2:** `A2.1` (eliminar `src/modules/staff/actions.ts` y `FormStaff.tsx`), `A2.2` (`GET /api/mobile/becario/resumen`), `A2.3` (`solicitudes-staff/actions.ts`), `A2.4` (`horas/queries.ts` y `asistencia/queries.ts`), `A2.5` (`tests/auditoria-hallazgos.test.ts`).
2. Verificar con `npx prisma validate`, `npx tsc --noEmit` y `npm test` (fuera del sandbox si `esbuild` reporta `EPERM`), luego commitear en inglés.
3. En bases previamente sincronizadas con `db push`, establecer línea base según `docs/SDD.md` §4.4 antes de `migrate deploy`.
4. Avanzar a **Fase 3 (Futuro)** siguiendo el reparto `A1.5–A1.7` / `A2.6–A2.8` en [docs/ROADMAP.md](docs/ROADMAP.md).

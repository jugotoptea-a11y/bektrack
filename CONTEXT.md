# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-24  
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`, commit `a96d4a9`)  
**Estado actual:** Fases 0, 1, 2, 2.5, cierre técnico y auditoría (`A1.1–A1.4` y `A2.1–A2.5`) están **implementados y commiteados en `a96d4a9`**, con `npx prisma validate`, `npx tsc --noEmit` y **68/68 pruebas en verde** y la BD Neon (`neondb`) sincronizada con `_prisma_migrations` (`Database schema is up to date!`). El diseño de **Fase 3 — Módulo de Gestión y Seguimiento de Proyectos** quedó cerrado e integrado en `docs/PRD.md`, `docs/SDD.md` y `docs/ROADMAP.md` (dividido en `ACTOR 1` y `ACTOR 2`).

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
- **Proyectos (Fase 3 — diseño cerrado, pendiente implementación):**
  - Entrega por tandas: **MVP** (3 pestañas, 4 etapas plantilla, R2 compartido / enlaces `https:`, Excel + impresión) → **v1.1** (calendario unificado `/dashboard/eventos` + `ProyectoTarea` separada con `VENCIDA` calculada) → **v2** (extras opcionales).
  - Cuota R2 compartida con reserva atómica (`src/lib/r2-quota.ts`): **2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`** (9.5 GB totales); **máx. 3 MB por archivo** y enlaces `https:` para videos.
  - Roles por proyecto (`LIDER`, `COLIDER`, `EQUIPO_TRABAJO`) sin modificar `enum Rol` global; solo `Directiva OP-A` edita proyectos/etapas, asigna tareas y aprueba entregables; `LIDER`/`COLIDER` cargan evidencias; `EQUIPO_TRABAJO` puede descargar archivos de sus proyectos activos.
  - Progreso oficial solo por etapas aprobadas (`0%` si `totalEtapas === 0`); `FINALIZADO` con etapas pendientes permitido para `ADMIN` solo con justificación textual.
- **Diferido a v2 / resto de Fase 3:** notificaciones/cron de proyectos (§7), pesos configurables, carpetas/versionado binario, `ProyectoHistorial` genérico, vista diaria de calendario, PDF en servidor, lector automático de notas académicas, alcance por `periodoId`, canales privados Pusher, métricas ampliadas y retiro de la tabla `AsignacionStaff`.

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** todo cambio se hace únicamente en `C:\Users\sebas\Downloads\crm-op\bektrack`.
- **Herramientas:** solo open-source *(excepción activa: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

1. **Arrancar Fase 3 — Tanda 1 (Proyectos MVP) en paralelo sin solapamiento** según [docs/ROADMAP.md](docs/ROADMAP.md):
   - **ACTOR 1:** `P1.1` (esquema + migración + `db.ts`), `P1.2` (`src/lib/r2-quota.ts` 2 GB/7.5 GB + `MIMES_PERMITIDOS_PROYECTO` + migrar `radicarExcusa`), `P1.3` (`requireProjectRole` + CRUD/etapas/archivos), `P1.4` (`/api/proyectos/archivos/[id]`).
   - **ACTOR 2:** `P2.1` (`permissions.ts` + `Sidebar.tsx`), `P2.2` (UI listado + ficha 3 pestañas), `P2.3` (exportación Excel sanitizada + vista imprimible).
2. Continuar con **Tanda 2 (Proyectos v1.1)**: `P1.5` (`ProyectoTarea`) y `P2.4–P2.5` (calendario unificado compartido, UI de tareas/carga y `tests/proyectos.test.ts`).
3. Completar resto de **Fase 3** (`P1.6–P1.7` / `P2.6–P2.8`).

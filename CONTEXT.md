# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-26  
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`, commit `4586493` + working tree)  
**Estado actual:** Fases 0, 1, 2, 2.5, cierre técnico, auditoría (`a96d4a9`), **Fase 3 — Proyectos MVP + v1.1 (`P1.1–P1.5` y `P2.1–P2.5`)**, **pulido UI/UX (2026-12-24)** y **Pusher canales privados (`P2.7`)** están implementados en el working tree local (`CURRENT_SCHEMA_VERSION = 'v10-proyecto-tareas'`), verificados con `npx prisma validate`, `npx tsc --noEmit` y **106/106 pruebas pasando (14/14 archivos)**, y con las **11 migraciones aplicadas en Neon**. Pendiente commit de los cambios locales.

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
- **Proyectos (Fase 3 — implementado en local, pendiente commit):**
  - Entrega implementada: **MVP + v1.1** (4 pestañas en `/dashboard/proyectos/[id]`: `Resumen y equipo`, `Etapas y evidencias`, `Tareas` y `Gestión` solo `ADMIN`; 4 etapas plantilla reordenables con `reordenarEtapa`; `src/lib/proyectos-etiquetas.ts`; calendario unificado `/dashboard/eventos` para los 3 roles; `ProyectoTarea` separada con `VENCIDA` calculada; R2 compartido / enlaces `https:`; Excel + impresión).
  - Cuota R2 compartida con reserva atómica (`src/lib/r2-quota.ts`): **2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`** (9.5 GB totales); **máx. 3 MB por archivo** y enlaces `https:` para videos.
  - Roles por proyecto (`LIDER`, `COLIDER`, `EQUIPO_TRABAJO`) sin modificar `enum Rol` global; solo `Directiva OP-A` edita proyectos/etapas, asigna tareas y aprueba entregables; `LIDER`/`COLIDER` cargan evidencias; `EQUIPO_TRABAJO` puede descargar archivos de sus proyectos activos.
  - Progreso oficial solo por etapas aprobadas (`0%` si `totalEtapas === 0`); `FINALIZADO` con etapas pendientes permitido para `ADMIN` solo con justificación textual.
- **Pulido UI/UX (2026-12-24):** `Sidebar.tsx` (`Cerrar sesión` en una línea, `proyectos` encima de `tareas`), CRM (`Periodo Lectivo` → `Estado`, visual `Desvinculado`, panel `GestionBecario` fijo centrado y feedback corregido), badges semánticos en `Disciplina` y `Tareas`, y mejoras responsivas/WCAG en `Horario`.
- **Diferido a v2 / resto de Fase 3:** notificaciones/cron de proyectos (`P2.9`), pesos configurables, carpetas/versionado binario, `ProyectoHistorial` genérico, vista diaria de calendario, PDF en servidor, lector automático de notas académicas, alcance por `periodoId` y retiro de la tabla `AsignacionStaff`.

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** todo cambio se hace únicamente en `C:\Users\sebas\Downloads\crm-op\bektrack`.
- **Herramientas:** solo open-source *(excepción activa: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

1. **Ejecutar el bloque de Refactorización y Limpieza en paralelo sin solapamiento** según [docs/ROADMAP.md](docs/ROADMAP.md) (gate obligatorio: `prisma validate`, `tsc --noEmit`, `lint`, `build`, `npm test`):
   - **ACTOR 1:** `R1.1` (`src/lib/fechas.ts` puro sin `zod`), `R1.2` (`sanitizarNombreArchivo` en `src/lib/r2.ts`), `R1.3` (`src/lib/api-guards.ts` en los 5 endpoints).
   - **ACTOR 2:** `R2.1` (eliminar 5 SVGs boilerplate en `public/`), `R2.2` (mover `MisSolicitudesStaff.tsx` a `apoyos-staff/`), `R2.3` (desacoplar fechas en UI + extraer `ModalDetalleEvento.tsx`).
2. Revisar y commitear en inglés el working tree actual (Proyectos MVP + v1.1, Pusher privado, refactorización, métricas/`README.md`, 2 migraciones ya aplicadas en Neon y pruebas en verde).
3. Resto de **Fase 3 (opcional según prioridad):** `P1.6` (alcance por periodo), `P1.7` (retiro de tabla `AsignacionStaff`), `P2.6` (lector automático de notas) y extras v2 de `P2.8`.

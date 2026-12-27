# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-27  

**Avance ACTOR1 de Fase 5:** esquema y migración #13 versionados, motor PDF, backend de Disciplina y CRM, endpoints y pruebas escritos. La migración no se ha aplicado y las verificaciones manuales siguen pendientes. Las tareas de ACTOR2 permanecen pendientes en el roadmap.
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`, rama `desing`, `HEAD` en `b004e16` + working tree Fase 4)  
**Estado actual:** Fases 0, 1, 2, 2.5, cierre técnico, auditoría (`a96d4a9`), **Fase 3 — Proyectos MVP + v1.1 (`P1.1–P1.5`, `P2.1–P2.5`)**, **Pusher canales privados (`P2.7`)**, **pulido UI/UX (`P2.5b`)**, y **`R1/R2` + `H1/H2`** ya están mergeados en `main` (`b004e16`). **Fase 4 (Etapas 1–4 + pulidos menores)** está implementada en el working tree local (`CURRENT_SCHEMA_VERSION = 'v11-asignacion-dependencia-temporal'`, **12/12 migraciones aplicadas en Neon** incluyendo `20261226000100_asignacion_dependencia_temporal`). **Fase 5** tiene requerimientos y diseño técnico adoptados en [docs/PRD.md](docs/PRD.md) §2.9, [docs/SDD.md](docs/SDD.md) §7 y [docs/ROADMAP.md](docs/ROADMAP.md) (pendiente de implementación; migración #13 `actas_plantillas` planificada).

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
- **Proyectos (Fase 3 — mergeado en `main` — `b004e16`):**
  - Entrega implementada: **MVP + v1.1** (4 pestañas en `/dashboard/proyectos/[id]`: `Resumen y equipo`, `Etapas y evidencias`, `Tareas` y `Gestión` solo `ADMIN`; 4 etapas plantilla reordenables con `reordenarEtapa`; `src/lib/proyectos-etiquetas.ts`; calendario unificado `/dashboard/eventos` para los 3 roles; `ProyectoTarea` separada con `VENCIDA` calculada; R2 compartido / enlaces `https:`; Excel + impresión).
  - Cuota R2 compartida con reserva atómica (`src/lib/r2-quota.ts`): **2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`** (9.5 GB totales); **máx. 3 MB por archivo** y enlaces `https:` para videos.
  - Roles por proyecto (`LIDER`, `COLIDER`, `EQUIPO_TRABAJO`) sin modificar `enum Rol` global; solo `Directiva OP-A` edita proyectos/etapas, asigna tareas y aprueba entregables; `LIDER`/`COLIDER` cargan evidencias; `EQUIPO_TRABAJO` puede descargar archivos de sus proyectos activos.
  - Progreso oficial solo por etapas aprobadas (`0%` si `totalEtapas === 0`); `FINALIZADO` con etapas pendientes permitido para `ADMIN` solo con justificación textual.
- **Refactorización y Hardening 2026-12-26 (`R1/R2` + `H1/H2` — mergeado en `main` — `b004e16`):**
  - *Backend (`ACTOR 1`):* `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `sanitizarNombreArchivo` + fix OOXML en `r2.ts`, `attachment` en `excusas/soporte`, `sesionAdmin()` en Proyectos, bypass de caché en Vercel (`estado-usuario.ts`), hardening de Disciplina (`verificarMagicBytes`, exclusión mutua, locks de actas, `updateMany`), Staff (diff incremental preservando evaluaciones, pertenencia de `jornadaId`, protección de borrado de `APROBADA`), Dependencias (`_count.solicitudesStaff`, `.max(MAX_FILAS)`), CRM (`P2003` + R2 tras `COMMIT`, bloqueo cambio `documento` con `Student`), QR (`CANCELADA`) y Horario (topes CSV/PDF, `%PDF-`, *chunking*, match por `ID_Estudiante`, borrado por periodo).
  - *Frontend/UX (`ACTOR 2`):* `EstadoMensaje.tsx` en 8 formularios, `<dialog>` en `GestionBecario` y `PanelDisciplinaAdmin`, `ModalDetalleEvento.tsx`, `horario.css` (`.sr-only`, `:focus-visible + label`, `td.est-promo`), tokens CUC en `@theme inline`, Sidebar agrupado en 3 secciones + `Métricas`, `timeZone: 'America/Bogota'` en `tareas/page.tsx`, a11y básica, copy limpio, SVGs de `public/` y `staff/MisSolicitudesStaff.tsx` eliminados, y `@types/three` en `devDependencies`.
- **Diferido a v2 / resto de Fase 3:** notificaciones/cron de proyectos (`P2.9`), pesos configurables, carpetas/versionado binario, `ProyectoHistorial` genérico, vista diaria de calendario, PDF en servidor, lector automático de notas académicas, alcance por `periodoId`, retiro de la tabla `AsignacionStaff`, store compartido para `limite-intentos.ts` (si escala fuera de un contenedor EC2) y repo hermano móvil (aún inexistente).

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** todo cambio se hace únicamente en `C:\Users\sebas\Downloads\crm-op\bektrack`.
- **Herramientas:** solo open-source *(excepción activa: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

1. Ejecutar el gate de verificación (a cargo del usuario: `npm run lint`, `npm test`, `npm run build`) y commitear en inglés el working tree actual (migración `20261226000100_asignacion_dependencia_temporal` ya aplicada en Neon).
   - Recordatorio crítico de migraciones Prisma 6: el índice único parcial `"AsignacionDependencia_becario_activa_key" WHERE "fechaFin" IS NULL` no se expresa en `schema.prisma`; revisar en PR/CI que futuras migraciones no generen `DROP INDEX`.
2. Resto de **Fase 3 (opcional según prioridad):** `P1.6` (alcance por periodo), `P1.7` (retiro de tabla `AsignacionStaff`), `P2.6` (lector automático de notas) y extras v2 de `P2.9`.

# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-28  
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`, rama `main` en `f227950` — merge de Fase 5 y `F5.7` desde `dev`)  
**Infraestructura real:** **Vercel + Neon** *(no se usa AWS/EC2; `.github/workflows/deploy.yml` es un workflow legacy y no aplica migraciones en Neon)*.  
**Estado actual:** Fases 0–5 mergeadas en `main` (`f227950`, `CURRENT_SCHEMA_VERSION = 'v12-actas-plantillas'`, **28 modelos, 12 enums, 13 migraciones**). Se reportaron 5 incidencias post-despliegue en producción (`bektrak.vercel.app` *(sic)* / Vercel + Neon) consolidadas como **Fase 6 (`F6.1–F6.5`)** en [docs/SDD.md](docs/SDD.md) §8 y [docs/ROADMAP.md](docs/ROADMAP.md).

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
- **Fase 4 (mergeado en `main` — `b615e44`):** `AsignacionDependencia` temporal (`periodoId`, `fechaInicio`, `fechaFin`, `motivoCambio`, índice único parcial `"AsignacionDependencia_becario_activa_key" WHERE "fechaFin" IS NULL`), `trasladarBecarioDependencia`, `FormSeguimiento.tsx`, columna `Dependencia` en CRM, `MiQr` en Inicio, `valoracionPendiente` y `<dialog>` `1–5` en Staff, `TablaDependencias.tsx` con `FiltroColumnaExcel.tsx` y pulidos menores.
- **Fase 5 (mergeado en `dev` — `b9ce98e`, cierre unificado `F5.7` en curso):** `PlantillaActa`, `ActaLlamado`, columnas de emisión/snapshot/revocación en `ActaCompromiso` (incl. `nombreSnapshot`), motor PDF bajo demanda con `pdf-lib` + `@pdf-lib/fontkit`, `ModalHitosBecario.tsx`, `ModalRegistroHoras.tsx`, reconstrucción de Horario en Tailwind v4 (eliminado `horario.css`) y rediseño de Disciplina/Staff/Inicio. Los 5 bloqueantes de integración y bugs detectados en el drift report del 2026-12-27 están consolidados en [docs/SDD.md](docs/SDD.md) §7.5 y [docs/ROADMAP.md](docs/ROADMAP.md) Fase 5 (`F5.7`).
- **Refactorización y Hardening 2026-12-26 (`R1/R2` + `H1/H2` — mergeado en `main` — `b004e16`):**
  - *Backend (`ACTOR 1`):* `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `sanitizarNombreArchivo` + fix OOXML en `r2.ts`, `attachment` en `excusas/soporte`, `sesionAdmin()` en Proyectos, bypass de caché en Vercel (`estado-usuario.ts`), hardening de Disciplina (`verificarMagicBytes`, exclusión mutua, locks de actas, `updateMany`), Staff (diff incremental preservando evaluaciones, pertenencia de `jornadaId`, protección de borrado de `APROBADA`), Dependencias (`_count.solicitudesStaff`, `.max(MAX_FILAS)`), CRM (`P2003` + R2 tras `COMMIT`, bloqueo cambio `documento` con `Student`), QR (`CANCELADA`) y Horario (topes CSV/PDF, `%PDF-`, *chunking*, match por `ID_Estudiante`, borrado por periodo).
  - *Frontend/UX (`ACTOR 2`):* `EstadoMensaje.tsx` en 8 formularios, `<dialog>` en `GestionBecario` y `PanelDisciplinaAdmin`, `ModalDetalleEvento.tsx`, `horario.css` (`.sr-only`, `:focus-visible + label`, `td.est-promo`), tokens CUC en `@theme inline`, Sidebar agrupado en 3 secciones + `Métricas`, `timeZone: 'America/Bogota'` en `tareas/page.tsx`, a11y básica, copy limpio, SVGs de `public/` y `staff/MisSolicitudesStaff.tsx` eliminados, y `@types/three` en `devDependencies`.
- **Fase 6 (planificada — ver [docs/SDD.md](docs/SDD.md) §8 y [docs/ROADMAP.md](docs/ROADMAP.md)):** correcciones post-despliegue en Vercel + Neon (sin AWS/EC2): migración #13 en Neon para `/dashboard/disciplina` (`Digest: 962156571`) e hitos CRM; **Ver ficha** abre la ficha completa del becario en `<dialog>` central (manteniendo **Gestionar** intacto); multi-orden en **CRM**, **Conteo de horas** (con fallback `Student.promo`) y **Dependencias** vía `src/lib/tabla-orden.ts`; fix de scrollbar vertical en `PestañasProyecto`; y modal central en **Proyectos** mediante Parallel/Intercepting Route (`@modal/(.)[id]`) con exclusión de `/carga`.
- **Diferido a v2 / resto de Fase 3:** notificaciones/cron de proyectos (`P2.9`), pesos configurables, carpetas/versionado binario, `ProyectoHistorial` genérico, vista diaria de calendario, PDF en servidor, lector automático de notas académicas, alcance por `periodoId`, retiro de la tabla `AsignacionStaff`, store compartido para `limite-intentos.ts` (en Vercel serverless cada invocación puede correr en instancias distintas) y repo hermano móvil (aún inexistente).

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** todo cambio se hace únicamente en `C:\Users\sebas\Downloads\crm-op\bektrack`.
- **Herramientas:** solo open-source *(excepción activa: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

1. **Iniciar Fase 6 (`F6.1` → `F6.5`)** siguiendo [docs/SDD.md](docs/SDD.md) §8 y [docs/ROADMAP.md](docs/ROADMAP.md) Fase 6:
   - **`F6.1` (bloqueante producción):** revisar Vercel Logs (`Digest: 962156571`), ejecutar `npx prisma migrate status` con conexión **directa** (`DIRECT_URL`) y aplicar migración #13 (`20261227000100_actas_plantillas`) con `npm run db:deploy` en Neon (conservando `"AsignacionDependencia_becario_activa_key"`).
   - **`F6.2`:** fix rápido de `PestañasProyecto` (eliminar scrollbar vertical de `1px`).
   - **`F6.3`:** multi-orden con `src/lib/tabla-orden.ts` en **CRM**, **Conteo de horas** y **Dependencias** (+ `tests/tabla-orden.test.ts`).
   - **`F6.4`:** transformar **Ver ficha** en `<dialog>` central con ficha completa (sin modificar **Gestionar**).
   - **`F6.5`:** tarjeta completa cliqueable en **Proyectos** abriendo modal central (`@modal/(.)[id]`, excluyendo `/carga`).
2. **Infraestructura Vercel + Neon (sin AWS/EC2):** `.github/workflows/deploy.yml` sigue apuntando a EC2 (legacy) y no ejecuta migraciones contra Neon; definir a futuro si las migraciones se corren solo manual o desde CI hacia Neon (solo `main`/producción). En **Vercel**, confirmar `AUTH_TRUST_HOST=true`, `AUTH_URL` y `ACTA_FIRMA_R2_KEY` (solo requerida al descargar PDF emitido, no al abrir `/dashboard/disciplina`).
3. **Firma en repositorio público (`URGENTE`):** `src/assets/acta/firma-directora.png` ya está en `.gitignore` y `ACTA_FIRMA_R2_KEY` en `.env.example`, pero el archivo sigue en el historial remoto de `origin/ACTOR1` / `origin/dev`. Ejecutar `git rm --cached` (si aplica), purgarlo del historial público (`git filter-repo` + force-push coordinado) y subirlo al bucket privado **Cloudflare R2** (`config/firma-directora.png`).
4. Gate de verificación manual (a cargo del usuario): `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` (verificar trazado de `src/assets/` en el `.nft.json` de `/api/disciplina/actas/[id]/pdf`).
   - Recordatorio crítico de migraciones Prisma 6: el índice único parcial `"AsignacionDependencia_becario_activa_key" WHERE "fechaFin" IS NULL` no se expresa en `schema.prisma`; revisar en PR/CI que futuras migraciones no generen `DROP INDEX`.
5. Tareas diferidas (sin prioridad activa): ver **Tareas Pospuestas / Backlog** en [docs/ROADMAP.md](docs/ROADMAP.md) (`P1.6`, `P1.7`, `P2.6`, `P2.9`).

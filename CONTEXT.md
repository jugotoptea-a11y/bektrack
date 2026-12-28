# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-28  
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`, rama `dev` en `8c6dc50` tras merge octopus de `ACTOR 1` [`557e485`] y `ACTOR 2` [`e519e6c`] — `refactor/disciplina` ya mergeada en `9fd89ff`)  
**Infraestructura real:** **Vercel + Neon + Cloudflare R2** *(no se usa AWS/EC2; `.github/workflows/deploy.yml` y `horario.css` ya fueron retirados en `G0.3`)*.  
**Estado actual:** Fases 0–7 (`F7.1–F7.3`), aislamiento estricto por periodo académico (`fc44af8`), bloque Fase 8 de `ACTOR 1` + `ACTOR 2`, corte estructural de monorepo `pnpm@9` (`Paso 8.0a`: `apps/web/`, `apps/mobile/`, `packages/contracts/`, `pnpm-lock.yaml`, `eslint.boundaries.mjs`, `ci.yml`), limpieza `G0.3` y reconciliación completa **`F8.7`** verificados en verde (`prisma:validate`, `typecheck` 3/3, `lint` 3/3, `test` **169/169**, `build:web` OK) en `dev` (`CURRENT_SCHEMA_VERSION = 'v14-mobile-auth-push'`, **31 modelos, 16 enums, 16 migraciones**). Pendientes del **usuario**: **`Gate 0` (`G0.1`, `G0.2`, `G0.4`)**, pruebas manuales PWA/móvil, cutover Vercel (`Root Directory = apps/web`) y merge `dev → main`.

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
- **Fase 5 (completada en `f4de11c` y mergeada en `main` en `f227950`):** cierre unificado `F5.7`, `ActaLlamado`, `ModalRegistroHoras.tsx`, reconstrucción de los 7 componentes de Horario en Tailwind v4 *(el archivo huérfano `horario.css` ya fue eliminado en `G0.3`)* y rediseño de Disciplina/Staff/Inicio. Los elementos `PlantillaActa`/`pdf-lib` y `ModalHitosBecario.tsx` fueron reemplazados posteriormente en Fases 6 y 7.
- **Refactorización y Hardening 2026-12-26 (`R1/R2` + `H1/H2` — mergeado en `main` — `b004e16`):**
  - *Backend (`ACTOR 1`):* `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `sanitizarNombreArchivo` + fix OOXML en `r2.ts`, `attachment` en `excusas/soporte`, `sesionAdmin()` en Proyectos, bypass de caché en Vercel (`estado-usuario.ts`), hardening de Disciplina (`verificarMagicBytes`, exclusión mutua, locks de actas, `updateMany`), Staff (diff incremental preservando evaluaciones, pertenencia de `jornadaId`, protección de borrado de `APROBADA`), Dependencias (`_count.solicitudesStaff`, `.max(MAX_FILAS)`), CRM (`P2003` + R2 tras `COMMIT`, bloqueo cambio `documento` con `Student`), QR (`CANCELADA`) y Horario (topes CSV/PDF, `%PDF-`, *chunking*, match por `ID_Estudiante`, borrado por periodo).
  - *Frontend/UX (`ACTOR 2`):* `EstadoMensaje.tsx` en 8 formularios, `<dialog>` en `GestionBecario` y `PanelDisciplinaAdmin`, `ModalDetalleEvento.tsx`, `horario.css` (`.sr-only`, `:focus-visible + label`, `td.est-promo`), tokens CUC en `@theme inline`, Sidebar agrupado en 3 secciones + `Métricas`, `timeZone: 'America/Bogota'` en `tareas/page.tsx`, a11y básica, copy limpio, SVGs de `public/` y `staff/MisSolicitudesStaff.tsx` eliminados, y `@types/three` en `devDependencies`.
- **Fase 6 (`F6.2–F6.5` implementadas en `d5da468`; ver [docs/SDD.md](docs/SDD.md) §8 y [docs/ROADMAP.md](docs/ROADMAP.md)):** multi-orden en **CRM**, **Conteo de horas** y **Dependencias** vía `src/lib/tabla-orden.ts`, **Ver ficha** abriendo la ficha completa en `<dialog>` central (manteniendo **Gestionar** intacto), fix de scrollbar vertical en `PestañasProyecto` y modal central en **Proyectos** (`@modal/(.)[id]`, excluyendo `/carga`).
- **Fase 7 (`F7.1–F7.3` implementadas y verificadas en `refactor/disciplina`; pendiente `F7.4` en Neon; ver [docs/PRD.md](docs/PRD.md) §2.10, [docs/SDD.md](docs/SDD.md) §9 y [docs/ROADMAP.md](docs/ROADMAP.md) Fase 7):**
  - **Fix `3 llamados = 1 acta`:** partición disjunta en `reconciliarActasEnTx` y Migración #14 (`WHERE_ACTA_EMITIDA_ACTIVA` para actas con `ActaLlamado` + `cupoLegacy` para actas legacy `FIRMADA` sin vínculos, y saneamiento SQL de borradores excedentes).
  - **Retiro completo de Plantilla de Acta y `pdf-lib`:** Migración #14 forward-only (`v13-actas-pdf-r2`) elimina `PlantillaActa` y snapshots; se retiran `pdf-lib`, `@pdf-lib/fontkit`, `plantillas.ts`, `acta-pdf.ts`, `acta-config.ts`, `/api/disciplina/actas/preview`, `src/assets/*`, `ACTA_FIRMA_R2_KEY` y `outputFileTracingIncludes`.
  - **Actas PDF en R2, visibilidad y firma del becario:** Directiva sube el PDF del acta (máx. 3 MB, cuota compartida de 2 GB de Disciplina con `Excusa` vía `obtenerUsoDisciplinaR2`), elige exactamente 3 llamados vigentes libres y controla `visibleBecario`; el becario visualiza/descarga el PDF y firma digitalmente (`firmarActaBecario` con token `versionDocumento` anti-TOCTOU + `bloquearActas` en todas las mutaciones; `marcarActaFirmada` sigue disponible para firmas físicas).
  - **Vistas estilo Excel + exportación `.xlsx` para Directiva OP-A:** `src/modules/disciplina/reglas.ts` (sin `'use server'`), `queries.ts`, `exportar.ts` y `GET /api/disciplina/exportar` con rótulos canónicos (`N° Aparición`, `Promoción`, `Documento`, `Becario`, `Correo`, `Semestre`, `Fecha`, `Estado` en Actas; `Promoción`, `Documento`, `Becario`, `Correo`, `Semestre`, `Fecha`, `Tipo de evento`, `Motivo` en Llamados).
- **Diferido a v2 / resto de Fase 3:** notificaciones/cron de proyectos (`P2.9`), pesos configurables, carpetas/versionado binario, `ProyectoHistorial` genérico, vista diaria de calendario, PDF en servidor, lector automático de notas académicas, alcance por `periodoId` y retiro de la tabla `AsignacionStaff`.
- **Arquitectura Monorepo + PWA + Cliente Móvil Expo (Fases 8–12 — aprobada en `/egm-brainstorm` + `/egm-review-loop` 2026-12-28; ver [docs/PRD.md](docs/PRD.md) §2.11, [docs/SDD.md](docs/SDD.md) §10 y [docs/ROADMAP.md](docs/ROADMAP.md) Fases 8–12):**
  - Consolidar en un solo monorepo **`pnpm@9`** (`apps/web` único backend + web + **PWA instalable** en Vercel + Neon + R2, `apps/mobile` Expo SDK 54, `packages/contracts` puro Zod sin Prisma/Node/Tailwind), descartando un tercer proyecto backend en Vercel (`bektrack-mobile` ya fue retirado de `crm-op`).
  - **PWA en `apps/web` (Fase 8, `ACTOR 1`):** `manifest.ts`, `public/sw.js` estrictamente `network-only` para `/api/*`, `/dashboard/*` y R2 (solo precarga `/offline` e íconos públicos), sin dependencias npm nuevas.
  - **Gobernanza:** commits, merges y ejecución de pruebas/checkpoints quedan exclusivamente a cargo del **usuario**.
  - Extracción incremental de `src/modules/*/service.ts` con adaptadores delgados web (`actions.ts`) y REST (`/api/v1/*`, retirando `/api/mobile/*`), entrega por olas para los 3 roles (`Expo Demo → EAS Dev Build → APK Preview → Tiendas`) y exclusión Web-Only para ingesta masiva de Horario (150 PDFs / 50 MB / CSV 5 MB) e importador masivo de Dependencias (500 filas).
  - Migración #16 (`v14-mobile-auth-push`): `Usuario.tokenVersion`, `SesionMovil` (Access JWT 15 min + Refresh 30 d rotatorio + bloqueo duro `debeCambiarClave`), `DispositivoPush` (FCM v1/APNs vía `expo-notifications` + `after()` en `post-response.ts`), `IntentoLogin` (rate limit persistente en Neon, `acceso.ts` con `await`) y `UploadIntentR2` (descargas prefirmadas 60 s + subidas 2-step con `CopyObject` fuera de `staging/`). Pusher Sandbox (< 100 conexiones) acotado únicamente a escáner/asistencia en vivo de `ADMIN`; lote QR de 8 tokens escalonados con `notBefore`.
  - Reparto sin solapamientos entre **ACTOR 1** (`apps/web/**`, `docs/SDD.md`) y **ACTOR 2** (`packages/contracts/**` en `Paso X.0`, `apps/mobile/**`, `README.md`, `docs/PRD.md`, `docs/ROADMAP.md`, `docs/MOBILE_RELEASE.md`, `CONTEXT.md`, `CHANGELOG.md`).

- **Estado de implementación Fase 8 en `dev` (post-merge `8c6dc50` + cierre técnico `Paso 8.0a` / `G0.3` / `F8.7`):**
  - **Completado en repositorio:**
    - `G0.3`: eliminados `.github/workflows/deploy.yml` y `apps/web/src/modules/horario/horario.css`.
    - `Paso 8.0a` (archivos del monorepo `pnpm@9`): código web reubicado en `apps/web/`, retirado `package-lock.json`, creados `package.json` raíz, `pnpm-workspace.yaml`, `.npmrc`, `eslint.boundaries.mjs`, manifiestos de `packages/contracts/` (`package.json`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`) y `apps/mobile/` (`package.json`, `tsconfig.json`, `app.json` con `"version": "1.0.0"`, `metro.config.js`, `eslint.config.mjs`), actualizados `apps/web/{package.json,next.config.ts,eslint.config.mjs,vitest.config.ts}`, `.gitignore` y `.github/workflows/ci.yml` (`[dev, main]`, `pnpm@9`, jobs `prisma-guard`/`contracts`/`web`/`mobile`).
    - `F8.7` (`F8.7.1–F8.7.4`): alineados `SemverLikeSchema` y `.max(512)` en `packages/contracts/src/auth.ts` + tests; eliminado `apps/web/src/lib/contracts-bridge.ts` y cableado `@becatrack/contracts` en todo `apps/web` (incluyendo re-exportación en `apps/web/src/lib/permissions.ts` y ampliación de `apps/web/tests/contracts-parity.test.ts`); actualizados `apps/mobile/src/lib/api-client.ts` (`PushDevice`, `{ ok: true; desactivados: number }`, fallback `'1.0.0'`) y `apps/mobile/app/cambiar-clave.tsx` (`unregisterCurrentPushDevice()` antes de `changePassword()`); añadido `setActor(...)` en los 6 endpoints `/api/v1/*` restantes; eliminado `2026-12-28_DRIFT_REPORT.md` tras adoptar todos sus hallazgos.
  - **Pendiente del usuario para cerrar Fase 8:**
    1. **`Gate 0` (`G0.1`, `G0.2`, `G0.4`):** aplicar migraciones `#13–#16` en Neon, purgar `src/assets/acta/firma-directora.png` del historial git, y configurar secretos en Vercel + regla lifecycle R2 de 24 h en `staging/`.
    2. **Pruebas manuales, cutover Vercel y merge:** completar cutover Vercel (`Root Directory = apps/web` + Ignored Build Step), validar instalación PWA + `/offline` y login/cambio de clave móvil vía LAN/túnel, y mergear `dev → main`.

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** cambios paralelos en los worktrees `ACTOR1` y `ACTOR2` sobre `jugotoptea-a11y/bektrack` (con propiedad estricta de archivos según `docs/ROADMAP.md`), más integración final en `bektrack` (`dev`/`main`).
- **Herramientas:** solo open-source *(excepciones activas: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`, y FCM v1 / APNs vía Expo Push Service para notificaciones móviles en Fases 8–12)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

Secuencia exacta para el usuario (detalle completo en [docs/ROADMAP.md](docs/ROADMAP.md) Fase 8; verificación local del monorepo ya en verde `169/169` + `build:web`):

1. **Completar `Gate 0` pendiente (`G0.1`, `G0.2`, `G0.4` — usuario):**
   - Despliegue en Neon (`G0.1`): `pnpm --filter @becatrack/web exec prisma migrate status && pnpm db:deploy`, confirmando preservación de `"AsignacionDependencia_becario_activa_key"`, `"ProyectoMiembro"` y `"Usuario_admin_activo"`. Validar en `/dashboard/disciplina` el caso 6 llamados = 2 actas, carga/visualización/firma de PDF y descarga Excel.
   - Purga git (`G0.2`): eliminar `src/assets/acta/firma-directora.png` del historial remoto con `git filter-repo` + re-agregar `origin` + force-push coordinado + verificar webhook Vercel.
   - Infraestructura Fase 8 (`G0.4`): configurar en Vercel `AUTH_TRUST_HOST=true`, `AUTH_URL`, `MOBILE_JWT_SECRET` (≥ 32 chars), `QR_SIGNING_SECRET` (≥ 32 chars), `EXPO_ACCESS_TOKEN`, variables `MOBILE_*`, y en Cloudflare R2 la regla lifecycle de **24 h sobre `staging/`**.
2. **Cutover Vercel y Checkpoint Final Fase 8 (usuario):** validar Preview con `Root Directory = apps/web`, probar instalación PWA + `/offline` y login/cambio de clave móvil vía LAN/túnel, aplicar `Root Directory = apps/web` + **Ignored Build Step** al mergear `dev → main`, y abrir **Fase 9 (`Paso 9.0` → `F9.1–F9.4`)**.
3. **Tareas diferidas (sin prioridad activa):** ver **Tareas Pospuestas / Backlog** en [docs/ROADMAP.md](docs/ROADMAP.md) (`P1.6`, `P1.7`, `P2.6`, `P2.9`).

# CHANGELOG.md — BecaTrack

Historial corto de cambios terminados en `jugotoptea-a11y/bektrack` (basado en el historial de commits de `main`).

---

## [Completado recientemente]

### Fase 12.5 (sin commit aún en `dev`) — Remediación Pre-Release (`D12.1–D12.10`)
- **Deep-linking push (`D12.1`):** añadido `PushNotificationDataSchema` en `packages/contracts/src/push.ts`, alineados los payloads en `horas/service.ts` (`tipo: 'horas'`) y `solicitudes-staff/service.ts` (`tipo: 'staff', id`), y añadidos alias retrocompatibles (`registro_horas`, `apoyo_staff`, `solicitudId`) en `apps/mobile/src/lib/deep-links.ts`.
- **EAS Update y permisos de cámara (`D12.2`, `D12.4`):** añadido `expo-updates` (`~29.0.20`) en `apps/mobile/package.json` y `channel` por perfil en `apps/mobile/eas.json`; acotados los textos del permiso `CAMERA` en `apps/mobile/app.json`, `apps/web/src/app/privacidad/page.tsx` y `docs/PRD.md` al escáner QR de asistencia (`ADMIN`).
- **Seed de revisión de tiendas y límites serverless (`D12.3`, `D12.5`):** reescrito `apps/web/prisma/seed-store-review.ts` bajo Opción A (rama Neon aislada, login `admin` preservando `"Usuario_admin_activo"`, activación automática de `'2026-2'` y fixtures idempotentes `Evento`/`SolicitudStaff`/`RegistroHoras`/`Proyecto`); ampliado `apps/web/vercel.json` + `maxDuration` en rutas de exportación y horario, ajustado `bodySizeLimit: '4mb'` en `apps/web/next.config.ts` y `horario/actions.ts`, y añadida partición en lotes `<= 3.5 MB` en `PdfUploadPanel.tsx` + validación cliente `<= 4 MB` en `CsvUploadPanel.tsx`.
- **Política móvil, push persistente y endurecimiento (`D12.6–D12.10`):** enforcement de `MOBILE_FORCE_UPDATE` (`426`) y `MOBILE_MAINTENANCE_MODE` (`503` + vista de mantenimiento en `apps/mobile/app/_layout.tsx`), persistencia de push token en `SecureStore` (`push-client.ts`, `cuenta.tsx`, `cambiar-clave.tsx`), fail-fast `EXPO_PUBLIC_API_URL` (`https://`) en `preview`/`production` (`api-client.ts`), timeout cancelable (`60 s`) en `uploadToPresignedR2`, cableado de `captureMobileError`, tope `<= 3` `UploadIntentR2` `PENDIENTE` por usuario + limpieza oportunista en `UploadIntentR2`/`IntentoLogin`/`SesionMovil`, retiro de 8 dependencias sin uso en `apps/web/package.json` y actualización de pruebas (`contracts.test.ts`, `api-v1-auth-push.test.ts`, `mobile-auth.test.ts`).

### Fases 9–12 (`d13c982`..`f36f6b1` en `dev`) — Olas 1–3 (`/api/v1/*`, `service.ts`, App Móvil 3 Roles) y Compliance/Release de Tiendas
- **Contratos (`packages/contracts` — `Pasos 9.0–11.0`):** creados los 13 módulos de dominio (`asistencia`, `horas`, `staff`, `disciplina`, `proyectos`, `archivos`, `dependencias`, `crm`, `periodos`, `tareas`, `semaforo`, `metricas`, `horario`), exportados en `src/index.ts` y cubiertos en `tests/contracts.test.ts`.
- **Servicios `service.ts` y API `/api/v1/*` (`apps/web` — `F9.1–F9.2`, `F10.1–F10.2`, `F11.1–F11.2`):** extraída la lógica de negocio a `modules/{asistencia,horas,solicitudes-staff,disciplina,proyectos,dependencias,crm,periodos,tareas}/service.ts`, `modules/{metricas,horario}/queries.ts`, `modules/{proyectos,asistencia}/exportar.ts` y `lib/archivos-privados.ts`; creados todos los endpoints `/api/v1/*` de Olas 1–3 y las suites `tests/api-v1-ola{1,2,3}.test.ts` (manteniendo Web-Only la ingesta masiva de horarios y el importador masivo de dependencias).
- **Cliente Móvil Expo (`apps/mobile` — `F9.3–F9.4`, `F10.3`, `F11.3`):**
  - Ampliado `src/lib/api-client.ts` y creados `src/lib/{media-compress,r2-upload,pusher-client,deep-links,crash-reporting,share-export,dates}.ts` más los componentes CUC `src/components/{icons,ui}.tsx`.
  - **Ola 1 (`BECARIO` + QR `ADMIN`):** grupo `(becario)` completo (Inicio con lote QR rotatorio de 8 tokens, Calendario, Apoyos Staff, Horas, Disciplina con excusas 2-step R2 y firma digital de actas PDF, Proyectos y detalle) y escáner QR en vivo de `ADMIN` (`(admin)/escanear/{index,[eventoId]}.tsx`) con `CameraView`, háptica y Pusher acotado a foco + `AppState`.
  - **Ola 2 (`DEPENDENCIA` + Staff/Horas `ADMIN`):** grupo `(dependencia)` completo (Inicio KPIs, Registro de horas con atajo *Hoy*, Solicitudes Staff multijornada + valoración 1–5, Calendario de Staff) y `(admin)/{staff/{index,[id]},horas/index}.tsx`.
  - **Ola 3 (Paridad `ADMIN`):** `(admin)/{_layout,index,mas}.tsx`, `eventos/{index,[id]}.tsx`, `disciplina/index.tsx`, `proyectos/{index,[id]}.tsx`, `crm/{index,[id]}.tsx`, `dependencias/index.tsx`, `periodos/index.tsx`, `tareas/index.tsx`, `metricas/index.tsx` y `horario/index.tsx` (consulta + aviso Web-Only); enrutamiento automático por rol en `app/_layout.tsx`, `app/(app)/_layout.tsx`, `app/login.tsx` y `app/cambiar-clave.tsx`.
- **Fase 12 (Tiendas y Compliance — `F12.1–F12.2`):** páginas públicas `apps/web/src/app/{privacidad,soporte}/page.tsx` enlazadas en `apps/web/src/app/page.tsx` y `apps/mobile/app/(app)/cuenta.tsx`; `apps/web/prisma/seed-store-review.ts` *(ajuste `D12.3` planificado en `Fase 12.5` antes de revisión)*; `apps/mobile/app.json` con plugin/permisos `expo-camera`, `runtimeVersion: appVersion` y `updates`; guía operativa móvil integrada en `docs/SDD.md` §10.7 y documentación canónica sincronizada tras auditoría drift + `egm-review-loop` (2026-12-28, con plan `Fase 12.5` `D12.1–D12.10` en `docs/SDD.md` §10.6 y `docs/ROADMAP.md`). *(Archivo no canónico `docs/MOBILE_RELEASE.md` consolidado en `docs/SDD.md` §10.7 y eliminado.)*

### Fase 8 (`c374b2f`) — Corte monorepo `pnpm@9` (`Paso 8.0a`), limpieza `G0.3` y reconciliación `F8.7`
- **Limpieza `G0.3`:** eliminados `.github/workflows/deploy.yml` (EC2 legacy) y `apps/web/src/modules/horario/horario.css` (archivo huérfano sin imports).
- **Corte estructural monorepo `pnpm@9` (`Paso 8.0a` — archivos del repositorio):**
  - Reubicado Next.js en `apps/web/` (`@becatrack/web`, `package.json`, `next.config.ts` con `outputFileTracingRoot` + `transpilePackages: ['@becatrack/contracts']`, `eslint.config.mjs` con fronteras y `vitest.config.ts` con alias `@becatrack/contracts`) y retirado `package-lock.json`.
  - Creados en raíz `package.json`, `pnpm-workspace.yaml`, `.npmrc` (`node-linker=isolated`, `shamefully-hoist=false`) y `eslint.boundaries.mjs`; actualizado `.gitignore` para subcarpetas del monorepo.
  - Creados manifiestos faltantes en `packages/contracts/` (`package.json`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`) y `apps/mobile/` (`package.json` Expo SDK 54 + `react@19.1.0`, `tsconfig.json`, `app.json` con `"version": "1.0.0"`, `metro.config.js`, `eslint.config.mjs`).
  - Actualizado `.github/workflows/ci.yml` (`[dev, main]`, `pnpm@9`, jobs `prisma-guard` con verificación anti-`DROP INDEX` ignorando comentarios SQL, `contracts`, `web` y `mobile`).
- **Reconciliación post-merge `F8.7` (`F8.7.1–F8.7.4`):**
  - Alineados `SemverLikeSchema` y `.max(512)` en `packages/contracts/src/auth.ts` y ampliado `packages/contracts/tests/contracts.test.ts`.
  - Retirado `apps/web/src/lib/contracts-bridge.ts`, cableado `@becatrack/contracts` en los 14 archivos consumidores de `apps/web/`, unificado `apps/web/src/lib/permissions.ts` como re-exportación directa desde `@becatrack/contracts`, y ampliada la cobertura de `apps/web/tests/contracts-parity.test.ts`.
  - Corregido `apps/mobile/src/lib/api-client.ts` (tipos `PushDevice` y `{ ok: true; desactivados: number }`, fallback `getAppVersion()` a `'1.0.0'`) y `apps/mobile/app/cambiar-clave.tsx` (`unregisterCurrentPushDevice()` antes de `changePassword()`, con restauración en error/sesión rotada).
  - Añadido `setActor(...)` en los 6 endpoints autenticados restantes (`auth/login`, `auth/refresh`, `auth/me`, `cuenta/password`, `push/prueba`, `realtime/pusher/auth`); `meta/client-policy` permanece público.
  - Adoptados los hallazgos de auditoría documental y eliminados los archivos temporales de reporte (`AGENTS.md` §4).
- **Verificación monorepo completada:** `pnpm install` (`pnpm-lock.yaml`), `pnpm prisma:validate`, `pnpm typecheck` (`3/3`), `pnpm lint` (`3/3`, 0 errores), `pnpm test` (**169/169**: `9/9` en `@becatrack/contracts` + `160/160` en `@becatrack/web`) y `pnpm build:web` en verde (incluye fix de `.refine` redundante post-`.transform` para `zod@3.24.2` en `apps/web/src/modules/solicitudes-staff/actions.ts`).
- **Pendiente del usuario:** `Gate 0` (`G0.1` Neon `#13–#16`, `G0.2` purga firma git, `G0.4` secretos Vercel + lifecycle R2 `staging/`), pruebas manuales PWA/móvil, cutover Vercel (`Root Directory = apps/web`) y merge `dev → main`.

### `8c6dc50` (`557e485` + `e519e6c`) — Fase 8: Merge octopus `ACTOR 1` + `ACTOR 2` en `dev`
- **`ACTOR 1` (`557e485` — `F8.1–F8.4b` en layout raíz con puente temporal `src/lib/contracts-bridge.ts`):**
  - **Esquema y Migración #16:** `prisma/schema.prisma` (**31 modelos, 16 enums**), `prisma/migrations/20261229000100_mobile_auth_push_ratelimit/migration.sql` (`Usuario.tokenVersion`, `SesionMovil`, `DispositivoPush` con backfill idempotente desde `Usuario.expoPushToken`, `IntentoLogin`, `UploadIntentR2`, preservando los 3 índices parciales) y `src/lib/db.ts` (`CURRENT_SCHEMA_VERSION = 'v14-mobile-auth-push'`, singleton cacheado también en producción).
  - **Seguridad, Auth, QR v2, R2 y Push:** `src/lib/limite-intentos.ts` migrado a PostgreSQL (`IntentoLogin`, async) + `src/lib/acceso.ts` (`verificarAccesoConContexto`), `src/lib/estado-usuario.ts` (`tokenVersion`, `debeCambiarClave`, `becarioId`, `dependenciaId`), `src/lib/mobile-auth.ts` (Access JWT 15 min + Refresh opaco 30 d rotatorio con revocación de familia por reuso), `src/lib/api-guards.ts` (`requireApiActor`, `403 PASSWORD_CHANGE_REQUIRED`, CSRF cookie), `src/modules/asistencia/token.ts` (formato v2 con `nbfMs`, `QR_SIGNING_SECRET`, lote de 8 tokens y manejo `no_vigente` en `procesar-escaneo.ts`), `src/lib/{service-result,logger,post-response,api-v1,push-transport,pusher-auth,contracts-bridge}.ts`, `src/lib/r2.ts` (URLs prefirmadas GET/PUT SigV4, `HEAD`, `Range`, `CopyObject`), `src/lib/r2-quota.ts` (`UploadIntentR2` + `obtenerUsoProyectosR2`) y `src/modules/cuenta/service.ts` (revocación de sesiones móviles en cambio de clave, dependencias y CRM).
  - **API `/api/v1/*` y retiro de `/api/mobile/*`:** creadas las 10 rutas `src/app/api/v1/{auth/{login,refresh,logout,me},cuenta/password,push/{dispositivos,prueba},realtime/pusher/auth,health,meta/client-policy}/route.ts`; eliminadas las 5 rutas legacy `src/app/api/mobile/**`; añadidas `tests/api-v1-auth-push.test.ts` y `tests/contracts-parity.test.ts` (**18 suites en `tests/`**); actualizado `.env.example` y `docs/SDD.md`.
  - **PWA instalable (`F8.4b`):** creados `src/app/manifest.ts`, `public/sw.js` (`network-only` en `/api/*`, `/dashboard/*` y cross-origin/R2), `public/icons/icon-{192,512,maskable-512}.png`, `src/app/offline/page.tsx`, `src/components/pwa/PwaRegister.tsx`, `PwaRegister`/`viewport.themeColor` en `src/app/layout.tsx` y cabeceras `/sw.js` en `next.config.ts`.
- **`ACTOR 2` (`e519e6c` — `Paso 8.0b` + `F8.5` + `F8.6`):**
  - **`Paso 8.0b` (`packages/contracts/`):** creados `src/{enums,errors,common,permissions,auth,push,meta,index}.ts` y `tests/contracts.test.ts` usando exclusivamente `zod` puro y `TextEncoder` (16 enums canónicos de Prisma, catálogo cerrado `ErrorCode`, sobres `{ data, meta? }` / `{ error }`, `LoginRequestSchema` aceptando `'admin'`, validación UTF-8 ≤ 72 bytes para bcrypt, `ChangePasswordResponseSchema.session?`, push Expo/FCM, `PusherAuthResponseSchema` y paridad de permisos/rutas).
  - **`F8.5` (`apps/mobile/`):** creados `eas.json`, `src/theme/tokens.ts` (paleta oficial CUC), `src/lib/{auth-store,query-client,api-client,push-client}.ts` (tokens en `expo-secure-store`, refresh single-flight en `401`, sync `403 PASSWORD_CHANGE_REQUIRED`, hook `426 APP_UPDATE_REQUIRED`, registro push seguro fuera de Expo Go) y pantallas Expo Router `app/{_layout,login,cambiar-clave,actualizacion-requerida}.tsx` + `app/(app)/{_layout,cuenta}.tsx`.
  - **`F8.6` (documentación + auditoría post-merge):** actualizados `README.md`, `docs/PRD.md`, `docs/SDD.md`, `docs/ROADMAP.md`, `CONTEXT.md` y `CHANGELOG.md`; hallazgos de auditoría adoptados y resueltos en `F8.7`.

### `fc44af8` — Aislamiento estricto por periodo académico y tabla filtrable de Registro de horas
- Aplicado aislamiento estricto por `periodoId` en `apoyos-staff`, `conteo-horas`, `crm`, `disciplina`, `eventos`, `metricas`, `dashboard`, `proyectos` (`/carga` y exportar), `registro-horas`, `/api/mobile/becario/resumen`, `lib/periodo.ts` y queries de asistencia/horas/proyectos/staff.
- Añadida `TablaRegistroHoras.tsx` filtrable para `ADMIN` y migración #15 `prisma/migrations/20261228000200_periodos_backfill_legacy/migration.sql` *(pendiente verificar/aplicar en Neon en `Gate 0`)*.

### `6a84089` / `9fd89ff` — Fase 7 (`F7.1–F7.3`, `refactor/disciplina` mergeada en `main`; pendiente `F7.4` en Neon)
- Corregida la invariante `3 llamados = 1 acta` (`WHERE_ACTA_EMITIDA_ACTIVA` + `cupoLegacy`) en `src/modules/disciplina/reglas.ts` y `actions.ts`.
- Retirados por completo `PlantillaActa`, `pdf-lib`, `@pdf-lib/fontkit`, `plantillas.ts`, `acta-pdf.ts`, `acta-config.ts`, `/api/disciplina/actas/preview`, `src/assets/*`, `ACTA_FIRMA_R2_KEY` y `outputFileTracingIncludes`.
- Migración #14 `prisma/migrations/20261228000100_actas_pdf_r2/migration.sql` (`CURRENT_SCHEMA_VERSION = 'v13-actas-pdf-r2'`), actas PDF privadas en R2 (cuota compartida de 2 GB con `Excusa`), `visibleBecario`, firma digital `firmarActaBecario`, vistas Excel + `GET /api/disciplina/exportar` (`queries.ts`, `exportar.ts`) y suites actualizadas.

### `d5da468` — Fase 6 (multi-orden y modales para CRM y Proyectos)
- Creado `src/lib/tabla-orden.ts` + `tests/tabla-orden.test.ts` y habilitado multi-orden con badges y chips removibles en CRM, Conteo de horas (`TablaConteoHoras.tsx`) y Dependencias (`TablaDependencias.tsx`).
- Reemplazado `ModalHitosBecario.tsx` por `FichaBecarioDetalle.tsx` + `ModalFichaBecario.tsx` en **Ver ficha** (manteniendo **Gestionar** intacto); corregido scrollbar vertical en `PestañasProyecto`.
- Añadido modal central interceptado en Proyectos (`ProyectoDetalleView.tsx`, `ModalRutaProyecto.tsx`, `@modal/(.)[id]/page.tsx` excluyendo `/carga`).

### Fase 5 (`b9ce98e`, `f4de11c`, `f227950` — mergeada en `main`; `PlantillaActa`/`pdf-lib` retirados posteriormente en Fase 7)
- Mergeados `ACTOR1` (`86477cc`) y `ACTOR2` (`001c22e`) en `dev` sobre `main` (`08347b3`), más cierre `F5.7` (`f4de11c`) mergeado en `main` (`f227950`):
  - **Esquema y migración #13:** `prisma/migrations/20261227000100_actas_plantillas/migration.sql` (`PlantillaActa`, `ActaLlamado`, columnas de emisión/snapshot/revocación en `ActaCompromiso`, posteriormente reemplazada por migración #14 en Fase 7).
  - **Frontend / UX:** rediseño de `disciplina/` (3 pestañas y modales), retiro de promedios en `crm/`, `ModalRegistroHoras.tsx`, layout 40%/60% en `solicitudes-staff/`, `MiQr` a la izquierda en Inicio, limpieza de `conteo-horas/`, y migración de los 7 componentes de `horario/` a Tailwind v4 *(el archivo huérfano `horario.css` fue retirado posteriormente en `Gate 0` `G0.3`)*.

### `b615e44` — Fase 4 mergeada en `main` (Ajustes UX, operativos y `AsignacionDependencia` temporal)
- Implementadas y mergeadas en `main` **Etapas 1–4 + pulidos menores** (**14/14 suites, 113/113 pruebas en verde**):
  - **Etapa 1:** migración `20261226000100_asignacion_dependencia_temporal` (`periodoId`, `fechaInicio`, `fechaFin`, `motivoCambio`, índice único parcial + `CHECK`), `CURRENT_SCHEMA_VERSION = 'v11-asignacion-dependencia-temporal'`, `trasladarBecarioDependencia`, filtros `fechaFin: null`, `FormSeguimiento.tsx` + `agregarSeguimiento` con lock `pg_advisory_xact_lock`, y columna `Dependencia` reemplazando `Estado` en `TablaCrmBecarios.tsx`.
  - **Etapa 2:** `MiQr` en Inicio (`/dashboard`), retiro de métricas Staff en `/dashboard/conteo-horas`, `PanelDisciplinaBecario.tsx` con desmontaje condicional de `FormExcusa.tsx`, y `VistaEventosBecario.tsx` en `/dashboard/eventos`.
  - **Etapa 3:** botón `"Hoy"` y label `"Cantidad de horas realizadas"` en `FormRegistro.tsx`; `calcularValoracionPendiente` y layout asimétrico con `<dialog>` ancho `1–5` en `BandejaSolicitudesStaff.tsx`.
  - **Etapa 4:** orden `Crear → Calendario → Reuniones activas` en `eventos/page.tsx`, `TablaDependencias.tsx` con `FiltroColumnaExcel.tsx`, armonización visual de `proyectos/*` y `HorarioWorkspace.tsx`, y nuevas pruebas en `tests/dependencias.test.ts` + `tests/crm-crud.test.ts`.
- Aplicada en Neon la migración `20261226000100_asignacion_dependencia_temporal` (**12/12 migraciones al día**) y regenerado Prisma Client.
- Completados los pulidos menores de Fase 4 (`FormDependencia.tsx`, títulos `<h1>` en `crm`, `metricas`, `periodos` y `registro-horas`, `PanelDisciplinaBecario.tsx`, selector 2 pasos en `FormExcusa.tsx`, limpieza de `"(máx. 500)"` en `FormRegistro.tsx` y badge `"Valoración pendiente"` en `BandejaSolicitudesStaff.tsx`).

### `b004e16` (`f525591` → `141fc47`) — Proyectos MVP + v1.1, pulido UI/UX, Pusher privado y hardening `R1/R2` + `H1/H2`
- Implementados Proyectos MVP + v1.1 (`P1.1–P1.5` y `P2.1–P2.5`), Pusher canales privados (`P2.7`), métricas ampliadas/`README.md` (`P2.8`), `src/lib/proyectos-etiquetas.ts`, `reordenarEtapa` (Subir/Bajar) y correcciones de auditoría de Proyectos (`vincularMiembro` historial real, `validarUrlExterna` IPv6, pre-chequeo de cuota en `subirEvidencia`, pertenencia en `crearProyectoTarea`).
- Aplicadas en Neon las migraciones `20261224000400_proyectos_mvp` y `20261224000500_proyecto_tareas` (**11/11 migraciones al día**, **106/106 pruebas pasando**).
- **Pulido UI/UX (2026-12-24):** 4.ª pestaña `Gestión` (solo `ADMIN`) en `/dashboard/proyectos/[id]`, `Sidebar.tsx` (`Cerrar sesión` en una línea con rol en `title`, `proyectos` encima de `tareas`), CRM (`Periodo Lectivo` → `Estado`, visual `Desvinculado` y selector bloqueado cuando `!b.activo`, `GestionBecario` panel fijo centrado y feedback corregido), etiquetas y badges semánticos en `Disciplina` y `Tareas`, y contraste WCAG + responsividad en `Horario`.
- Integrado el plan de Refactorización y Limpieza (`R1.1–R1.3` / `R2.1–R2.3`, tras 2 iteraciones Goldfish) en `docs/SDD.md`, `docs/ROADMAP.md` y `CONTEXT.md`. Eliminado el borrador temporal `design_draft_refactor.md`.
- Ejecutados bloques completos de **ACTOR 1** (`R1.1–R1.3`, `H1.1–H1.4`) y **ACTOR 2** (`R2.1–R2.3`, `H2.1–H2.3`): `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `sanitizarNombreArchivo` + fix OOXML en `r2.ts`, `attachment` en `excusas/soporte`, authz `ADMIN` en Proyectos, bypass de caché en Vercel (`estado-usuario.ts`), hardening de Disciplina/Staff/Dependencias/CRM/Horario/QR, `EstadoMensaje`, `<dialog>` en `GestionBecario` y `PanelDisciplinaAdmin`, `ModalDetalleEvento.tsx`, `horario.css`, Sidebar agrupado + `Métricas`, a11y básica y pruebas actualizadas.

### Documentación y BD (posterior a `a96d4a9`, pendiente de commit)
- Verificada la suite completa (`prisma validate`, `tsc --noEmit`, **68/68 pruebas en verde**).
- Sincronizada la BD Neon (`neondb`) sin pérdida de datos: aplicados `Tarea.becarioId` + FK, `LlamadoAtencion_becarioId_jornadaStaffId_key` y `Dependencia_email_key` (`LOWER(TRIM(email))`), y marcada la línea base de las 9 migraciones en `_prisma_migrations` (`Database schema is up to date!`).
- Promovido el diseño cerrado del **Módulo de Gestión y Seguimiento de Proyectos** (tras revisión Goldfish de 4 lentes) a `docs/PRD.md`, `docs/SDD.md`, `docs/ROADMAP.md` (dividido sin solapamiento entre `ACTOR 1` y `ACTOR 2`) y `CONTEXT.md`. Eliminado el archivo temporal `concepts_brief.md`.

### `a96d4a9` — Cierre técnico de Bloques A/B y correcciones de auditoría (`ACTOR 1` y `ACTOR 2`)
- **Esquema y migraciones:** `20261224000100_bloque_a/`, `20261224000200_bloque_b/` y `20261224000300_dependencia_email_unique/` (`Dependencia.email @unique`, pre-chequeo `LOWER(TRIM(email))`, backfill y rollback; retirado `@@index([email])`). `CURRENT_SCHEMA_VERSION = 'v8-dependencia-email-unique'` en `src/lib/db.ts`.
- **Dependencias y periodos (`ACTOR 1`):** `guardarDependencia` distingue conflicto `nombre` vs. `email` (e inactiva); `alternarActiva` renombra parámetro a `desactivar: boolean`; `importar.ts` detecta colisiones de correo (BD/archivo) y confirma con Zod + rollback atómico `P2002`; `src/lib/periodo.ts` elimina `'2026-2'` y auto-activación silenciosa e incorpora `obtenerPeriodoActivoOpcional()` en `obtenerPeriodosVisibles()` y `/dashboard/periodos`.
- **API, validaciones y limpieza (`ACTOR 2`):** eliminados `src/modules/staff/actions.ts`, `FormStaff.tsx` y `eventosStaff` en `GET /api/mobile/becario/resumen`; validada fecha calendario real `YYYY-MM-DD` y bloqueadas fechas pasadas en `America/Bogota` solo para `DEPENDENCIA` en `crearSolicitudStaff`; limpiados `horas/queries.ts` y `asistencia/queries.ts`.
- **Cierre técnico y pruebas:** `HoraEventoSchema` (`HH:mm`), `criterioConvocatoria` fallback fix, `cerrarJornadaStaff` + `/dashboard/solicitudes-staff/jornadas/[id]`, `Tarea.becarioId`, `tests/cierre-tecnico.test.ts` y `tests/auditoria-hallazgos.test.ts`.
- **Documentación:** consolidados `docs/PRD.md`, `docs/SDD.md`, `docs/ROADMAP.md` (`ACTOR 1` / `ACTOR 2`), `CONTEXT.md` y eliminados los `.md` temporales/obsoletos.

### `87916c9` — UI/UX responsive, barras de desplazamiento suaves y vista de inicio de becarios
- Suavizadas las barras de desplazamiento a nivel global (`src/app/globals.css`: `scroll-behavior: smooth`, `scrollbar-gutter: stable`, scrollbars delgadas y translúcidas para Chromium/Edge/Safari y Firefox, respetando `prefers-reduced-motion`).
- Añadidas utilidades `.scrollbar-sidebar` (thumb blanco translúcido y `overscroll-behavior: contain` para el menú lateral `#A3161A`) y `.scrollbar-subtle` para tablas y modales.
- Mejorados estados de foco (`:focus-visible`, rings suaves en inputs de login), selección de texto (`::selection`) y micro-interacciones (`active:scale`, hover lift, `tabular-nums` en métricas y transición `ease-out` en `BarraProgreso.tsx`).
- Archivos actualizados: `globals.css`, `page.tsx`, `login/page.tsx`, `dashboard/page.tsx`, `Sidebar.tsx`, `SidebarShell.tsx`, `BarraProgreso.tsx`.

### `48d88c6` — Bloque A y Bloque B completos (periodos, disciplina con R2 e importador)
- **Periodo Académico Global (`PeriodoAcademico`):** gestión en `/dashboard/periodos` con periodo activo único y matriz de visibilidad por rol (`ADMIN`, `BECARIO`, `DEPENDENCIA`), helpers en `src/lib/periodo.ts`.
- **Módulo Disciplinario (`/dashboard/disciplina`):** `Excusa` radicada por `Becario` con soporte privado en Cloudflare R2 (`src/lib/r2.ts` y `GET /api/excusas/[id]/soporte`, límite 3 MB por archivo / 9.5 GB global), `LlamadoAtencion` al cerrar asistencia de reuniones (`Evento`), `ActaCompromiso` automática cada 3 llamados vigentes y reversión a `ANULADA` ante excusa aprobada o levantamiento.
- **Importador Masivo de Dependencias (`src/modules/dependencias/importar.ts` + `ImportadorDependencias.tsx`):** carga CSV/Excel en dos fases (análisis con `csv-parse`/`exceljs` y confirmación caso por caso) con sanitización contra formula injection.
- Actualizado `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts` a `'v7-bloque-b-periodos-disciplina-r2'`.

### `70b8f5f` — Bloque A (calendario, horas extendidas, CRM académico y docs)
- **Calendario unificado (`/dashboard/eventos`):** `Evento.horaFin`, `Evento.estado` (`ACTIVA | CANCELADA` conservando escaneos QR), `editarEvento`, `reactivarEvento` y lista congelada de convocados (`EventoConvocado`).
- **Servicio Social extendido (`RegistroHoras`):** `diasSemana`, `responsable`, `calificacion` (1–5), `comentario`, tope de 500 h, `estado @default(APROBADO)` y regla `Dependencia.esInstitucional` para `Directiva OP-A`.
- **CRM extendido (`Becario`):** `municipio` sincronizado hacia `Student`, `nivelIngles` y modelo `PromedioAcademico` por semestre y corte.
- Reorganización inicial de la documentación en `docs/PRD.md`, `docs/SDD.md`, `docs/ROADMAP.md` y `CONTEXT.md`.

### `e9a23d1` — Tiempo real, push y pulido de UI
- Integrados WebSockets con **Pusher Sandbox** (`src/lib/pusher.ts`, implementado con `fetch` + `node:crypto`).
- Integradas **Expo Push Notifications** (`src/lib/expo-push.ts`).
- Reemplazados los `<select>` nativos restantes por selectores reutilizables.
- Suite de pruebas ejecutada en verde.

### `7668984` — CRM Excel, Dashboard, sidebar colapsable y reglas de horas/Staff
- Añadidos autofiltros estilo Excel por columna en CRM (`FiltroColumnaExcel.tsx`).
- Añadida barra lateral colapsable en escritorio y móvil (`SidebarShell.tsx`).
- Creada sección de Dashboard (`/dashboard/metricas`).
- Personalizadas vistas por rol (`Directiva OP-A`, `Becario`, `Dependencia`).
- Configurado registro directo de horas de Servicio Social (sin aprobación).
- Cambiada la métrica **Apoyos Staff** a cantidad (no horas).
- Prefiltro de día + hora inicio/fin al abrir **Horario y Disponibilidad** desde solicitudes de Staff.

### `9ab2328` — Apoyos Staff, Directiva OP-A y modales centrales
- Sección especial de **Apoyos Staff** para `Becario`.
- Etiquetado del rol `ADMIN` como **Directiva OP-A** (`ETIQUETA_ROL`).
- Ventanas centrales para asignación de becarios (`PanelAprobacionStaff.tsx`).
- Selectores buscables y enlaces prefiltrados a horario.

### `333966b` — Eventos QR unificados, semáforo, valoración Staff y CRUD de usuarios
- Unificación de reuniones y asistencia QR en `/dashboard/eventos` (`Evento`).
- Tablero de tareas con semáforo determinista (`/dashboard/tareas`).
- Valoración Staff 1–5 para dependencias (`TablaEvaluacionStaff.tsx`).
- CRUD de usuarios.

### `404e9f3` / `629dd3e` / `4b76d85` — Base del SaaS
- Esquema Prisma sobre PostgreSQL, autenticación, CRM de becarios con vista detalle, CI y API móvil.

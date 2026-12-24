# CHANGELOG.md — BecaTrack

Historial corto de cambios terminados en `jugotoptea-a11y/bektrack` (basado en el historial de commits de `main`).

---

## [Completado recientemente]

### Working tree (pendiente de commit) — Cierre técnico y consolidación documental de auditoría
- Generadas las migraciones SQL versionadas `prisma/migrations/20261224000100_bloque_a/` y `prisma/migrations/20261224000200_bloque_b/` (preservan escaneos legacy y asociaciones históricas de `Tarea`).
- Añadida validación estricta de horario `HH:mm` con `HoraEventoSchema` (`src/modules/asistencia/horario.ts`) conectada a `EventoUnificadoSchema`.
- Ajustado el fallback legacy de convocatoria en `src/modules/asistencia/queries.ts` (`criterioConvocatoria !== null` / `null`) para no abrir reuniones con convocatoria explícitamente vacía.
- Implementado cierre de jornadas de Staff (`cerrarJornadaStaff` en `src/modules/disciplina/actions.ts`), `@@unique([becarioId, jornadaStaffId])` en `LlamadoAtencion`, ruta `/dashboard/solicitudes-staff/jornadas/[id]` y enlace desde `CalendarioEventos.tsx`.
- Añadida relación `Tarea.becarioId` (`onDelete: Restrict`) y `Becario.tareasLegacy` en `prisma/schema.prisma`.
- Añadidas pruebas automatizadas de Bloque A y B en `tests/cierre-tecnico.test.ts`.
- Integrado el diseño cerrado de los 9 hallazgos confirmados de auditoría (tras 1 iteración de Goldfish Review) en `docs/SDD.md`, `docs/PRD.md`, `docs/ROADMAP.md` (dividido en `ACTOR 1` y `ACTOR 2`) y `CONTEXT.md`.
- Eliminados archivos `.md` temporales/obsoletos (`2026-12-19_DRIFT_REPORT.md`, `2026-12-24_DRIFT_REPORT.md`, `CONTEXT-AGENT.md`, `design_draft_auditoria.md` y `goldfish_review_report.md`).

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

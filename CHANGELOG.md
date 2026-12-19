# CHANGELOG.md — BecaTrack

Historial corto de cambios terminados en `jugotoptea-a11y/bektrack` (basado en el historial de commits de `main`).

---

## [Completado recientemente]

### Rama `diseño` (pendiente de commit) — Pulido UI/UX y barras de desplazamiento suaves
- Suavizadas las barras de desplazamiento a nivel global (`src/app/globals.css`: `scroll-behavior: smooth`, `scrollbar-gutter: stable`, scrollbars delgadas y translúcidas para Chromium/Edge/Safari y Firefox).
- Añadidas utilidades `.scrollbar-sidebar` (thumb blanco translúcido y `overscroll-behavior: contain` para el menú lateral `#A3161A`) y `.scrollbar-subtle` para tablas y modales.
- Mejorados estados de foco (`:focus-visible`, rings suaves en inputs de login), selección de texto (`::selection`) y micro-interacciones (`active:scale`, hover lift, `tabular-nums` en métricas y transición `ease-out` en `BarraProgreso.tsx`).
- Archivos actualizados: `globals.css`, `page.tsx`, `login/page.tsx`, `dashboard/page.tsx`, `Sidebar.tsx`, `SidebarShell.tsx`, `BarraProgreso.tsx`.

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

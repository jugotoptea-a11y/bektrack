# ROADMAP — Fases y Tareas Divididas (BecaTrack)

Vista macro de lo completado y reparto de trabajo **sin solapamiento** entre **ACTOR 1** y **ACTOR 2**.  
Para el estado diario ver [CONTEXT.md](../CONTEXT.md); para detalle técnico ver [SDD.md](SDD.md).

---

## Completado (Base, Bloques A/B, UI, Cierre Técnico y Auditoría)

- [x] **Fase 0 — Base operativa:** Auth multicapa, RBAC (`Directiva OP-A`, `Becario`, `Dependencia`), CRM Excel, Horario y Disponibilidad, Solicitudes Staff multijornada, Eventos QR, Servicio Social directo, `/dashboard/metricas`, Pusher Sandbox y Expo Push.
- [x] **Fase 1 — Bloque A (`70b8f5f`, `48d88c6`):** Calendario unificado (`Evento.horaFin`, `CANCELADA`, `EventoConvocado`), `RegistroHoras` extendido (`diasSemana`, `responsable`, `calificacion` 1–5, `comentario`, tope 500 h, regla `esInstitucional`), CRM extendido (`municipio` sincronizado a `Student`, `nivelIngles`, `PromedioAcademico`).
- [x] **Fase 2 — Bloque B (`48d88c6`):** `PeriodoAcademico` (`/dashboard/periodos`), módulo disciplinario (`/dashboard/disciplina` con Cloudflare R2 y reversión de `ActaCompromiso`), importador masivo CSV/Excel en dos fases.
- [x] **Fase 2.5 — UI/UX Responsive (`87916c9`):** barras de desplazamiento suaves (`globals.css`), micro-interacciones y vista overview para becarios.
- [x] **Bloque de Cierre Técnico y Auditoría (`a96d4a9`):** migraciones `20261224000100_bloque_a/`, `20261224000200_bloque_b/` y `20261224000300_dependencia_email_unique/`, `CURRENT_SCHEMA_VERSION = 'v8-dependencia-email-unique'`, `HoraEventoSchema`, `cerrarJornadaStaff`, `guardarDependencia`/`importar.ts`, `obtenerPeriodoActivoOpcional()`, retiro de `staff/actions.ts`, `FormStaff.tsx` y `eventosStaff`, validación `DEPENDENCIA`/`ADMIN` en solicitudes Staff, limpieza de queries y suites `cierre-tecnico.test.ts` + `auditoria-hallazgos.test.ts` (**68/68 pruebas en verde** y Neon BD sincronizada con `_prisma_migrations`).

---

## Fase 3 — Gestión y Seguimiento de Proyectos y Evolución *(Reparto sin Solapamiento)*

> Cada archivo y tarea pertenece exclusivamente a un solo actor para permitir trabajo en paralelo sin conflictos de merge.

### ACTOR 1 — Esquema, Migraciones, Cuota R2, Backend y API Privada de Proyectos

#### Tanda 1: Proyectos MVP *(Mergeado en `main` — `b004e16`)*
- [x] **P1.1 — Esquema Prisma y migración de Proyectos:**
  - Archivos: `prisma/schema.prisma`, `prisma/migrations/20261224000400_proyectos_mvp/migration.sql`, `src/lib/db.ts`.
  - Creados enums `EstadoProyecto`, `RolProyecto`, `EstadoEtapa` y modelos `Proyecto` (incluyendo `justificacionCierre`, `archivado`), `ProyectoMiembro` (índice único parcial `WHERE activo = true`), `ProyectoEtapa` y `ProyectoArchivo` (+ relaciones inversas en `PeriodoAcademico`, `Becario`, `Usuario`).
- [x] **P1.2 — Cuota R2 compartida atómica (`pg_advisory_xact_lock`) y MIME de proyectos:**
  - Archivos: `src/lib/r2-quota.ts`, `src/lib/r2.ts`, `src/modules/disciplina/actions.ts`.
  - Reserva atómica con `pg_advisory_xact_lock` (**2 GB `Excusa` / 7.5 GB `ProyectoArchivo`**), `radicarExcusa` migrada, `MIMES_PERMITIDOS_PROYECTO`, `verificarMagicBytes` y logging de errores en `eliminarObjetoR2()`.
- [x] **P1.3 — Lógica de servidor y permisos por proyecto:**
  - Archivos: `src/modules/proyectos/actions.ts`, `src/modules/proyectos/queries.ts`, `src/modules/proyectos/auth.ts`, `src/lib/proyectos-etiquetas.ts`.
  - `requireProjectRole`, CRUD/archivado, historial real en `vincularMiembro` (crea fila nueva al re-vincular inactivo), 4 etapas plantilla, `reordenarEtapa` (Subir/Bajar), transiciones de revisión, `FINALIZADO` con `justificacionCierre`, `validarUrlExterna` (`https:`, sin IPv4/IPv6 privados), pre-chequeo + reserva atómica R2 y limpieza con `eliminarObjetoR2()`.
  - `src/lib/proyectos-etiquetas.ts`: etiquetas legibles en español y clases semánticas para estados de proyecto, rol, etapa y tarea (reutilizado en Proyectos y Tareas).
- [x] **P1.4 — Descarga privada autenticada de evidencias y hardening de soporte `Excusa`:**
  - Archivos: `src/app/api/proyectos/archivos/[id]/route.ts`, `src/app/api/excusas/[id]/soporte/route.ts`.
  - `auth()`, `obtenerEstadoUsuario(userId)`, rechazo de registros solo `urlExterna`, autorización `ADMIN`/miembro activo, sanitización `filename`, `nosniff` y `private, no-store`.

#### Tanda 2: Proyectos v1.1 (Backend) *(Mergeado en `main` — `b004e16`)*
- [x] **P1.5 — Modelo y acciones de `ProyectoTarea`:**
  - Archivos: `prisma/schema.prisma`, `prisma/migrations/20261224000500_proyecto_tareas/migration.sql`, `src/lib/db.ts`, `src/modules/proyectos/tareas.ts`.
  - Tabla `ProyectoTarea` independiente, `EstadoTarea` + `VENCIDA` calculada, validación de pertenencia (`asignadoAId` miembro activo y `etapaId` del proyecto), y `CURRENT_SCHEMA_VERSION = 'v10-proyecto-tareas'` en `src/lib/db.ts`.

#### Bloque Refactorización y Hardening de Auditoría *(ACTOR 1 — Mergeado en `main` — `b004e16`)*
- [x] **R1.1 — Centralizar fechas `America/Bogota` (`src/lib/fechas.ts`):**
  - Creado `src/lib/fechas.ts` (100% puro sin `zod`: `fechaYmdBogota`, `hoyBogotaYmd`, `esFechaCalendarioValida`, `parseFechaBogota` con soporte `datetime-local` `-05:00`, `finDeHoyBogota`) y aplicado en `proyecto-fechas.ts`, `asistencia/{queries,actions}.ts`, `horas/actions.ts`, `solicitudes-staff/actions.ts`, `proyectos/{actions,tareas}.ts`, `disciplina/actions.ts` y `tareas/actions.ts`.
- [x] **R1.2 — Centralizar sanitización y corregir *magic bytes* en `src/lib/r2.ts`:**
  - Añadido `sanitizarNombreArchivo(nombre, maxLen = 200)` y corregidos pares OOXML/ZIP (`0x03 0x04`, `0x05 0x06`, `0x07 0x08`) en `src/lib/r2.ts`, reutilizado en `disciplina/actions.ts`, `proyectos/actions.ts`, `excusas/[id]/soporte` y `proyectos/archivos/[id]`.
- [x] **R1.3 — Helper de autenticación API (`src/lib/api-guards.ts`):**
  - Creado `src/lib/api-guards.ts` (`requireApiUser` + `CABECERAS_DESCARGA_PRIVADA`) y aplicado en los 5 endpoints (`excusas/soporte` con `Content-Disposition: attachment`, `proyectos/archivos`, `proyectos/exportar`, `eventos/[id]/exportar`, `pusher/autorizar`).
- [x] **H1.1 — Seguridad y Authz Backend (Auditoría 2026-12-26):**
  - Revalidación de `obtenerEstadoUsuario` en acciones/ramas `ADMIN` de `proyectos/{actions,tareas}.ts` sin `redirect()` (`sesionAdmin()`), `.max(2048)` en `validarUrlExterna`, bypass de caché local en Vercel (`process.env.VERCEL !== '1'`) en `src/lib/estado-usuario.ts` y fix de `requireMobileUser` (`!dependencia?.activa`). *(Nota histórica: `limite-intentos.ts` permaneció en memoria en `b004e16` y fue migrado a PostgreSQL `IntentoLogin` en Fase 8 `F8.2`.)*
- [x] **H1.2 — Integridad, Concurrencia y Cascadas (Disciplina, Staff, Dependencias, CRM, Asistencia):**
  - `disciplina/actions.ts`: `verificarMagicBytes`, exclusión mutua y pertenencia de `eventoId`/`jornadaStaffId` en `radicarExcusa`; `pg_advisory_xact_lock` en `reconciliarActasEnTx`; transiciones atómicas (`updateMany`) en `revisarExcusa`, `levantarLlamado` y `marcarActaFirmada`; `{ timeout: 20_000 }` y captura `P2002` en cierres de asistencia/Staff.
  - Staff y Dependencias: diff incremental que preserva evaluaciones + validación de `jornadaId`/becarios activos en `aprobarSolicitudStaff`; bloqueo de rechazo sobre evaluadas y borrado físico sobre `APROBADA`; `_count.solicitudesStaff` en `eliminarPerfil`; filtro `Student` por documentos relevantes en `solicitudes-staff/queries.ts`; `.max(100)` en `evaluacion.ts`; `.max(MAX_FILAS)` + `{ timeout: 20_000 }` en `importar.ts`; `cambiarClave` hasheando `.trim()`; aviso de clave al recrear usuario en `guardarDependencia`.
  - CRM, Asistencia y Proyectos: `eliminarBecario` (`P2003` + limpieza R2 **después del `COMMIT`**), `editarBecario` (bloqueo de cambio de `documento` si existe `Student`), `procesarEscaneoQr` rechazando `CANCELADA`, `revalidatePath` de ficha en `desvincularMiembro`/`eliminarEtapa`, `orden` en transacción en `crearEtapa`/`reordenarEtapa`, `_count.miembros` activos en `proyectos/queries.ts`, eliminada consulta descartada en `periodo.ts`.
- [x] **H1.3 — Hardening del Módulo Horario:**
  - Topes CSV/PDF (`5 MB` CSV, `150` PDFs / `5 MB` c/u / `50 MB` total) + `%PDF-`, *chunking* de 200 en `applyStudentsCsv`, match prioritario por `ID_Estudiante` (rechazando empates ambiguos por nombre), validación `horaFinMin > horaInicioMin` y borrado acotado por `(studentId, periodo)` en `applySchedulesPdf`.
- [x] **H1.4 — Contrato `{ ok: boolean; mensaje: string }` en Server Actions de formularios:**
  - Normalizado en `marcarActaFirmada` (`disciplina/actions.ts`), `crearTarea` (`tareas/actions.ts`) y `crearPeriodoAcademico` (`periodos/actions.ts`); los demás formularios preservan compatibilidad con pruebas existentes y consumen `<EstadoMensaje />`.

#### Fase 3 — Cierre de BD (ACTOR 1)
*(Las tareas pospuestas `P1.6` y `P1.7` se movieron a la sección **Tareas Pospuestas / Backlog** al final del documento.)*

---

### ACTOR 2 — Navegación, UI de Proyectos, Exportación Excel, Calendario Unificado y Pruebas

#### Tanda 1: Proyectos MVP
- [x] **P2.1 — Permisos, menú lateral y tarjetas de inicio:**
  - Archivos: `src/lib/permissions.ts`, `src/components/layout/Sidebar.tsx`, `src/app/(dashboard)/dashboard/page.tsx`.
  - Añadir `'proyectos'` en `MODULOS` y `PERMISOS` (`ADMIN` y `BECARIO`, nunca `DEPENDENCIA`), con límite de segmento en `moduloDeRuta()`.
  - Añadir icono en `ICONOS_MODULO` (`Sidebar.tsx`) y entradas en `DESCRIPCIONES_MODULO` e `ICONOS_TARJETA` (`dashboard/page.tsx`, ambos `Record<Modulo, ...>` exhaustivos).
- [x] **P2.2 — Vistas UI de Proyectos (4 pestañas + enlace calendario):**
  - Archivos: `src/app/(dashboard)/dashboard/proyectos/page.tsx`, `src/app/(dashboard)/dashboard/proyectos/[id]/page.tsx`, `src/components/proyectos/ControlesProyecto.tsx`, `src/components/proyectos/CamposProyecto.tsx`.
  - Listado con % oficial por etapas + indicadores de salud separados (`EN_REVISION`, `RECHAZADO`, vencidos), estado vacío para `BECARIO` sin proyectos activos y filtros por estado/periodo.
  - Ficha con **4 pestañas** (`Resumen y equipo`, `Etapas y evidencias`, `Tareas`, y **`Gestión`** visible solo para `ADMIN` con Estado, Editar y Archivado) + enlace a `/dashboard/eventos?proyecto=<id>`.
  - Etapas con botones Subir/Bajar (`reordenarEtapa`), campo obligatorio `justificacionCierre` al cambiar estado a `FINALIZADO` con etapas pendientes (`ADMIN`); `EQUIPO_TRABAJO` solo lee/descarga evidencias (sin subir/borrar).
- [x] **P2.3 — Exportación Excel sanitizada + vista imprimible:**
  - Archivo: `src/app/api/proyectos/exportar/route.ts` (nuevo) + botón de impresión en UI.
  - Usar `exceljs` con sanitización contra *formula injection* (`=`, `+`, `-`, `@`, `\t`, `\r`), autenticación `auth()`, revalidación `obtenerEstadoUsuario(userId)`, sin confiar en `?proyectoId=`/`?becarioId=` sin validar (`ADMIN` todos; `BECARIO` solo sus activos), y cabeceras `X-Content-Type-Options: nosniff` + `Cache-Control: private, no-store`.

#### Tanda 2: Proyectos v1.1 (UI, Calendario y Pruebas)
- [x] **P2.4 — Kernel de calendario compartido, hardening `/dashboard/eventos/[id]*` y UI de tareas/carga (3 roles):**
  - Archivos: `src/components/calendario/` (extraído desde `CalendarioEventos.tsx`), `src/modules/asistencia/queries.ts`, `src/modules/asistencia/actions.ts`, `src/app/(dashboard)/dashboard/eventos/CalendarioEventos.tsx`, `src/app/(dashboard)/dashboard/eventos/page.tsx`, `src/app/(dashboard)/dashboard/eventos/[id]/page.tsx`, `src/app/(dashboard)/dashboard/eventos/[id]/escanear/page.tsx`, `src/app/(dashboard)/dashboard/eventos/[id]/exportar/route.ts`, `src/app/(dashboard)/dashboard/disciplina/page.tsx`, `src/components/layout/Sidebar.tsx`, `src/app/(dashboard)/dashboard/page.tsx`, `src/app/(dashboard)/dashboard/proyectos/carga/page.tsx` (nuevo), `src/lib/permissions.ts`.
  - Extender `ItemCalendario` con `tipo: 'EVENTO' | 'STAFF' | 'PROYECTO'`, `proyectoId`, `subtipo`, `href` y filtro `?proyecto=<id>` (sin vista diaria en v1.1).
  - **Rama exhaustiva por rol en `eventos/page.tsx` (evita fallback a `ADMIN`):** `ADMIN` (reuniones + Staff + Proyectos), `BECARIO` (reuniones convocadas + su Staff + sus Proyectos activos con `archivado = false`), `DEPENDENCIA` (solo sus `SolicitudStaff` aprobadas y activas, etiqueta *Calendario de Staff* en `Sidebar.tsx`/`dashboard/page.tsx`, sin `FormEvento`).
  - Hardening de sub-rutas y guards: `usuario.rol === 'ADMIN'` explícito en `/dashboard/eventos/[id]`, `/escanear` y `/exportar` (+ `obtenerEstadoUsuario`, `nosniff`, `private, no-store` y sanitización Excel en `/exportar`), `if (usuario.rol !== 'BECARIO') throw` en `obtenerTokenQr()` (`asistencia/actions.ts`), y `criterioConvocatoria: null` en el fallback de `disciplina/page.tsx`.
  - UI de `ProyectoTarea` como pestaña adicional *Tareas* en `/dashboard/proyectos/[id]` y vista de carga de proyectos por becario en `/dashboard/proyectos/carga`.
- [x] **P2.5 — Suite de pruebas de Proyectos (MVP + v1.1):**
  - Archivo: `tests/proyectos.test.ts` (34 pruebas; casos MVP en Tanda 1, `VENCIDA` en Tanda 2 y `reordenarEtapa`).
  - Cubrir: cuota R2 compartida (2 GB `Excusa` / 7.5 GB `ProyectoArchivo`), MIME/magic bytes, `urlExterna` solo `https:`, `requireProjectRole` (miembro inactivo, `archivado`, y `DEPENDENCIA` 403), `EQUIPO_TRABAJO` descargando evidencias, `FINALIZADO` con `justificacionCierre`, progreso con `0` etapas, transiciones de etapa, `reordenarEtapa`, `VENCIDA` calculada y sanitización Excel.
- [x] **P2.5b — Pulido UI/UX (2026-12-24):**
  - `Sidebar.tsx` y `permissions.ts`: botón `Cerrar sesión` en una sola línea (`whitespace-nowrap`, rol en `title`) y `proyectos` encima de `tareas`.
  - CRM (`TablaCrmBecarios.tsx`, `CeldaAjustableCrm.tsx`, `GestionBecario.tsx`): columna `Periodo Lectivo` → **`Estado`** con tratamiento visual `Desvinculado` y bloqueo de selector cuando `!b.activo`; panel de gestión fijo centrado con feedback de éxito/error corregido.
  - `disciplina/page.tsx` y `tareas/page.tsx`: etiquetas en español y badges semánticos (`CLASE_ESTADO_TAREA` / `ETIQUETA_ESTADO_TAREA`).
  - `Horario`: contraste WCAG en pestañas de Gestión, jerarquía de botones y reglas responsivas (`@media (max-width: 640px)` y `overflow-x-auto`).

#### Bloque Refactorización y Hardening UX *(ACTOR 2 — Mergeado en `main` — `b004e16`)*
- [x] **R2.1 — Eliminar assets boilerplate de `public/`:**
  - Eliminados `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg` y `public/window.svg` (0 referencias en `src/`).
- [x] **R2.2 — Reubicar componente huérfano `MisSolicitudesStaff.tsx`:**
  - Reubicado en `src/app/(dashboard)/dashboard/apoyos-staff/MisSolicitudesStaff.tsx`, actualizado import en `apoyos-staff/page.tsx` y eliminada la copia antigua en `staff/`.
- [x] **R2.3 — Desacoplar fechas en UI y extraer `ModalDetalleEvento.tsx`:**
  - `src/components/calendario/fechas.ts`, `src/components/proyectos/CamposProyecto.tsx` y `src/app/(dashboard)/dashboard/proyectos/{page,[id]/page,carga/page}.tsx` usan `@/lib/fechas` directamente; `ModalDetalleEvento.tsx` extraído de `CalendarioEventos.tsx` con `Escape` y `role="dialog"`/`aria-modal`.
- [x] **H2.1 — Feedback de errores, `GestionBecario` y `SelectorHorasMeta` (Auditoría 2026-12-26):**
  - Creado `src/components/ui/EstadoMensaje.tsx` y aplicado en los 8 formularios (`FormTarea`, `GestorPeriodos`, `ImportadorDependencias`, `FormDependencia`/`FormClave`, `PanelDisciplinaAdmin`, `FormEvento`, `ModalEditarEvento`, `BotonCerrarAsistencia`); reemplazado `window.prompt` en `PanelDisciplinaAdmin` por `<dialog>` nativo validado (corrige bug de "Cancelar"); migrado `GestionBecario` compacto a `<dialog>` nativo con scroll + `Escape`; sincronizado `SelectorHorasMeta` con `useEffect` + error inline; pasado `desvinculado` en `crm/[id]/page.tsx`.
- [x] **H2.2 — Interacción, a11y básica y limpieza UI:**
  - `horario.css` (`.sr-only` + `position: relative` en `.modo-toggle` + `:focus-visible + label` + fix especificidad `td.est-promo`), `AvailableStudentsTable` (`try/catch`, cleanup `setTimeout`, `useMemo`), `StudentScheduleModal` (`Escape`, `role="dialog"`, `aria-label`), keys estables (`FormSolicitudStaff`, `Escaner`, `proyectos/carga`), a11y básica (`BarraProgreso` `role="progressbar"`, `ControlesProyecto` `role="tablist"`/`role="tab"`, `BandejaSolicitudesStaff` `aria-expanded`, `FiltroColumnaExcel` `aria-expanded`/`aria-label`, `SelectorPeriodoBarra` `aria-current`), reutilización de `SelectorPeriodoBarra` en `disciplina/page.tsx`, rediseño de `proyectos/carga/page.tsx`, `MiQr` responsivo + `requestId`, y `@types/three` movido a `devDependencies` en `package.json`.
- [x] **H2.3 — Sistema visual, navegación, estados vacíos y copy (Auditoría UI/UX 2026-12-26):**
  - `globals.css` (tokens CUC en `@theme inline`, `:focus-visible` global + `.sidebar-dark :focus-visible` en `#FCD116`, `dialog::backdrop`), agrupación del Sidebar `ADMIN` en 3 categorías (*Seguimiento*, *Operación*, *Administración*), renombre `Dashboard` → `Métricas` en `permissions.ts`, reposicionamiento del botón `"Menú"` y `role="dialog"` móvil en `SidebarShell.tsx`, `timeZone: 'America/Bogota'` + copy en `tareas/page.tsx`, limpieza de copy en `page.tsx`/`dashboard/page.tsx`, `role="alert"` en `login/page.tsx` (preservando `type="text"`), y estados vacíos en `dependencias/page.tsx` y `GestorPeriodos.tsx`.

#### Fase 3 — v2 y Evolución (ACTOR 2)
- [x] **P2.7 — Tiempo real / Pusher:** migración a canales privados `private-*` y monitoreo de cuota Sandbox (o evaluación de alternativa open-source tipo Soketi).
- [x] **P2.8 — Métricas y `README.md`:** ampliado `/dashboard/metricas` y actualizado `README.md`.
*(Las tareas pospuestas `P2.6` y `P2.9` se movieron a la sección **Tareas Pospuestas / Backlog** al final del documento.)*

---

## Fase 4 — Ajustes UX, Operativos y `AsignacionDependencia` Temporal *(Mergeado en `main` — `b615e44`, 12/12 migraciones aplicadas en Neon)*


- [x] **Etapa 1 — Bug de Seguimiento y modelo temporal de Servicio Social + CRM:**
  - `prisma/schema.prisma` + migración SQL (`periodoId`, `fechaInicio`, `fechaFin`, `motivoCambio`, índice único parcial `WHERE "fechaFin" IS NULL`, `CHECK ("fechaFin" IS NULL OR "fechaFin" >= "fechaInicio")`, back-relation en `PeriodoAcademico`). `CURRENT_SCHEMA_VERSION = 'v11-asignacion-dependencia-temporal'` en `src/lib/db.ts`.
  - `trasladarBecarioDependencia` (lock `pg_advisory_xact_lock`, solo fechas pasadas/presentes Bogotá, `P2002` fuera de `$transaction`), reescritura de `asignarBecarioDependencia`/`quitarBecarioDependencia`/`horas/actions.ts` y filtro `fechaFin: null` en `registro-horas/page.tsx`, `dependencias/page.tsx`, `dashboard/page.tsx`.
  - `FormSeguimiento.tsx` + `agregarSeguimiento` con lock `hashtextextended` (`10 s`) y retorno `{ ok, mensaje }`.
  - Columna `Dependencia` reemplazando `Estado` (`servicioPeriodoLectivo`) en `TablaCrmBecarios.tsx` con `FiltroColumnaExcel.tsx` (`SelectorPeriodoLectivo` permanece en `crm/[id]/page.tsx`).
- [x] **Etapa 2 — Becarios:** QR directo en Inicio (`/dashboard`), retirar métricas Staff de `/dashboard/conteo-horas`, `PanelDisciplinaBecario.tsx` con tarjetas clicables y desmontaje condicional en `FormExcusa.tsx` (`/dashboard/disciplina`), y split `Calendario` / `Mi QR e Historial` (`VistaEventosBecario.tsx`) en `/dashboard/eventos`.
- [x] **Etapa 3 — Dependencias:** botón `"Hoy"` (`hoyBogotaYmd()`) y label `"Cantidad de horas realizadas"` en `FormRegistro.tsx`; detección automática de `valoracionPendiente` (`calcularValoracionPendiente` + `parseFechaBogota` + `Date.now()`) y layout asimétrico `lg:grid-cols-12` con `<dialog>` ancho (`max-w-3xl`) `1–5` en `BandejaSolicitudesStaff.tsx` (`!esAdmin`).
- [x] **Etapa 4 — Directiva OP-A y pruebas:** jerarquía `Crear → Calendario → Reuniones activas` en `eventos/page.tsx`, `TablaDependencias.tsx` reutilizando `FiltroColumnaExcel.tsx`, armonización visual de `proyectos/{page,[id]/page,carga/page}.tsx` y `HorarioWorkspace.tsx`/`horario.css` (sin `"Becarios CUC"`), y pruebas en `dependencias.test.ts` + `crm-crud.test.ts` (**14/14 suites, 113/113 pruebas en verde**).
- [x] **Pulidos menores de Fase 4 (2026-12-26):**
  - Expuestos `fechaEfectiva` y `motivoCambio` en `FormDependencia.tsx` (`trasladarBecarioDependencia`).
  - Alineados los 4 títulos `<h1>` restantes con `MODULOS` (`crm`, `metricas`, `periodos`, `registro-horas`).
  - En `PanelDisciplinaBecario.tsx`, deshabilitado clic cuando conteo `=== 0`; en `FormExcusa.tsx`, selector guiado de 2 pasos (`tipo → evento/jornada`).
  - Retirado `"(máx. 500)"` visible en placeholder/subtítulo de `FormRegistro.tsx` y ajustado badge a `"Valoración pendiente"` en `BandejaSolicitudesStaff.tsx`.

---

## Fase 5 — Pulido UI/UX, Reconstrucción de Horario y Rediseño de Disciplina / Actas PDF *(Completada en `f4de11c` y mergeada en `main` en `f227950`; `PlantillaActa`/`pdf-lib` retirados en Fase 7)*

Requerimientos en [PRD.md](PRD.md) §2.9; diseño técnico histórico en [SDD.md](SDD.md) §7 y §7.5.

### Entrega consolidada (`F5.1–F5.6`, cerrada en `F5.7`)

- [x] **F5.1 — Esquema, configuración, assets y dependencias (`pdf-lib` + `@pdf-lib/fontkit`):** `package.json`, `next.config.ts`, `prisma/schema.prisma`, `prisma/migrations/20261227000100_actas_plantillas/migration.sql` (seed idempotente, sin `DROP INDEX "AsignacionDependencia_becario_activa_key"`), `src/lib/db.ts` (`v12-actas-plantillas`), `src/assets/acta/*` y `src/assets/fonts/*`. *(Posteriormente reemplazados/retirados en Fase 7; migraciones `#13–#16` consolidadas en `Gate 0`.)*
- [x] **F5.2a — Backend de Disciplina, plantillas y endpoints PDF:** completado en `f4de11c` *(retirados `plantillas.ts`/`acta-pdf.ts`/`acta-config.ts`/`preview` en Fase 7)*.
- [x] **F5.3a — Backend de CRM (`PromedioAcademico` y hitos):** bloqueadas `guardarPromedioAcademico` y `eliminarPromedioAcademico`, añadida `obtenerHitosBecario(becarioId)`.
- [x] **F5.6a — Base de pruebas backend:** `tests/disciplina-actas.test.ts` y nuevos casos en `tests/crm-crud.test.ts`.
- [x] **F5.2b — UI de Disciplina:** completado en `f4de11c` *(reemplazado por UI tabular Excel + PDF R2 en Fase 7)*.
- [x] **F5.3b — UI de CRM:** `ultimoPromedio` y UI de promedios retirados; `ModalHitosBecario.tsx` reemplazado posteriormente por `ModalFichaBecario.tsx` en Fase 6.
- [x] **F5.4 — Ajustes puntuales UI:** subtítulo de Inicio, botón QR en `conteo-horas`, `Solicitudes Staff` 40%/60%, `MiQr` compacto `1366×768`, `ModalRegistroHoras.tsx` y tipografía en `proyectos/` completados en `f4de11c`.
- [x] **F5.5 — Reconstrucción de `Horario y Disponibilidad`:** los 7 componentes migrados a Tailwind v4 en `f4de11c` *(el archivo huérfano `horario.css` ya fue eliminado en `Gate 0` `G0.3`)*.
- [x] **F5.6b — Pruebas de permisos:** handlers y ownership cubiertos en `f4de11c` y actualizados en Fase 7.

### F5.7 — Cierre unificado e integración en `dev` *(Completado en `f4de11c` / mergeado en `main` en `f227950`; ítems de `PlantillaActa`/`pdf-lib`/`ModalHitosBecario` superados por Fases 6–7)*

Detalle histórico en [SDD.md](SDD.md) §7.5:

- [x] **F5.7.1 — Contratos TS e integración** *(superado por `ModalFichaBecario.tsx` en Fase 6 y retiro de `plantillas` en Fase 7)*.
- [x] **F5.7.2 — Backend Disciplina, Staff, R2 & PDF** *(fix 12h AM/PM y `sanitizarNombreArchivo` aplicados en `f4de11c`; `plantillas.ts`/`acta-pdf.ts`/`preview` retirados en Fase 7)*.
- [x] **F5.7.3 — UI completa de Disciplina** *(aplicado en `f4de11c`; reemplazado por UI tabular Excel + PDF R2 en Fase 7)*.
- [x] **F5.7.4 — Pulidos UI** *(aplicado en `f4de11c`)*.
- [x] **F5.7.5 — Cierre de Horario** *(aplicado en `f4de11c`; `horario.css` ya retirado en `G0.3`)*.
- [x] **F5.7.6 — Cobertura real de pruebas** *(aplicado en `f4de11c` y actualizado en Fase 7)*.
- [ ] **F5.7.7 — Verificación manual, limpieza de historial de firma y migración #13 (usuario):** consolidado en **`Gate 0`** (`G0.1` migraciones `#13–#16` en Neon y `G0.2` purga git de `src/assets/acta/firma-directora.png`).

---

## Fase 6 — Correcciones Post-Despliegue Vercel/Neon (CRM, Multi-orden, Proyectos y Disciplina)

Diseño técnico completo en [SDD.md](SDD.md) §8. **Infraestructura real:** Vercel + Neon (**sin AWS/EC2**).  
**Orden de ejecución incremental (cada fase deja el repo estable, compilable y verificable):**

> **Cómo empezar a programar:** inicia estrictamente por **`F6.1`** (desbloquea producción de inmediato), sigue con **`F6.2`** (fix CSS de 5 minutos), luego **`F6.3`**, **`F6.4`** y finalmente **`F6.5`**. Ejecuta el checkpoint manual al terminar cada fase (`npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` cuando aplique).

### F6.1 — Producción Vercel + Neon: `Digest: 962156571` e Hitos CRM *(Consolidado en `Gate 0` — `PlantillaActa` y `ACTA_FIRMA_R2_KEY` fueron retirados en Fase 7)*
- [ ] Revisar **Vercel → Logs** del deploy en producción y ejecutar el despliegue conjunto de migraciones pendientes (`#13–#16`) vía `DIRECT_URL` + `pnpm db:deploy` en **`Gate 0` (`G0.1`)**, verificando `AUTH_TRUST_HOST=true`, `AUTH_URL` y la preservación de `"AsignacionDependencia_becario_activa_key"`.
- [ ] *Checkpoint F6.1:* abrir `/dashboard/disciplina` como `ADMIN` y `BECARIO` sin error 500; comprobar que `obtenerFichaBecario` / hitos cargan sin fallo en CRM.

### F6.2 — Proyectos: Eliminar Scrollbar Vertical en Pestañas *(Incidencia 4 — implementado en `d5da468`)*
- [x] Editar `src/components/proyectos/ControlesProyecto.tsx` (`PestañasProyecto`):
  - En `<div role="tablist">`: cambiar `border-b border-neutral-200` por `shadow-[inset_0_-1px_0_0_var(--color-neutral-200)]` y añadir `overflow-y-hidden`.
  - En `<button role="tab">`: quitar `-mb-px` y añadir `focus-visible:-outline-offset-2`.
- [x] *Checkpoint F6.2:* verificado en implementación (`d5da468`).

### F6.3 — Multi-orden y Filtros Reutilizables en Matrices *(Incidencia 2 — implementado en `d5da468`)*
- [x] Crear `src/lib/tabla-orden.ts` (`DireccionOrden`, `CriterioOrden`, `actualizarOrdenMultiple`, `quitarOrdenMultiple`, `obtenerEstadoOrden`, `ordenarPorCriterios`, `compararTextoONulo` con `'—'`/`null` siempre al final, y `contarOpciones` centralizado).
- [x] Crear `tests/tabla-orden.test.ts` (cubrir caso `Promoción ↓` + `Becario ↓`, preservación de prioridad, nulos al final, no-mutación, lista vacía y `contarOpciones`).
- [x] Modificar `src/app/(dashboard)/dashboard/crm/FiltroColumnaExcel.tsx`: añadir props opcionales `prioridadOrden?: number | null` y `onQuitarOrden?: () => void`, badge numérico con `aria-label` y botón `"Quitar orden de esta columna"`.
- [x] Modificar `src/app/(dashboard)/dashboard/crm/TablaCrmBecarios.tsx`: migrar a `criteriosOrden = []` (desempate implícito `nombre asc`), chips removibles de orden, `Limpiar todo` → `[]`, reusar `contarOpciones`, **sin tocar el botón `Gestionar`**.
- [x] Modificar `src/modules/horas/queries.ts` (`resumenHorasListado`: añadir `promocion: true` + fallback `Student.promo`), crear `src/app/(dashboard)/dashboard/conteo-horas/TablaConteoHoras.tsx` y actualizar `src/app/(dashboard)/dashboard/conteo-horas/page.tsx` (vista `ADMIN`; vista `BECARIO` intacta).
- [x] Modificar `src/app/(dashboard)/dashboard/dependencias/TablaDependencias.tsx`: migrar a `criteriosOrden = []`, chips removibles de orden y `contarOpciones` compartido.
- [x] *Checkpoint F6.3:* implementado en `d5da468`.

### F6.4 — CRM: **Ver ficha** Abre la Ficha Completa en Ventana Central *(Incidencia 1 — implementado en `d5da468`)*
> **Mantener intacto `Gestionar` (`GestionBecario compacto`).** Solo se reemplaza el comportamiento de **`Ver ficha`**.
- [x] Modificar `src/modules/crm/actions.ts`: extraer helper interno `consultarHitosBecario`, añadir `obtenerFichaBecario` (retorno discriminado `{ ok: true; data: FichaBecarioData } | { ok: false; error }`, `take` acotados, fechas serializadas en `America/Bogota`, hitos en `try/catch` independiente), ajustar `editarBecario` (o estado con `seq`) para disparar `onSuccess` en guardados repetidos y añadir `revalidatePath('/dashboard/crm')` en `agregarSeguimiento`.
- [x] Crear `src/app/(dashboard)/dashboard/crm/FichaBecarioDetalle.tsx` (`'use client'`, compartido entre modal y página, con sección `Hitos` y botón `Reintentar`).
- [x] Modificar `src/app/(dashboard)/dashboard/crm/[id]/page.tsx`: delegar en `FichaBecarioDetalle` y usar `notFound()` si no existe.
- [x] Modificar `src/app/(dashboard)/dashboard/crm/GestionBecario.tsx` (`onSuccess?`, `onEliminado?` sin alterar modo `compacto`), `src/app/(dashboard)/dashboard/crm/[id]/FormSeguimiento.tsx` (`onSuccess?`), `src/app/(dashboard)/dashboard/crm/CeldaAjustableCrm.tsx` (`onActualizado?` + manejo de `scroll`/`Escape` dentro de `<dialog>`), y `src/components/ui/SelectorSimple.tsx` (`Escape` compatible con `<dialog>`, no recortar `absolute`).
- [x] Crear `src/app/(dashboard)/dashboard/crm/ModalFichaBecario.tsx` (un único `<dialog>` montado en `TablaCrmBecarios`, `flex flex-col max-h-[90vh]`, `requestId` contra carreras, `key={data.id}`, botón `"Abrir ficha completa"`), conectar al botón **`Ver ficha`** y retirar `ModalHitosBecario.tsx`.
- [x] *Checkpoint F6.4:* implementado en `d5da468`.

### F6.5 — Proyectos: Tarjeta Cliqueable Completa + Modal Central *(Incidencia 3 — implementado en `d5da468`)*
- [x] Crear `src/components/proyectos/ProyectoDetalleView.tsx` (extraído de `proyectos/[id]/page.tsx`; `modoModal` oculta `Volver a proyectos` e `ImprimirProyecto`, sin pasar `email`/`documento` a Client Components).
- [x] Crear `src/components/proyectos/ModalRutaProyecto.tsx` (`'use client'`, `<dialog>` con `showModal()`, `<a href>` duro para `"Abrir página completa"`, cierre con `router.back()` + fallback `/dashboard/proyectos`).
- [x] Crear rutas paralelas/interceptación:
  - `src/app/(dashboard)/dashboard/proyectos/layout.tsx`
  - `src/app/(dashboard)/dashboard/proyectos/@modal/default.tsx`
  - `src/app/(dashboard)/dashboard/proyectos/@modal/page.tsx`
  - `src/app/(dashboard)/dashboard/proyectos/@modal/carga/page.tsx` (**evita colisión con `/carga`**)
  - `src/app/(dashboard)/dashboard/proyectos/@modal/[...catchAll]/page.tsx`
  - `src/app/(dashboard)/dashboard/proyectos/@modal/not-found.tsx`
  - `src/app/(dashboard)/dashboard/proyectos/@modal/(.)[id]/page.tsx` (`export const dynamic = 'force-dynamic';`, `if (id === 'carga') return null`)
- [x] Modificar `src/app/(dashboard)/dashboard/proyectos/[id]/page.tsx` (delegar en `ProyectoDetalleView`).
- [x] Modificar `src/app/(dashboard)/dashboard/proyectos/page.tsx` (envolver tarjeta en `<Link prefetch={false} aria-label={...}>` sin elementos interactivos anidados).
- [x] *Checkpoint F6.5:* implementado en `d5da468`.

---

## Fase 7 — Corrección 3 Llamados = 1 Acta, Retiro de Plantillas, Actas PDF en R2 y Vistas Excel *(F7.1–F7.3 verificadas en `refactor/disciplina`; pendiente F7.4 en Neon)*

Requerimientos en [PRD.md](PRD.md) §2.10; diseño técnico completo (SQL literal, contratos y máquina de estados) en [SDD.md](SDD.md) §9. **Cada fase deja el repositorio compilable y con `npm test` en verde.**

### F7.1 — Esquema Aditivo, `reglas.ts`, Cuota R2 Compartida, `queries.ts` y Exportación Excel
- [x] Modificar `prisma/schema.prisma`: añadir en `ActaCompromiso` las columnas `visibleBecario`, `archivoNombre`, `archivoMime`, `archivoTamano`, `archivoStorageKey`, `firmadaEn`, `firmadaPorId` y `@@index([becarioId, estado, revocadaEn])`.
- [x] Ejecutar `npx prisma generate`.
- [x] Crear `src/modules/disciplina/reglas.ts` (sin `'use server'`): `WHERE_ACTA_EMITIDA_ACTIVA`, `calcularVersionActa` y `asegurarExtensionPdf`.
- [x] Modificar `src/lib/r2-quota.ts`: `obtenerUsoDisciplinaR2` defensivo, `MAX_BYTES_DISCIPLINA` y `ParticionCuota = 'EXCUSA' | 'ACTA' | 'PROYECTO'` (2 GB compartidos en lock `(7001, 1)`); actualizar pre-chequeo en `radicarExcusa` (`src/modules/disciplina/actions.ts`).
- [x] Crear `src/modules/disciplina/queries.ts` (`calcularNumerosAparicion`, fallback `Student.{promo,correo}`, `obtenerActasAdmin`, `obtenerLlamadosAdmin`, `obtenerActasBecario`), `src/modules/disciplina/exportar.ts` (`generarExcelActas`, `generarExcelLlamados` con `textoExcelSeguro`) y `src/app/api/disciplina/exportar/route.ts` (`ADMIN`, `runtime = 'nodejs'`, `404` estricto por periodo).
- [x] Actualizar mocks en `tests/proyectos.test.ts` (añadir `actaCompromiso.aggregate` + caso `EXCUSA + ACTA`) y `tests/cierre-tecnico.test.ts` (`actaCompromiso.aggregate` y campos en `revisarExcusa`).
- [x] *Checkpoint F7.1:* `npx tsc --noEmit`, `npm run lint`, `npm test`.

### F7.2 — Switch de Flujo Backend, UI Directiva/Becario y Suites de Pruebas
- [x] Modificar `src/modules/disciplina/actions.ts`: fix `reconciliarActasEnTx` (partición disjunta `WHERE_ACTA_EMITIDA_ACTIVA` + `cupoLegacy`), nueva `emitirActaCompromiso(formData)` (PDF R2 + 3 llamados + visibilidad + bloqueo `!visibleBecario` + `EmisionActaError` + delta cuota), `cambiarVisibilidadActa`, `firmarActaBecario(actaId, aceptacion, versionDocumento)`, actualizar `marcarActaFirmada`, `revocarActaCompromiso` y `comprobarLlamadosLibres`, y retirar `guardarPlantillaActa`/`prepararActaCompromiso`.
- [x] Modificar `src/modules/crm/actions.ts`: lectura de `excusas`/`actas` dentro de `tx` + limpieza R2 post-COMMIT en `eliminarBecario`, e hito `Acta firmada` (`firmadaEn`) en `consultarHitosBecario`.
- [x] Modificar `src/app/api/disciplina/actas/[id]/pdf/route.ts`: servir PDF privado desde R2 con ownership, `visibleBecario`, `?modo=ver` (`inline` + `frame-ancestors 'none'`) / `attachment`, literal `application/pdf` y `asegurarExtensionPdf`.
- [x] Modificar `src/app/(dashboard)/dashboard/disciplina/page.tsx`, `PanelDisciplinaAdmin.tsx` (tablas estilo Excel de Actas y Llamados con rótulos canónicos y **paridad funcional con CRM** para Directiva: buscador global, contador `Mostrando X de Y`, `FiltroColumnaExcel` + multi-orden `tabla-orden.ts` con badges `1`/`2`, chips removibles de orden/filtros, botón `"Limpiar todo"`, botones `"Descargar Excel"`, modal de emisión con validación cliente 3 MB y toggle visibilidad/anulados) y `PanelDisciplinaBecario.tsx` (actas visibles con `N° Aparición`, llamados incluidos, `"Visualizar PDF"` / `"Descargar PDF"` y modal `"Firmar acta"`).
- [x] Actualizar en la misma fase: `tests/disciplina-actas.test.ts`, `tests/permissions.test.ts`, `tests/auditoria-hallazgos.test.ts` y `tests/crm-crud.test.ts`.
- [x] *Checkpoint F7.2:* 0 imports a `plantillas`/`acta-pdf`/`acta-config`/`preview`; `npx tsc --noEmit`, `npm run lint`, `npm test`.

### F7.3 — Retiro Definitivo de `PlantillaActa`/`pdf-lib` y Migración #14
- [x] Modificar `prisma/schema.prisma`: retirar `PlantillaActa` y columnas `plantillaId`/`textoResueltoSnapshot`/`nombreSnapshot`/`llamadosSnapshot`.
- [x] Crear `prisma/migrations/20261228000100_actas_pdf_r2/migration.sql` (SQL literal de [SDD.md](SDD.md) §9.2, verificando ausencia de `DROP INDEX "AsignacionDependencia_becario_activa_key"`).
- [x] Ejecutar `npx prisma generate` y actualizar `src/lib/db.ts` (`CURRENT_SCHEMA_VERSION = 'v13-actas-pdf-r2'`).
- [x] Limpiar `package.json`, `package-lock.json` (retirar `pdf-lib` y `@pdf-lib/fontkit`), `next.config.ts` (conservar `serverExternalPackages: ['pdf-parse']`, retirar `outputFileTracingIncludes`), `.env.example` (retirar `ACTA_FIRMA_R2_KEY`) y `.gitignore` (retirar regla `firma-directora.png`).
- [x] Eliminar `src/modules/disciplina/{plantillas,acta-pdf,acta-config}.ts`, `src/app/api/disciplina/actas/preview/route.ts` y `src/assets/{acta,fonts}/*` (conservando `src/app/fonts/RedHatDisplay-Variable.woff2`).
- [x] *Checkpoint F7.3:* `npx prisma generate`, `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm test` (`142/142`), `npm run build`.

### F7.4 — Despliegue en Neon y Verificación en Producción *(usuario)*
- [x] Ejecutado `pnpm --filter @becatrack/web exec prisma migrate status && pnpm db:deploy` en Neon (**16/16 migraciones al día**, sin migraciones pendientes).
- [ ] Confirmar que `"AsignacionDependencia_becario_activa_key"` sigue intacto y validar el caso de 6 llamados = 2 actas, carga/visualización/firma de PDF y descarga Excel en `/dashboard/disciplina`.

### F7.5 — Aislamiento Estricto por Periodo y Tabla de Registro de Horas *(Completado en `fc44af8`)*
- [x] Migración #15 `apps/web/prisma/migrations/20261228000200_periodos_backfill_legacy/migration.sql` y aislamiento estricto transversal por `periodoId` en todos los módulos del dashboard.
- [x] Tabla administrativa filtrable `apps/web/src/app/(dashboard)/dashboard/registro-horas/TablaRegistroHoras.tsx`.

---

## Puntos a Seguir — Cierre Pre-Release (Fases 8–12.5)

> [!IMPORTANT]
> **Estado actual en `dev`:** Fases 8–12.5 ya están implementadas en código en el monorepo `pnpm@9` (`packages/contracts` con 20 módulos, `apps/web` con 78 rutas `/api/v1/*` + PWA + `/privacidad` y `/soporte`, `apps/mobile` con los 3 roles y los 10 ajustes pre-release `D12.1–D12.10` cerrados).

**Orden estricto recomendado antes de publicar en producción y tiendas:**

1. **Paso 1 — Verificación local + `Gate 0` (`G0.1`, `G0.2`, `G0.4` — usuario):** correr `pnpm install && pnpm prisma:validate && pnpm typecheck && pnpm lint && pnpm test && pnpm build:web`; aplicar migraciones `#13–#16` en Neon (`G0.1`); purgar `src/assets/acta/firma-directora.png` del historial git (`G0.2`); configurar secretos en Vercel + regla lifecycle R2 24 h en `staging/` + CORS/PUT R2 (`G0.4`).
2. **Paso 2 — Cutover Vercel, pruebas en campo y publicación EAS (usuario):** validar PR/Preview con `Root Directory = apps/web`, probar PWA + `/offline` y los 3 roles en móvil (teléfono y tablet), ejecutar `seed-store-review.ts` sobre rama Neon de revisión, compilar EAS (`development` → `preview` → `production` `.aab`/`.ipa`), validar `426 APP_UPDATE_REQUIRED` y `503` mantenimiento, cambiar `Root Directory = apps/web` + **Ignored Build Step** al mergear `dev → main`.

---

## Gate 0 y Fases 8–12 — Consolidación Monorepo, Extracción `service.ts`, API `/api/v1/*` y Cliente Móvil Expo *(Reparto sin Solapamiento entre `ACTOR 1` y `ACTOR 2`)*

Diseño técnico detallado (esquemas Prisma, sobre `/api/v1/*`, R2 prefirmado + `UploadIntentR2`, `post-response.ts`, lote QR con `nbf` y push FCM v1/APNs) en [SDD.md](SDD.md) §10; requerimientos funcionales y frontera Web-Only en [PRD.md](PRD.md) §2.11.

> **Regla estricta de paralelismo sin solapamientos y gobernanza:**
> - **Commits, merges y ejecución de pruebas/checkpoints** los realiza exclusivamente el **usuario** (los actores no ejecutan `git commit`, `git merge` ni corren suites salvo solicitud explícita).
> - Cada fase con contratos nuevos inicia con un micro-paso secuencial **`Paso X.0` (Congelación de Contratos)** ejecutado por `ACTOR 2` sobre `packages/contracts/**` y mergeado por el **usuario** a `main` antes de abrir las ramas paralelas de `ACTOR 1` y `ACTOR 2`.
> - En ejecución paralela, ningún archivo se comparte entre actores: **`ACTOR 1`** es dueño exclusivo de `apps/web/**` y `docs/SDD.md`; **`ACTOR 2`** es dueño exclusivo de `packages/contracts/**` (en `Paso X.0`), `apps/mobile/**`, `README.md`, `docs/PRD.md`, `docs/ROADMAP.md`, `CONTEXT.md` y `CHANGELOG.md`.

### Gate 0 — Prerrequisitos de Higiene, Despliegue Neon `#13–#16` y Secretos *(Prioridad 1 — usuario)*
- [ ] **G0.1 — Estado Neon y migraciones `#13–#16` *(migraciones aplicadas: 16/16 al día en `us-east-2`; falta verificación de índices y smoke test)*:** `prisma migrate status` y `pnpm db:deploy` confirmaron `16 migrations found / Database schema is up to date` (incluyendo `#16` `20261229000100_mobile_auth_push_ratelimit`). Pendiente confirmar preservación de `"AsignacionDependencia_becario_activa_key"`, `"ProyectoMiembro"` y `"Usuario_admin_activo"` y validar `/dashboard/disciplina` + CRM (`obtenerFichaBecario`).
- [ ] **G0.2 — Purga git de firma expuesta:** ejecutar `git filter-repo --invert-paths --path src/assets/acta/firma-directora.png`, re-agregar `origin`, comprobar 0 ocurrencias en `git log --all`, force-push coordinado y validar webhook de Vercel.
- [x] **G0.3 — Limpieza legacy:** eliminados `.github/workflows/deploy.yml` (EC2 legacy) y el archivo huérfano `apps/web/src/modules/horario/horario.css` *(`c:\Users\sebas\Downloads\crm-op\bektrack-mobile` ya no existe)*.
- [ ] **G0.4 — Variables Vercel y lifecycle/CORS R2:** configurar en Vercel `AUTH_TRUST_HOST=true`, `AUTH_URL`, `MOBILE_JWT_SECRET` (≥ 32 chars), `QR_SIGNING_SECRET` (≥ 32 chars), `EXPO_ACCESS_TOKEN`, `MOBILE_MIN_APP_VERSION="1.0.0"`, `MOBILE_LATEST_APP_VERSION="1.0.0"` *(co-ubicación Vercel `cle1` ↔ Neon `us-east-2` ya confirmada)*, y en Cloudflare R2 configurar la regla lifecycle de **24 h únicamente sobre `staging/`** + política CORS/PUT para subidas móviles.

---

### Fase 8 — Monorepo `pnpm@9`, `@becatrack/contracts`, Seguridad Móvil y Primitivas de Plataforma *(Código, `pnpm-lock.yaml` y reconciliación `F8.7` completos en `dev`; pendientes `Gate 0` externo y cutover Vercel)*

#### Paso 8.0a — Corte Estructural Único a Monorepo *(Completado en repositorio; pendiente cutover Vercel)*
- [x] Reubicar Next.js (`src/`, `prisma/`, `public/`, `tests/`, `next.config.ts`, `tsconfig.json`, `vitest.config.ts`, `eslint.config.mjs`, `.env.example`, etc.) en `apps/web/` (`"name": "@becatrack/web"`, añadido `"typecheck": "tsc --noEmit"`, `"prisma:validate": "prisma validate"`, `"@becatrack/contracts": "workspace:*"`), retirar `package-lock.json` y generar `pnpm-lock.yaml` vía `pnpm install`.
- [x] Crear en raíz: `package.json` (`dev:web`, `dev:mobile`, `lint`, `typecheck`, `test`, `build:web`), `pnpm-workspace.yaml`, `.npmrc` (`node-linker=isolated`, `shamefully-hoist=false`), `eslint.boundaries.mjs` cableado en `apps/web/eslint.config.mjs`, `packages/contracts/eslint.config.mjs` y `apps/mobile/eslint.config.mjs` (aislando el alcance de TypeScript y ESLint entre `apps/web`, `packages/contracts` y `apps/mobile`).
- [x] Crear manifiestos faltantes en `packages/contracts/` (`package.json` con `zod@3.24.2` puro, `tsconfig.json`, `vitest.config.ts` para ejecutar `tests/contracts.test.ts`, `eslint.config.mjs`) y `apps/mobile/` (`package.json` Expo SDK 54 + `react@19.1.0` + dependencias fijadas en [SDD.md](SDD.md) §10.4, `tsconfig.json`, `app.json` con `"version": "1.0.0"`, `metro.config.js` monorepo, `eslint.config.mjs`).
- [x] Actualizar `apps/web/next.config.ts` (`outputFileTracingRoot: path.join(__dirname, '../..')`, `transpilePackages: ['@becatrack/contracts']`), `apps/web/vitest.config.ts`, `.gitignore` y `.github/workflows/ci.yml` (`[dev, main]`, `pnpm@9`, jobs `prisma-guard`/`contracts`/`web`/`mobile` + guard CI anti-`DROP INDEX` para `AsignacionDependencia_becario_activa_key`, `ProyectoMiembro` y `Usuario_admin_activo`).
- [ ] Cutover seguro Vercel: validar PR en proyecto Preview temporal con `Root Directory = apps/web` y, al mergear a `main`, cambiar atómicamente `Root Directory = apps/web` + **Ignored Build Step** (`git diff HEAD^ HEAD --quiet -- apps/web packages/contracts`) y borrar el proyecto temporal.

#### Paso 8.0b — Congelación de Contratos Fase 8 *(Completado por `ACTOR 2` en `e519e6c` / mergeado en `8c6dc50`, cableado y alineado en `Paso 8.0a` y `F8.7.1`)*
- [x] Crear `packages/contracts/src/{enums,errors,common,permissions,auth,push,meta}.ts`, `packages/contracts/tests/contracts.test.ts` y exportar en `packages/contracts/src/index.ts` (los **16** enums de Prisma sin `@prisma/client`; `LoginRequestSchema` con `z.string().trim().min(1)` sin `.email()` para aceptar `'admin'`; `ChangePasswordResponseSchema.session?` para rotación opcional tras `tokenVersion`).

#### ACTOR 1 — Esquema #16, Seguridad/Push/R2, Primitivas `/api/v1/*`, PWA y SDD *(Completado en `557e485` / reubicado en `apps/web/` en `Paso 8.0a` y reconciliado en `F8.7.2`)*
- [x] **F8.1 — Migración #16 y `db.ts`:** añadidos en `prisma/schema.prisma` `Usuario.tokenVersion`, 4 enums nuevos (`ProveedorPush`, `PlataformaMovil`, `EstadoUploadIntent`, `ParticionCuotaR2`) y 4 modelos nuevos (`SesionMovil`, `DispositivoPush`, `IntentoLogin`, `UploadIntentR2`, todos `onDelete: Cascade`); creada `prisma/migrations/20261229000100_mobile_auth_push_ratelimit/migration.sql` con backfill idempotente de `Usuario.expoPushToken`; actualizado `src/lib/db.ts` (`CURRENT_SCHEMA_VERSION = 'v14-mobile-auth-push'`, singleton cacheado también en producción).
- [x] **F8.2 — Auth, rate limit async, CSRF y token QR v2:** migrado `src/lib/limite-intentos.ts` a `db.intentoLogin` (`async`) + `src/lib/acceso.ts` (`await` + `verificarAccesoConContexto`); ampliado `src/lib/estado-usuario.ts` (`tokenVersion`, `debeCambiarClave`, `becarioId`, `dependenciaId`); actualizado `src/lib/mobile-auth.ts` (Access JWT 15 min `MOBILE_JWT_SECRET` + Refresh opaco 30 d rotatorio en `SesionMovil`); añadido `requireApiActor` + CSRF en `src/lib/api-guards.ts`; actualizado `src/modules/asistencia/token.ts` (v2 con `nbfMs`, `QR_SIGNING_SECRET`, lote de 8 tokens y `no_vigente` en `procesar-escaneo.ts`).
- [x] **F8.3 — Infraestructura `/api/v1/*`, R2 prefirmado, Push y `cuenta/service.ts`:** creados `src/lib/{service-result,logger,post-response,api-v1,push-transport,pusher-auth}.ts` y `src/modules/cuenta/service.ts` (delegado desde `cuenta/actions.ts`, con revocación en `crm`/`dependencias`); ampliados `src/lib/r2.ts` (`HEAD`, `Range`, `CopyObject`, URLs prefirmadas GET/PUT SigV4), `src/lib/r2-quota.ts` (`UploadIntentR2` + `obtenerUsoProyectosR2`) y `src/lib/expo-push.ts` *(bridge temporal retirado y `permissions.ts` unificado en `F8.7.2`)*.
- [x] **F8.4 — Endpoints base `/api/v1/*`, retiro `/api/mobile/*`, pruebas y SDD:** creadas las 10 rutas `src/app/api/v1/{auth/{login,refresh,logout,me},cuenta/password,push/{dispositivos,prueba},realtime/pusher/auth,health,meta/client-policy}/route.ts`; eliminadas las 5 rutas `src/app/api/mobile/**`; creadas `tests/api-v1-auth-push.test.ts` y `tests/contracts-parity.test.ts`; actualizados `.env.example`, suites afectadas y `docs/SDD.md`.
- [x] **F8.4b — Integración PWA instalable *(sin dependencias npm, en `apps/web/`)*:** creados `apps/web/src/app/manifest.ts`, `apps/web/public/sw.js` (`network-only` en `/api/*`, `/dashboard/*` y cross-origin/R2), `apps/web/src/app/offline/page.tsx`, `apps/web/src/components/pwa/PwaRegister.tsx` e íconos `apps/web/public/icons/{icon-192,icon-512,icon-maskable-512}.png`; montado `PwaRegister` + `viewport.themeColor` en `apps/web/src/app/layout.tsx` y añadidas cabeceras `/sw.js` en `apps/web/next.config.ts`.

#### ACTOR 2 — Shell Base `apps/mobile` y Documentación Base *(Completado en `e519e6c` / reconciliado en `F8.7.3`)*
- [x] **F8.5 — Fundamentos cliente móvil:** creados `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/lib/{api-client,auth-store,query-client,push-client}.ts`, `apps/mobile/app/{_layout,login,cambiar-clave,actualizacion-requerida}.tsx`, `apps/mobile/app/(app)/{_layout,cuenta}.tsx` y `apps/mobile/eas.json`.
- [x] **F8.6 — Documentación:** actualizados `README.md`, `docs/PRD.md`, `docs/SDD.md`, `docs/ROADMAP.md`, `CONTEXT.md` y `CHANGELOG.md`.

#### F8.7 — Reconciliación Post-Merge `ACTOR 1` ↔ `ACTOR 2` y Retiro de `contracts-bridge.ts` *(Completado)*
- [x] **F8.7.1 — Alinear esquemas en `packages/contracts/src/auth.ts`:** aplicado `SemverLikeSchema` en `LoginRequestSchema.appVersion` y `RefreshRequestSchema.appVersion`, añadido `.max(512)` a `RefreshRequestSchema.refreshToken` y `LogoutRequestSchema.{refreshToken,pushToken}`, y actualizado `packages/contracts/tests/contracts.test.ts`.
- [x] **F8.7.2 — Retirar `contracts-bridge.ts` y unificar `permissions.ts` (`apps/web`):** reemplazados todos los imports `'@/lib/contracts-bridge'` y `'./contracts-bridge'` por `'@becatrack/contracts'` en `apps/web/src/lib/{api-v1,api-guards,mobile-auth,expo-push,service-result}.ts`, `apps/web/src/modules/{cuenta/service,crm/actions,dependencias/actions}.ts`, las rutas `apps/web/src/app/api/v1/**` y `apps/web/tests/contracts-parity.test.ts`; unificado `apps/web/src/lib/permissions.ts` como re-exportación desde `@becatrack/contracts`; eliminado `apps/web/src/lib/contracts-bridge.ts` y ampliado `apps/web/tests/contracts-parity.test.ts` con payloads representativos.
- [x] **F8.7.3 — Ajustes de integración en `apps/mobile`:**
  - En `apps/mobile/src/lib/api-client.ts`: tipados `registerPushDevice` como `apiRequest<PushDevice>` y `unregisterPushDevice` como `apiRequest<{ ok: true; desactivados: number }>`, y actualizado el fallback `getAppVersion()` a `'1.0.0'`.
  - En `apps/mobile/app/cambiar-clave.tsx`: `unregisterCurrentPushDevice()` ahora se ejecuta **antes** de invocar `apiV1.changePassword()` (restaurando el registro si la solicitud falla o si se recibe sesión rotada) para evitar el `401` tras incrementarse `tokenVersion`.
- [x] **F8.7.4 — Trazabilidad en endpoints autenticados `/api/v1/*` (`apps/web`):** añadido `setActor(...)` en los 6 endpoints autenticados restantes (`auth/login`, `auth/refresh`, `auth/me`, `cuenta/password`, `push/prueba`, `realtime/pusher/auth`); `meta/client-policy` permanece público sin `setActor`.

#### Integración y Checkpoint Final — Fase 8 *(Ejecutado por el usuario)*
- [x] Verificación completa del monorepo en verde: `pnpm install` (`pnpm-lock.yaml`), `pnpm prisma:validate`, `pnpm --filter @becatrack/web exec prisma generate`, `pnpm typecheck` (`3/3`), `pnpm lint` (`3/3`, 0 errores), `pnpm test` (**169/169**: `9/9` en `@becatrack/contracts` + `160/160` en `@becatrack/web`) y `pnpm build:web` (`29/29` páginas).
- [ ] Verificar instalación PWA + `/offline` en `apps/web`, probar `GET /api/v1/health`, `GET /api/v1/meta/client-policy` y login/cambio de clave desde `apps/mobile` vía LAN/túnel, y mergear `dev → main` tras cerrar `Fase 12.5`.

---

### Fase 9 — Ola 1: Extracción `service.ts` Core + App Móvil Demo (`BECARIO` Completo + `ADMIN` QR en Vivo)

#### Paso 9.0 — Congelación de Contratos Fase 9 *(Completado)*
- [x] Crear `packages/contracts/src/{asistencia,horas,staff,disciplina,proyectos,archivos}.ts`; actualizar `packages/contracts/src/index.ts` y `packages/contracts/tests/contracts.test.ts`.

#### ACTOR 1 — Servicios Core Ola 1 y Endpoints `/api/v1/*` *(Completado)*
- [x] **F9.1 — Extracción `service.ts`:** crear `apps/web/src/modules/asistencia/service.ts` (lote QR 8 tokens + CRUD eventos + calendario por rol con IDs), `horas/service.ts` (resumen becario), `solicitudes-staff/service.ts` (turnos becario), `disciplina/service.ts` (becario + excusas 2-step R2 + `firmarActaBecario`) y `proyectos/service.ts` (becario + evidencias 2-step R2 + tareas propias); actualizar `asistencia/{procesar-escaneo,queries,actions}.ts`, `disciplina/actions.ts` y `proyectos/{actions,tareas}.ts` como adaptadores delgados web.
- [x] **F9.2 — Rutas `/api/v1/*` Ola 1, pruebas y SDD:** crear `apps/web/src/app/api/v1/becario/{inicio,horas,apoyos-staff,disciplina}/route.ts`, `asistencia/{qr-lote,escanear}/route.ts`, `eventos/route.ts`, `eventos/[id]/route.ts`, `eventos/activos/route.ts`, `calendario/route.ts`, `disciplina/excusas/{upload-intent,upload-commit}/route.ts`, `disciplina/actas/[id]/firmar/route.ts`, `proyectos/route.ts`, `proyectos/[id]/route.ts`, `proyectos/[id]/evidencias/{upload-intent,upload-commit,enlace}/route.ts`, `proyectos/[id]/etapas/[etapaId]/enviar-revision/route.ts`, `proyectos/tareas/[id]/route.ts`, `archivos/[tipo]/[id]/url-descarga/route.ts`; crear `apps/web/tests/api-v1-ola1.test.ts` y actualizar `docs/SDD.md` (§10.5).

#### ACTOR 2 — Pantallas `BECARIO`, Escáner QR `ADMIN` y EAS Dev Build *(Completado en código)*
- [x] **F9.3 — Helpers nativos y vistas `BECARIO`:** crear `apps/mobile/src/lib/{media-compress,r2-upload,pusher-client,deep-links,dates}.ts`, `apps/mobile/src/components/{icons,ui}.tsx`, `apps/mobile/app/(app)/(becario)/{_layout,index,calendario,apoyos-staff,horas,disciplina}.tsx` y `apps/mobile/app/(app)/(becario)/proyectos/{index,[id]}.tsx`.
- [x] **F9.4 — Escáner QR `ADMIN` y docs:** crear `apps/mobile/app/(app)/(admin)/_layout.tsx` y `apps/mobile/app/(app)/(admin)/escanear/{index,[eventoId]}.tsx` (Pusher acotado a foco + `AppState`); actualizar `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app.json` (`becatrack://` + permisos cámara), `CONTEXT.md`, `CHANGELOG.md` y `docs/ROADMAP.md`.

#### Integración y Checkpoint — Fase 9 *(usuario)*
- [ ] Gate completo monorepo (`pnpm prisma:validate && pnpm typecheck && pnpm lint && pnpm test && pnpm build:web`) + demo funcional en Expo Go + primer **EAS Development Build APK** validando push reales vía `POST /api/v1/push/prueba` sobre FCM v1.

---

### Fase 10 — Ola 2: Extracción `service.ts` (Dependencias, Staff, Horas y Cierre Jornada) + Módulo `DEPENDENCIA` + APK Preview

#### Paso 10.0 — Congelación de Contratos Fase 10 *(Completado)*
- [x] Crear `packages/contracts/src/dependencias.ts`; ampliar `packages/contracts/src/{horas,staff,disciplina,index}.ts` y `packages/contracts/tests/contracts.test.ts`.

#### ACTOR 1 — Servicios Ola 2, Push de Negocio y `/api/v1/*` *(Completado)*
- [x] **F10.1 — Extracción `service.ts`:** crear `apps/web/src/modules/dependencias/service.ts` (CRUD, `alternarActiva`, `cambiarClave` incl. masivo `null` con `TextEncoder` y revocación `SesionMovil`, `eliminarPerfil`, asignar/quitar/trasladar; mantiene `dependencias/importar.ts` web-only); ampliar `horas/service.ts` (`registrarHoras`, `eliminarRegistroHoras`, `obtenerConteoHorasAdmin`), `solicitudes-staff/service.ts` (crear/aprobar/rechazar/eliminar/valoraciones) y `disciplina/service.ts` (`cerrarJornadaStaffService` preservando `reconciliarActasEnTx` y `bloquearActas`); delegar desde `horas/actions.ts`, `solicitudes-staff/actions.ts`, `disciplina/actions.ts` y `dependencias/actions.ts` migrando push a `notificarUsuariosPush`.
- [x] **F10.2 — Rutas `/api/v1/*` Ola 2, pruebas y SDD:** crear `apps/web/src/app/api/v1/dependencia/inicio/route.ts`, `horas/registros/route.ts`, `horas/registros/[id]/route.ts`, `horas/conteo/route.ts`, `staff/solicitudes/route.ts`, `staff/solicitudes/[id]/route.ts`, `staff/solicitudes/[id]/{aprobar,rechazar,valoraciones}/route.ts`, `staff/jornadas/[id]/cerrar/route.ts`, `dependencias/route.ts`, `dependencias/[id]/route.ts`, `dependencias/[id]/asignaciones/route.ts`, `dependencias/[id]/asignaciones/[becarioId]/route.ts`, `dependencias/asignaciones/trasladar/route.ts`; crear `apps/web/tests/api-v1-ola2.test.ts` y actualizar `docs/SDD.md` (§10.5).

#### ACTOR 2 — UI `DEPENDENCIA`, Staff/Horas `ADMIN` y Telemetría *(Completado en código)*
- [x] **F10.3 — Vistas `DEPENDENCIA` y `ADMIN` operativo:** crear `apps/mobile/src/lib/crash-reporting.ts`, `apps/mobile/app/(app)/(dependencia)/{_layout,index,registro-horas,solicitudes-staff,calendario}.tsx`, `apps/mobile/app/(app)/(admin)/staff/{index,[id]}.tsx` y `apps/mobile/app/(app)/(admin)/horas/index.tsx`; actualizar `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app/(app)/(admin)/_layout.tsx`, `apps/mobile/app.json`, `CONTEXT.md`, `CHANGELOG.md` y `docs/ROADMAP.md`.

#### Integración y Checkpoint — Fase 10 *(usuario)*
- [ ] Gate completo monorepo + compilar **APK `preview`** vía EAS y probar en campo con los 3 roles.

---

### Fase 11 — Ola 3: Extracción `service.ts` Admin Restante + Paridad Móvil `ADMIN`

#### Paso 11.0 — Congelación de Contratos Fase 11 *(Completado)*
- [x] Crear `packages/contracts/src/{crm,periodos,tareas,metricas,horario,semaforo}.ts`; ampliar `packages/contracts/src/{disciplina,proyectos,index}.ts` y `packages/contracts/tests/contracts.test.ts`.

#### ACTOR 1 — Servicios Admin Restantes, Builders Excel y `/api/v1/*` *(Completado)*
- [x] **F11.1 — Extracción `service.ts` y queries:** crear `apps/web/src/modules/crm/service.ts` (`editarBecario` revoca `SesionMovil` si recibe `nuevaClave` y usa `TextEncoder`), `periodos/service.ts`, `tareas/service.ts`, `metricas/queries.ts` (13 agregaciones extraídas de `metricas/page.tsx`), `horario/queries.ts` (solo lectura; `horario/actions.ts` queda web-only), `proyectos/exportar.ts` y `asistencia/exportar.ts`; completar ramas Admin de `disciplina/service.ts` y `proyectos/service.ts`; delegar desde `disciplina/actions.ts`, `proyectos/{actions,tareas}.ts`, `crm/actions.ts`, `periodos/actions.ts`, `tareas/actions.ts`, `metricas/page.tsx`, `api/proyectos/exportar/route.ts` y `dashboard/eventos/[id]/exportar/route.ts`; reutilizar `@becatrack/contracts` en `proyectos-etiquetas.ts` y `tareas/semaforo.ts`.
- [x] **F11.2 — Rutas `/api/v1/*` Ola 3, pruebas y SDD:** crear `apps/web/src/app/api/v1/admin/inicio/route.ts`, `eventos/[id]/cerrar-asistencia/route.ts`, `disciplina/admin/route.ts`, `disciplina/excusas/[id]/revisar/route.ts`, `disciplina/llamados/route.ts`, `disciplina/llamados/[id]/levantar/route.ts`, `disciplina/actas/{upload-intent,upload-commit}/route.ts`, `disciplina/actas/[id]/{visibilidad,marcar-firmada,revocar}/route.ts`, `proyectos/[id]/{gestion,miembros,etapas}/route.ts`, `proyectos/[id]/etapas/reordenar/route.ts`, `proyectos/[id]/etapas/[etapaId]/revisar/route.ts`, `proyectos/[id]/tareas/route.ts`, `proyectos/carga/route.ts`, `crm/becarios/route.ts`, `crm/becarios/[id]/route.ts`, `crm/becarios/[id]/{seguimientos,horas-requeridas,servicio-periodo}/route.ts`, `periodos/route.ts`, `periodos/[id]/route.ts`, `tareas/route.ts`, `tareas/[id]/route.ts`, `metricas/route.ts`, `horario/disponibilidad/route.ts`, `exportar/{proyectos,disciplina}/route.ts` y `exportar/eventos/[id]/route.ts`; ampliar `api/v1/proyectos/route.ts` (`POST`) y `api/v1/proyectos/tareas/[id]/route.ts` (`DELETE`); crear `apps/web/tests/api-v1-ola3.test.ts` y actualizar `docs/SDD.md` (§10.5).

#### ACTOR 2 — UI `ADMIN` Completa, Share Sheet y Cierre Documental *(Completado en código)*
- [x] **F11.3 — Vistas `ADMIN` y exportaciones móviles:** crear `apps/mobile/src/lib/share-export.ts`, `apps/mobile/app/(app)/(admin)/{index,mas}.tsx`, `eventos/{index,[id]}.tsx`, `disciplina/index.tsx`, `proyectos/{index,[id]}.tsx`, `crm/{index,[id]}.tsx`, `dependencias/index.tsx`, `periodos/index.tsx`, `tareas/index.tsx`, `metricas/index.tsx` y `horario/index.tsx` (solo consulta con aviso web-only para carga masiva); actualizar `apps/mobile/app/_layout.tsx`, `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app/(app)/(admin)/_layout.tsx`, `docs/PRD.md` (§2.11), `docs/ROADMAP.md`, `CONTEXT.md` y `CHANGELOG.md`.

#### Integración y Checkpoint — Fase 11 *(usuario)*
- [ ] Gate completo monorepo + validación manual en teléfono y tablet (`< 768 px` y `>= 768 px`).

---

### Fase 12 — Publicación en Tiendas Oficiales (Google Play y Apple App Store)

#### ACTOR 1 — Compliance Técnico, Páginas Legales y Telemetría Producción *(Completado; ajuste `seed-store-review.ts` en `Fase 12.5` `D12.3`)*
- [x] **F12.1:** crear `apps/web/src/app/privacidad/page.tsx`, `apps/web/src/app/soporte/page.tsx` (Guideline 5.1.1(v)) y `apps/web/prisma/seed-store-review.ts` *(requiere fix `D12.3` antes de usarse en revisión)*; enlazar `/privacidad` y `/soporte` en el pie de `apps/web/src/app/page.tsx`; actualizar `apps/web/src/app/api/v1/meta/client-policy/route.ts`, `apps/web/src/app/api/v1/health/route.ts` (uso R2 `ADMIN` vía `obtenerUsoDisciplinaR2` + `obtenerUsoProyectosR2`) y `docs/SDD.md` (§10.5).

#### ACTOR 2 — Release Engineering EAS, Google Play y App Store *(Completado en código y docs; ajustes OTA/`CAMERA` en `Fase 12.5`)*
- [x] **F12.2:** integrar guía operativa de publicación móvil en `docs/SDD.md` §10.7 (y eliminar `docs/MOBILE_RELEASE.md`) y validar `apps/mobile/assets/{icon,adaptive-icon,splash-icon}.png`; actualizar `apps/mobile/app.json` (IDs finales, permisos cámara, OTA `updates` + `runtimeVersion: appVersion`), `apps/mobile/app/(app)/cuenta.tsx` (enlaces `/privacidad`, `/soporte` y aviso institucional), `CONTEXT.md`, `CHANGELOG.md` y `docs/ROADMAP.md`.

#### Integración y Checkpoint — Fase 12 *(usuario)*
- [ ] Builds `production` `.aab` y `.ipa` vía EAS, push FCM v1/APNs verificado en ambos OS, prueba cerrada completada y `426` validado con `client-policy` accesible.

---

### Fase 12.5 — Correcciones Pre-Release de Auditoría Drift + Goldfish *(Completada en código; pendiente Checkpoint usuario)*

Diseño y contexto técnico en [SDD.md](SDD.md) §10.6. Reparto sin solapamiento:

#### ACTOR 1 (`apps/web/**`, `docs/SDD.md`)
- [x] **D12.1a [Blocker] — Alinear payloads push en backend:** actualizados `apps/web/src/modules/horas/service.ts` (`tipo: 'horas'`) y `apps/web/src/modules/solicitudes-staff/service.ts` (`tipo: 'staff', id: solicitudId`) para coincidir con `@becatrack/contracts` y `apps/mobile/src/lib/deep-links.ts`.
- [x] **D12.3 [Blocker] — Corregir `apps/web/prisma/seed-store-review.ts`:** adoptada **Opción A recomendada** (rama Neon aislada, login `'admin'` preservando `"Usuario_admin_activo"`, activación automática de `'2026-2'` si no hay periodo activo y fixtures demo idempotentes: `Evento`, `SolicitudStaff`, `RegistroHoras`, `Proyecto`).
- [x] **D12.4a [Blocker] — Alinear texto de `CAMERA` en `/privacidad`:** actualizado `apps/web/src/app/privacidad/page.tsx` al uso real exclusivo de escáner QR `ADMIN`.
- [x] **D12.5 [Blocker] — Reconciliar límites serverless (`apps/web/vercel.json`, `next.config.ts`, `horario/actions.ts`):** cubiertas rutas de exportación fuera de `/api/*` (`eventos/[id]/exportar`, `asistencia/[id]/exportar` con `maxDuration = 15`) y `horario/gestion` (`maxDuration = 60`), alineado `bodySizeLimit: '4mb'` y `MAX_CSV_BYTES`/`MAX_PDF_BYTES`/`MAX_PDF_REQUEST_BYTES` a `4 MB` (< `4.5 MB` Vercel) con partición automática en lotes `<= 3.5 MB` en `PdfUploadPanel.tsx`.
- [x] **D12.6a [Major] — Resolver flags `MOBILE_FORCE_UPDATE` y `MOBILE_MAINTENANCE_MODE` en `apps/web/src/lib/api-v1.ts`:** implementado enforcement en `evaluarVersionApp()` (`503 SERVICE_UNAVAILABLE` en mantenimiento, `426 APP_UPDATE_REQUIRED` contra `latestAppVersion` cuando `forceUpdate === true`) y corregido comentario `pnpm db:seed` en `apps/web/.env.example`.
- [x] **D12.9a [Major] — Endurecer cuota `UploadIntentR2` y retención:** limitado `UploadIntentR2` `PENDIENTE` por usuario (`<= 3`, `429 RATE_LIMITED`) en `disciplina/service.ts` y `proyectos/service.ts` vía `verificarYLimpiarUploadIntentsUsuario`, y añadida limpieza oportunista de filas expiradas en `UploadIntentR2`, `IntentoLogin` y `SesionMovil`.
- [x] **D12.10a [Major] — Limpiar 8 dependencias sin uso en `apps/web/package.json`:** retirados `three`, `@react-three/fiber`, `@react-three/drei`, `gsap`, `@gsap/react`, `lenis`, `motion` y `@types/three` *(residuos `next-env.d.ts` / `tsconfig.tsbuildinfo` confirmados ausentes en raíz)*.

#### ACTOR 2 (`packages/contracts/**`, `apps/mobile/**`, docs de producto/release)
- [x] **D12.1b [Blocker] — Soportar payloads push canónicos en móvil:** tipado `PushNotificationDataSchema` en `packages/contracts/src/push.ts` y actualizado `apps/mobile/src/lib/deep-links.ts` (aceptando `id`, fallback `solicitudId` y alias retrocompatibles `registro_horas`/`apoyo_staff`).
- [x] **D12.2 [Blocker] — Resolver pipeline EAS Update (OTA):** añadido `expo-updates` (`~29.0.20`, versión SDK 54) en `apps/mobile/package.json` y `channel` (`development`/`preview`/`production`) en `apps/mobile/eas.json`.
- [x] **D12.4b [Blocker] — Alinear `CAMERA` en `apps/mobile/app.json`:** acotados `NSCameraUsageDescription` y `cameraPermission` exclusivamente al escáner QR de asistencia (`Directiva OP-A`).
- [x] **D12.6b [Major] — Alinear `apps/mobile` con `client-policy`:** consulta de `GET /api/v1/meta/client-policy` al arranque en `app/_layout.tsx` con vista de mantenimiento + botón *Reintentar* y chequeo proactivo de `minAppVersion`/`forceUpdate`.
- [x] **D12.7 [Major] — Persistir push token para teléfonos compartidos:** guardado y borrado en `SecureStore` (`loadStoredPushToken`/`unregisterCurrentPushDevice`) en `apps/mobile/src/lib/push-client.ts`, integrado en `cuenta.tsx` y `cambiar-clave.tsx`.
- [x] **D12.8 [Major] — Fail-fast `EXPO_PUBLIC_API_URL` en `apps/mobile/src/lib/api-client.ts`:** bloqueado fallback `http://localhost:3000` y exigido `https://` cuando `EXPO_PUBLIC_APP_ENV` sea `preview` o `production`.
- [x] **D12.9b [Major] — Timeout en `uploadToPresignedR2`:** migrado a `FileSystem.createUploadTask` con timeout cancelable (`60 s`) en `apps/mobile/src/lib/r2-upload.ts`.
- [x] **D12.10b [Nit] — Limpieza móvil:** cableado `captureMobileError` en `api-client.ts` y `r2-upload.ts`, confirmado ausente `apps/mobile/npm`, y documentada la migración futura de `expo-file-system/legacy`.

#### Checkpoint — Fase 12.5 *(usuario — completado en verde)*
- [x] Ejecutado `pnpm install && pnpm prisma:validate && pnpm typecheck && pnpm lint && pnpm test && pnpm build:web` (`prisma validate` OK, `typecheck` 3/3, `lint` 3/3 con 0 errores, `test` **183/183**: `12/12` en `@becatrack/contracts` + `171/171` en 21 suites de `@becatrack/web`, y `build:web` 62/62 páginas).

---

## Tareas Pospuestas / Backlog *(Fases Anteriores — Sin Prioridad Activa)*

Tareas diferidas de fases previas, separadas para no confundirlas con el trabajo en curso:

- [ ] **P1.6 (Fase 3 — BD):** Alcance por periodo — evaluar/modelar `periodoId` para desactivaciones o bajas de dependencias acotadas por semestre.
- [ ] **P1.7 (Fase 3 — BD):** Limpieza de esquema legacy — eliminar tabla `AsignacionStaff` en migración final (confirmado sin referencias en código).
- [ ] **P2.6 (Fase 3 — Evolución):** Lector automático de notas académicas — carga y lectura automática de cortes/promedios desde documento.
- [ ] **P2.9 (Fase 3 — Extras v2 de Proyectos):** notificaciones/cron, pesos configurables por etapa, carpetas/versionado binario, `ProyectoHistorial`, vista diaria de calendario y PDF en servidor *(solo si el uso real lo exige)*.

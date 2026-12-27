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
  - Revalidación de `obtenerEstadoUsuario` en acciones/ramas `ADMIN` de `proyectos/{actions,tareas}.ts` sin `redirect()` (`sesionAdmin()`), `.max(2048)` en `validarUrlExterna`, bypass de caché local en Vercel (`process.env.VERCEL !== '1'`) en `src/lib/estado-usuario.ts` y fix de `requireMobileUser` (`!dependencia?.activa` dentro de `bektrack`; evolución del repo hermano móvil queda pendiente por no existir aún). `src/lib/limite-intentos.ts` permanece en memoria (aceptado para despliegue de un contenedor EC2; pendiente store compartido si escala a multi-instancia/Vercel).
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

## Fase 4 — Ajustes UX, Operativos y `AsignacionDependencia` Temporal *(Implementado en working tree — pendiente aplicar migración en Neon, pulir detalles menores y commitear)*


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

## Fase 5 — Pulido UI/UX, Reconstrucción de Horario y Rediseño de Disciplina / Actas PDF *(En curso — reparto sin solapamiento)*

Requerimientos en [PRD.md](PRD.md) §2.9; diseño técnico completo en [SDD.md](SDD.md) §7. *(Aprobado tras 2 iteraciones `egm-review-loop`, 0 Blockers.)*

> Cada archivo pertenece exclusivamente a un solo actor para permitir trabajo en paralelo entre `crm-op-actor1` (`ACTOR1`) y `crm-op-actor2` (`ACTOR2`) sin conflictos de merge.

### ACTOR 1 — Esquema, Migración #13, Motor PDF, Backend y Endpoints (`crm-op-actor1`)

Implementación incorporada en código. La migración y las verificaciones quedan pendientes de ejecución por el usuario.

- [x] **F5.1 — Esquema, configuración, assets y dependencias (`pdf-lib` + `@pdf-lib/fontkit`):**
  - Archivos: `package.json`, `next.config.ts`, `prisma/schema.prisma`, `prisma/migrations/<timestamp>_actas_plantillas/migration.sql`, `src/lib/db.ts`, `src/assets/acta/{banner-cuc,pie-cuc,firma-directora}.png`, `src/assets/fonts/RedHatDisplay-{Regular,Bold}.ttf`.
  - Tareas: añadir `pdf-lib` y `@pdf-lib/fontkit`; configurar `serverExternalPackages` y `outputFileTracingIncludes` en `next.config.ts`; crear `PlantillaActa`, `ActaLlamado` (`onDelete: Cascade`) y columnas nullable de emisión/snapshot/revocación en `ActaCompromiso`; seed idempotente de las 2 plantillas base en `migration.sql` (verificando que **no** contenga `DROP INDEX "AsignacionDependencia_becario_activa_key"`); subir `CURRENT_SCHEMA_VERSION` a `'v12-actas-plantillas'`.
- [x] **F5.2a — Backend de Disciplina, plantillas y endpoints PDF:**
  - Archivos nuevos: `src/modules/disciplina/acta-config.ts`, `src/modules/disciplina/plantillas.ts`, `src/modules/disciplina/acta-pdf.ts`, `src/app/api/disciplina/actas/preview/route.ts`, `src/app/api/disciplina/actas/[id]/pdf/route.ts`.
  - Archivos modificados: `src/modules/disciplina/actions.ts`.
  - Tareas: `soloAdminDisciplina`, lock `pg_advisory_xact_lock`, `emitirActaCompromiso`, `revocarActaCompromiso`, bloqueo antes de `updateMany` en `levantarLlamado`/`revisarExcusa`, guardia en `marcarActaFirmada`, algoritmo exacto en `reconciliarActasEnTx`, validación `Origin` proxy-safe en `preview` (`POST`) y autorización `403`/`409`/`200` en descarga (`GET`).
- [x] **F5.3a — Backend de CRM (`PromedioAcademico` y hitos):**
  - Archivo: `src/modules/crm/actions.ts`.
  - Tareas: bloquear `guardarPromedioAcademico` y `eliminarPromedioAcademico` retornando `{ ok: false, mensaje }`; añadir `obtenerHitosBecario(becarioId)` con `requireModule('crm')` y `findUnique` (DTO `HitoBecario`, sin `RegistroHoras`, orden descendente `America/Bogota`, tope 100 hitos).
- [x] **F5.6a — Pruebas backend:**
  - Archivo nuevo: `tests/disciplina-actas.test.ts`.
  - Archivo modificado: `tests/crm-crud.test.ts` (rechazo de promedios, `obtenerHitosBecario` sin horas y `eliminarBecario` con `ActaLlamado`).

### ACTOR 2 — UI/UX, Disciplina Frontend, CRM Modal, Horario Rebuild y Pruebas de Permisos (`crm-op-actor2`)

- [ ] **F5.2b — UI de Disciplina (Directiva y Becarios):**
  - Archivos: `src/app/(dashboard)/dashboard/disciplina/page.tsx`, `PanelDisciplinaAdmin.tsx`, `PanelDisciplinaBecario.tsx`, `FormExcusa.tsx`.
  - Tareas: añadir include `jornadaStaff` en consultas admin (`excusas`, `llamados`) y becario (`llamados`); en `PanelDisciplinaAdmin.tsx`, 3 tarjetas resumen como pestañas por registro con `FiltroColumnaExcel.tsx`, botones `"Emitir llamado"` y `"Plantillas de acta"`, y modales `<dialog>` con preview `fetch()` + `blob:` + `URL.revokeObjectURL`; en `PanelDisciplinaBecario.tsx`, quitar `disabled` en las 3 tarjetas + botón descarga solo tras emisión; actualizar copy de `FormExcusa.tsx`.
- [ ] **F5.3b — UI de CRM (`PromedioAcademico` y modal `Ver Ficha`):**
  - Archivos: `src/app/(dashboard)/dashboard/crm/page.tsx`, `TablaCrmBecarios.tsx`, `crm/[id]/page.tsx` + nuevo `ModalHitosBecario.tsx`.
  - Tareas: quitar `ultimoPromedio` y `"promedios"` del subtítulo; ocultar UI y `<form action=...>` de promedios en `crm/[id]/page.tsx`; conectar `Ver Ficha` a `ModalHitosBecario.tsx` (estados loading/vacío/error y botón `"Abrir ficha completa"`).
- [ ] **F5.4 — Ajustes puntuales UI (General, Dependencias, Becarios):**
  - Archivos: `src/app/(dashboard)/dashboard/page.tsx`, `src/modules/asistencia/components/MiQr.tsx`, `src/app/(dashboard)/dashboard/conteo-horas/page.tsx`, `src/app/(dashboard)/dashboard/solicitudes-staff/{page,FormSolicitudStaff,BandejaSolicitudesStaff}.tsx`, `src/app/(dashboard)/dashboard/registro-horas/{page,FormRegistro}.tsx` + nuevo `ModalRegistroHoras.tsx`, verificación DevTools en `src/app/(dashboard)/dashboard/proyectos/{page,[id]/page}.tsx`.
  - Tareas: quitar subtítulo CUC en Inicio; `MiQr` grande a la izquierda y barra compacta debajo en `BECARIO`; quitar botón rojo QR, `<div>` divisor y `QrCode` (mantener `Link`) en `conteo-horas`; `Solicitudes Staff` 40%/60% (`compacto` en `FormSolicitudStaff`, apilado de `<aside>` en `BandejaSolicitudesStaff`); `Registro de horas` tabla + `ModalRegistroHoras.tsx` (`!esAdmin`, `onExito`, `key={formKey}`, banner externo).
- [ ] **F5.5 — Reconstrucción de `Horario y Disponibilidad`:**
  - Archivos: `src/modules/horario/components/{HorarioWorkspace,SearchFilters,AvailableStudentsTable,WeeklyTimetable,StudentScheduleModal,CsvUploadPanel,PdfUploadPanel}.tsx` y eliminación de `src/modules/horario/horario.css`.
  - Tareas: migrar los 7 componentes a Tailwind v4 + tokens CUC de `globals.css`, retirar estilos inline y `CucLogo` duplicado, y verificar `/dashboard/horario` y `/dashboard/horario/gestion`.
- [ ] **F5.6b — Pruebas de permisos:**
  - Archivo: `tests/permissions.test.ts` (autorización de preview/descarga PDF por rol y ownership).

---

## Tareas Pospuestas / Backlog *(Fases Anteriores — Sin Prioridad Activa)*

Tareas diferidas de fases previas, separadas para no confundirlas con el trabajo en curso:

- [ ] **P1.6 (Fase 3 — BD):** Alcance por periodo — evaluar/modelar `periodoId` para desactivaciones o bajas de dependencias acotadas por semestre.
- [ ] **P1.7 (Fase 3 — BD):** Limpieza de esquema legacy — eliminar tabla `AsignacionStaff` en migración final (confirmado sin referencias en código).
- [ ] **P2.6 (Fase 3 — Evolución):** Lector automático de notas académicas — carga y lectura automática de cortes/promedios desde documento.
- [ ] **P2.9 (Fase 3 — Extras v2 de Proyectos):** notificaciones/cron, pesos configurables por etapa, carpetas/versionado binario, `ProyectoHistorial`, vista diaria de calendario y PDF en servidor *(solo si el uso real lo exige)*.

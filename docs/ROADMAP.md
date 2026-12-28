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

## Fase 5 — Pulido UI/UX, Reconstrucción de Horario y Rediseño de Disciplina / Actas PDF *(Mergeado en `dev` `b9ce98e` — cierre unificado `F5.7` pendiente)*

Requerimientos en [PRD.md](PRD.md) §2.9; diseño técnico y plan de cierre en [SDD.md](SDD.md) §7 y §7.5. *(Los commits `86477cc` y `001c22e` fueron mergeados en `dev`; las correcciones restantes se ejecutan en un solo bloque sin división por actores.)*

### Entrega inicial mergeada en `dev` (`F5.1–F5.6`)

- [x] **F5.1 — Esquema, configuración, assets y dependencias (`pdf-lib` + `@pdf-lib/fontkit`):** `package.json`, `next.config.ts`, `prisma/schema.prisma`, `prisma/migrations/20261227000100_actas_plantillas/migration.sql` (seed idempotente, sin `DROP INDEX "AsignacionDependencia_becario_activa_key"`), `src/lib/db.ts` (`v12-actas-plantillas`), `src/assets/acta/*` y `src/assets/fonts/*`. *(Migración #13 pendiente de aplicar en Neon.)*
- [x] **F5.2a — Backend de Disciplina, plantillas y endpoints PDF:** `acta-config.ts`, `plantillas.ts`, `acta-pdf.ts`, `disciplina/actions.ts`, `/api/disciplina/actas/preview` y `/api/disciplina/actas/[id]/pdf`. *(Ajustes de CRLF/sanitización/mensaje en `F5.7`.)*
- [x] **F5.3a — Backend de CRM (`PromedioAcademico` y hitos):** bloqueadas `guardarPromedioAcademico` y `eliminarPromedioAcademico`, añadida `obtenerHitosBecario(becarioId)`.
- [x] **F5.6a — Base de pruebas backend:** `tests/disciplina-actas.test.ts` y nuevos casos en `tests/crm-crud.test.ts`. *(Ampliación de endpoints en `F5.7`.)*
- [~] **F5.2b — UI de Disciplina (parcial, completar en `F5.7`):** 3 pestañas, modales de llamado/emisión y include `jornadaStaff` presentes; faltan prop `plantillas`, exclusión de `actasVinculadas`, firma objeto en `emitirActaCompromiso`, CRUD UI de plantillas, `cuerpoFinal`, lifecycle `previewUrl` y retiro de botón PDF admin.
- [~] **F5.3b — UI de CRM (parcial, completar en `F5.7`):** `ultimoPromedio` y UI de promedios retirados; `ModalHitosBecario.tsx` requiere alinear tipo `HitoBecario` (`fecha` en vez de `fechaTexto`) y `useId()`.
- [~] **F5.4 — Ajustes puntuales UI (parcial, completar en `F5.7`):** subtítulo de Inicio y botón QR en `conteo-horas` retirados; `Solicitudes Staff` 40%/60% listo; faltan ajuste `1366×768` en `MiQr`, quitar doble encabezado/marco en `ModalRegistroHoras.tsx` y revisar tipografía de `proyectos/{page,[id]/page}.tsx`.
- [~] **F5.5 — Reconstrucción de `Horario y Disponibilidad` (parcial, completar en `F5.7`):** `horario.css` eliminado y migrado a Tailwind v4; faltan fix `peer-focus-visible`, `<button>` en dropdowns, migración de `style={{ ... }}` estáticos en `WeeklyTimetable.tsx`, `revokeObjectURL` en `CsvUploadPanel.tsx` y limpieza de hexes no-CUC.
- [~] **F5.6b — Pruebas de permisos (parcial, completar en `F5.7`):** tests de `requireApiUser` presentes; faltan pruebas ejecutables de handlers PDF y ownership.

### F5.7 — Cierre unificado e integración en `dev` *(sin dividir por actores)*

Detalle técnico exacto, allowlist de archivos y tabla hex→token en [SDD.md](SDD.md) §7.5:

- [ ] **F5.7.1 — Contratos TS e integración (`disciplina/page.tsx`, `ModalHitosBecario.tsx`):** quitar `where: { activa: true }` y añadir `activa: true` + prop `plantillas={plantillas}`; añadir `becarioId` en `actas.map`/`llamados.map` + `vinculadoActaActiva` (`actasVinculadas`); importar `type { HitoBecario }` desde `@/modules/crm/actions` con `ETIQUETA_TIPO_HITO`, `useId()` y refetch al abrir.
- [ ] **F5.7.2 — Backend Disciplina, Staff, R2 & PDF (`plantillas.ts`, `acta-pdf.ts`, `disciplina/actions.ts`, `solicitudes-staff/queries.ts`, `preview/route.ts`, `pdf/route.ts`, `r2.ts`):** `normalizarSaltosLinea` + `sanitizarValorActa` (`z.preprocess` compatible con Zod 3.24.2); `PlantillaActaUpdateSchema` (`activa: z.boolean()` explícito) + `P2025` + `descripcion: null` (controles rechazados); `SolicitudActaSchema.cuerpoFinal` (`.optional()` antes de `.transform()`, `max(12000)`, `"" → undefined`); `errorTextoResuelto` manteniendo `validarTextoResuelto(): boolean` + `ActaPdfValidacionError`; `prepararActaCompromiso` ignorando `cuerpoFinal`; `marcarActaFirmada` mensaje actualizado; `emitirLlamadoManual` validando becario activo; `revocarActaCompromiso` con `recrearBorrador = false`; cache de 4 assets + lectura de firma desde R2 vía `ACTA_FIRMA_R2_KEY` (sin firma en `vistaPrevia`) + `envolver(..., { permitirCorte })` + `nombreCorto` sin truncar + `verificarCabeEnUnaPagina` fuera del advisory lock; **fix bug crítico 12h AM/PM en `cerrarJornadaStaff` y `calcularValoracionPendiente` (regex estricta + `toMin`)**; `preview` `Origin` estricto (`AUTH_TRUST_HOST`), byte-cap UTF-8 (`413`) y separación `400`/`500`; `pdf` check `visibleBecario` (`403`) + `try/catch` (`500`); `sanitizarNombreArchivo` con `.normalize('NFD')`.
- [ ] **F5.7.3 — UI completa de Disciplina (`PanelDisciplinaAdmin.tsx`, `PanelDisciplinaBecario.tsx`, `FormExcusa.tsx`):** importar `guardarPlantillaActa`/`prepararActaCompromiso`; tipos actualizados (`ActaAdminItem.becarioId`, `LlamadoAdminItem.{becarioId,vinculadoActaActiva}`, `PlantillaActaItem.activa`); filtro `p.activa` y `!l.vinculadoActaActiva`; objeto en `emitirActaCompromiso`; `"Preparar texto"` + `<textarea>` `cuerpoFinal`; `AbortController` + `previewUrlRef` (limpiar también en `onChange` de `cuerpoFinal`) + `iniciarTransicion`; modal CRUD `"Plantillas de acta"` en cabecera (`descripcion: descripcion.trim() || null`); retirar botón `PDF` Admin y `puedeDescargar`; badge `Anulada` para borradores auto-anulados; mantener `accionDialogo` abierto si `!res.ok` o `catch`; checkbox `recrearBorrador` en `REVOCAR`; reset de `emitirLlamadoManual`; `"Llamados vigentes"`, contador `estado !== 'ANULADA'` (admin y becario) y ordenamiento por `estado` en `FiltroColumnaExcel`; etiqueta `"En elaboración (aún sin emitir)"` en `PanelDisciplinaBecario`; copy de revocación previa en `FormExcusa`.
- [ ] **F5.7.4 — Pulidos UI (`ModalRegistroHoras.tsx`, `FormRegistro.tsx`, `dashboard/page.tsx`, `MiQr.tsx`, `proyectos/page.tsx`, `proyectos/[id]/page.tsx`):** prop `enModal` en `FormRegistro` (sin doble tarjeta/título; pasar en `ModalRegistroHoras.tsx:85`) y `step="0.1"`; `MiQr compacto` (`260px`, pasar en `dashboard/page.tsx:159`) para `1366×768`; mantener eliminado subtítulo de bienvenida; alinear pesos `font-bold` en `proyectos/page.tsx` (L110, L117, L150) y `<dt>` de `proyectos/[id]/page.tsx` (L97–118).
- [ ] **F5.7.5 — Cierre de Horario (`SearchFilters.tsx`, `AvailableStudentsTable.tsx`, `WeeklyTimetable.tsx`, `CsvUploadPanel.tsx`, `PdfUploadPanel.tsx`):** aislar radios `peer-focus-visible`; `<button type="button">` en dropdowns (incl. L157), `"-- Todos --"`/`"Todas"` y `<th aria-sort>`; 3 `style={{ ... }}` estáticos a Tailwind v4 (`w-[calc((100%_-_75px)/6)]` / `w-[calc((100%_-_80px)/6)]`); `URL.revokeObjectURL` en `CsvUploadPanel.tsx`; reemplazo completo según tabla hex→token de `SDD.md §7.5 #13`.
- [ ] **F5.7.6 — Cobertura real de pruebas (`tests/disciplina-actas.test.ts`, `tests/permissions.test.ts`, `tests/cierre-tecnico.test.ts`):** mocks completos (`generarActaPdf`, `ActaPdfValidacionError`, `becario.findFirst`, `llamadoAtencion.create`, `@/lib/periodo`, `@/lib/db`, `@/auth`, `@/lib/estado-usuario`), 3 llamadas `findUnique` en `emitirActaCompromiso`, CRUD plantillas (`P2002`, `P2025`, `descripcion: null`), CRLF/sanitización, `cuerpoFinal: ""` / `undefined`, `recrearBorrador`, `emitirLlamadoManual` inactivo, handlers `preview` (`403`/`413`/`400`/`500`/`200` + `AUTH_TRUST_HOST`) y `pdf` (`404`/`403` ownership + `visibleBecario`/`409`/`500`/`200`), y casos 12h AM/PM `'06:00 PM'`/`'10:00 AM'` con `ahoraMs` explícito en `cierre-tecnico.test.ts`.
- [ ] **F5.7.7 — Verificación manual, limpieza de historial de firma y migración #13 (usuario):** `npx prisma db push` ya fue retirado de `.github/workflows/deploy.yml` *(workflow legacy EC2; **no se usa AWS**, producción real es **Vercel + Neon**)*, `firma-directora.png` agregada a `.gitignore` y `ACTA_FIRMA_R2_KEY` a `.env.example`; falta sacar `firma-directora.png` del índice/historial público (`origin/ACTOR1`, `origin/dev`), subirla al bucket privado **Cloudflare R2** (`config/firma-directora.png`), configurar `AUTH_TRUST_HOST=true` + `AUTH_URL` + `ACTA_FIRMA_R2_KEY` en **Vercel**, ejecutar `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` (comprobar `.nft.json`) y aplicar `20261227000100_actas_plantillas` en Neon conservando `"AsignacionDependencia_becario_activa_key"`.

---

## Fase 6 — Correcciones Post-Despliegue Vercel/Neon (CRM, Multi-orden, Proyectos y Disciplina)

Diseño técnico completo en [SDD.md](SDD.md) §8. **Infraestructura real:** Vercel + Neon (**sin AWS/EC2**).  
**Orden de ejecución incremental (cada fase deja el repo estable, compilable y verificable):**

> **Cómo empezar a programar:** inicia estrictamente por **`F6.1`** (desbloquea producción de inmediato), sigue con **`F6.2`** (fix CSS de 5 minutos), luego **`F6.3`**, **`F6.4`** y finalmente **`F6.5`**. Ejecuta el checkpoint manual al terminar cada fase (`npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` cuando aplique).

### F6.1 — Producción Vercel + Neon: `Digest: 962156571` e Hitos CRM *(Incidencias 1 y 5 — Operación manual)*
- [ ] Revisar **Vercel → Logs** del deploy que sirve `bektrak.vercel.app` *(sic)* y confirmar si el error en `/dashboard/disciplina` es `P2021`/`P2022` (migración #13 faltante).
- [ ] Ejecutar `npx prisma migrate status` usando conexión **directa** (`DIRECT_URL`, sin pooler PgBouncer).
- [ ] Ejecutar `npm run db:deploy` (`npx prisma migrate deploy`) sobre Neon para aplicar `20261227000100_actas_plantillas` (crea `PlantillaActa`, `ActaLlamado`, columnas de `ActaCompromiso`, FKs/índices y 2 plantillas base).
- [ ] Confirmar que el índice parcial `"AsignacionDependencia_becario_activa_key"` **sigue existiendo** tras la migración.
- [ ] Confirmar `AUTH_TRUST_HOST=true`, `AUTH_URL` y `ACTA_FIRMA_R2_KEY` en Vercel *(recordar: `ACTA_FIRMA_R2_KEY` solo se exige al descargar PDFs emitidos, no al cargar `/dashboard/disciplina`)*.
- [ ] *Checkpoint F6.1:* abrir `/dashboard/disciplina` como `ADMIN` y `BECARIO` sin error 500; comprobar que `obtenerHitosBecario` deja de fallar en CRM.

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
- [ ] Ejecutar `npx prisma migrate status` (con `DIRECT_URL`) y `npm run db:deploy` en Neon.
- [ ] Confirmar que `"AsignacionDependencia_becario_activa_key"` sigue intacto y validar el caso de 6 llamados = 2 actas, carga/visualización/firma de PDF y descarga Excel en `/dashboard/disciplina`.

---

## Gate 0 y Fases 8–12 — Consolidación Monorepo, Extracción `service.ts`, API `/api/v1/*` y Cliente Móvil Expo *(Reparto sin Solapamiento entre `ACTOR 1` y `ACTOR 2`)*

Diseño técnico detallado (esquemas Prisma, sobre `/api/v1/*`, R2 prefirmado + `UploadIntentR2`, `post-response.ts`, lote QR con `nbf` y push FCM v1/APNs) en [SDD.md](SDD.md) §10; requerimientos funcionales y frontera Web-Only en [PRD.md](PRD.md) §2.11.

> **Regla estricta de paralelismo sin solapamientos y gobernanza:**
> - **Commits, merges y ejecución de pruebas/checkpoints** los realiza exclusivamente el **usuario** (los actores no ejecutan `git commit`, `git merge` ni corren suites salvo solicitud explícita).
> - Cada fase con contratos nuevos inicia con un micro-paso secuencial **`Paso X.0` (Congelación de Contratos)** ejecutado por `ACTOR 2` sobre `packages/contracts/**` y mergeado por el **usuario** a `main` antes de abrir las ramas paralelas de `ACTOR 1` y `ACTOR 2`.
> - En ejecución paralela, ningún archivo se comparte entre actores: **`ACTOR 1`** es dueño exclusivo de `apps/web/**` y `docs/SDD.md`; **`ACTOR 2`** es dueño exclusivo de `packages/contracts/**` (en `Paso X.0`), `apps/mobile/**`, `README.md`, `docs/PRD.md`, `docs/ROADMAP.md`, `docs/MOBILE_RELEASE.md`, `CONTEXT.md` y `CHANGELOG.md`.

### Gate 0 — Prerrequisitos de Higiene y Cierre Fase 7 *(Secuencial en `main` antes de Fase 8)*
- [ ] **G0.1 — Estado Neon y merge:** ejecutar `npx prisma migrate status` (`DIRECT_URL`) verificando estado de migraciones `#13`, `#14` y `#15`; mergear `refactor/disciplina` → `main` y ejecutar `npm run db:deploy` confirmando preservación de `"AsignacionDependencia_becario_activa_key"`, `"ProyectoMiembro"` y `"Usuario_admin_activo"`.
- [ ] **G0.2 — Purga git de firma expuesta:** ejecutar `git filter-repo --invert-paths --path src/assets/acta/firma-directora.png`, re-agregar `origin`, comprobar 0 ocurrencias en `git log --all`, force-push coordinado y validar webhook de Vercel.
- [ ] **G0.3 — Limpieza legacy:** eliminar `.github/workflows/deploy.yml` (EC2 legacy), eliminar el archivo huérfano `src/modules/horario/horario.css` y archivar/borrar el repositorio vacío `c:\Users\sebas\Downloads\crm-op\bektrack-mobile`.
- [ ] *Checkpoint Gate 0:* `npx prisma validate && npx tsc --noEmit && npm run lint && npm test && npm run build` en verde sobre `main`.

---

### Fase 8 — Monorepo `pnpm@9`, `@becatrack/contracts`, Seguridad Móvil y Primitivas de Plataforma

#### Paso 8.0a — Corte Estructural Único a Monorepo *(Secuencial en `main`, 1 PR)*
- [ ] Mover Next.js actual a `apps/web/` (`"name": "@becatrack/web"`, añadir `"typecheck": "tsc --noEmit"`, `"@becatrack/contracts": "workspace:*"`), retirar `package-lock.json` y generar `pnpm-lock.yaml`.
- [ ] Crear en raíz: `package.json` (`dev:web`, `dev:mobile`, `lint`, `typecheck`, `test`, `build:web`), `pnpm-workspace.yaml`, `.npmrc` (`node-linker=isolated`, `shamefully-hoist=false`), `eslint.boundaries.mjs` cableado en `apps/web/eslint.config.mjs`, `packages/contracts/eslint.config.mjs` y `apps/mobile/eslint.config.mjs`.
- [ ] Crear esqueletos `packages/contracts/` (`zod@3.24.2` puro) y `apps/mobile/` (Expo SDK 54 + Expo Router + `react@19.1.0` + `metro.config.js` monorepo + dependencias fijadas en [SDD.md](SDD.md) §10.5).
- [ ] Actualizar `apps/web/next.config.ts` (`outputFileTracingRoot: path.join(__dirname, '../..')`, `transpilePackages: ['@becatrack/contracts']`) y `.github/workflows/ci.yml` (`[dev, main]`, `pnpm@9`, jobs `contracts`/`web`/`mobile` + guard CI anti-`DROP INDEX` para `AsignacionDependencia_becario_activa_key`, `ProyectoMiembro` y `Usuario_admin_activo`).
- [ ] Cutover seguro Vercel: validar PR en proyecto Preview temporal con `Root Directory = apps/web` y, al mergear a `main`, cambiar atómicamente `Root Directory = apps/web` + **Ignored Build Step** (`git diff HEAD^ HEAD --quiet -- apps/web packages/contracts`) y borrar el proyecto temporal.

#### Paso 8.0b — Congelación de Contratos Fase 8 *(Secuencial `ACTOR 2` en `main`)*
- [ ] Crear `packages/contracts/src/{enums,errors,common,permissions,auth,push,meta}.ts`, `packages/contracts/tests/contracts.test.ts` y exportar en `packages/contracts/src/index.ts` (los **16** enums de Prisma sin `@prisma/client`; `LoginRequestSchema` con `z.string().trim().min(1)` sin `.email()` para aceptar `'admin'`).

#### ACTOR 1 — Esquema #16, Seguridad/Push/R2, Primitivas `/api/v1/*` y SDD *(Paralelo tras 8.0b)*
- [ ] **F8.1 — Migración #16 y `db.ts`:** añadir en `apps/web/prisma/schema.prisma` `Usuario.tokenVersion`, enums `ProveedorPush`, `PlataformaMovil`, `EstadoUploadIntent`, `ParticionCuotaR2` y modelos `SesionMovil`, `DispositivoPush` (`plataforma` nullable para backfill), `IntentoLogin` y `UploadIntentR2` (todos con `onDelete: Cascade`); crear `apps/web/prisma/migrations/20261229000100_mobile_auth_push_ratelimit/migration.sql` con backfill de `Usuario.expoPushToken`; actualizar `apps/web/src/lib/db.ts` (`CURRENT_SCHEMA_VERSION = 'v14-mobile-auth-push'`, cachear `globalForPrisma.prisma = db` también en producción).
- [ ] **F8.2 — Auth, rate limit async, CSRF y token QR v2:** migrar `apps/web/src/lib/limite-intentos.ts` a `db.intentoLogin` (`async`) y actualizar `apps/web/src/lib/acceso.ts` (`await` + `verificarAccesoConContexto`); ampliar `apps/web/src/lib/estado-usuario.ts` (`tokenVersion`, `debeCambiarClave`, `becarioId`, `dependenciaId`); actualizar `apps/web/src/lib/mobile-auth.ts` (Access JWT 15 min con `MOBILE_JWT_SECRET` + Refresh opaco 30 d rotatorio en `SesionMovil`); evolucionar `apps/web/src/lib/api-guards.ts` (`requireApiActor` con `403 PASSWORD_CHANGE_REQUIRED` + CSRF en cookie no-GET, preservando `requireApiUser` y `CABECERAS_DESCARGA_PRIVADA`); actualizar `apps/web/src/modules/asistencia/token.ts` (formato v2 con `nbfMs` y `QR_SIGNING_SECRET` + fallback legacy).
- [ ] **F8.3 — Infraestructura `/api/v1/*`, R2 prefirmado, Push y `cuenta/service.ts`:** crear `apps/web/src/lib/service-result.ts`, `logger.ts`, `post-response.ts` (`ejecutarPostRespuesta` sobre `after()` con fallback Vitest), `api-v1.ts` (`handleApiV1`, `X-Request-Id`, `426` eximiendo `/health`, `/meta/client-policy` y web), `push-transport.ts`, `pusher-auth.ts` (compartido con `apps/web/src/app/api/pusher/autorizar/route.ts`) y `apps/web/src/modules/cuenta/service.ts` (delegar desde `cuenta/actions.ts`); ampliar `apps/web/src/lib/r2.ts` (`'HEAD'`, `headObjetoR2`, `leerCabeceraBytesR2`, `copiarObjetoR2`, `generarUrlPrefirmadaGetR2`, `generarUrlPrefirmadaPutR2`), `apps/web/src/lib/r2-quota.ts` (sumar `UploadIntentR2` `PENDIENTE` + exportar `obtenerUsoProyectosR2`), `apps/web/src/lib/expo-push.ts` y `apps/web/src/lib/permissions.ts`.
- [ ] **F8.4 — Endpoints base `/api/v1/*`, retiro `/api/mobile/*`, pruebas y SDD:** crear `apps/web/src/app/api/v1/auth/{login,refresh,logout,me}/route.ts`, `cuenta/password/route.ts`, `push/{dispositivos,prueba}/route.ts`, `realtime/pusher/auth/route.ts`, `health/route.ts`, `meta/client-policy/route.ts`; eliminar las 5 rutas `apps/web/src/app/api/mobile/**`; crear `apps/web/tests/api-v1-auth-push.test.ts` y `apps/web/tests/contracts-parity.test.ts`; actualizar `apps/web/.env.example`, `tests/{mobile-auth,limite-intentos,expo-push,auditoria-hallazgos,permissions}.test.ts` y `docs/SDD.md` (§10.1).
- [ ] **F8.4b — Integración PWA instalable en `apps/web` *(solo `ACTOR 1`, sin dependencias npm)*:** crear `apps/web/src/app/manifest.ts` (`MetadataRoute.Manifest`), `apps/web/public/sw.js` (estrictamente `network-only` para `/api/*`, `/dashboard/*` y URLs R2; solo precarga `/offline` e íconos públicos), `apps/web/src/app/offline/page.tsx`, `apps/web/src/components/pwa/PwaRegister.tsx` e íconos `apps/web/public/icons/{icon-192,icon-512,icon-maskable-512}.png`; montar `PwaRegister` y `themeColor` en `apps/web/src/app/layout.tsx`; añadir cabeceras `no-cache, no-store` para `/sw.js` en `apps/web/next.config.ts`.

#### ACTOR 2 — Shell Base `apps/mobile` y Documentación Base *(Paralelo tras 8.0b)*
- [ ] **F8.5 — Fundamentos cliente móvil:** crear `apps/mobile/src/theme/tokens.ts`, `apps/mobile/src/lib/{api-client,auth-store,query-client,push-client}.ts`, `apps/mobile/app/{_layout,login,cambiar-clave,actualizacion-requerida}.tsx`, `apps/mobile/app/(app)/{_layout,cuenta}.tsx` y `apps/mobile/eas.json`.
- [ ] **F8.6 — Documentación:** actualizar `README.md` (retirar referencias AWS EC2, documentar monorepo + Vercel + Neon + R2 + PWA instalable + guía LAN/túnel), `docs/PRD.md` (§2.11), `docs/ROADMAP.md`, `CONTEXT.md` y `CHANGELOG.md`.

#### Integración y Checkpoint — Fase 8 *(ejecutado por el usuario)*
- [ ] El **usuario** hace merge, ejecuta migración #16 en Neon (`pnpm --filter @becatrack/web db:deploy`), configura regla lifecycle **24 h sobre `staging/`** en Cloudflare R2, corre `pnpm -r typecheck && pnpm -r lint && pnpm -r test && pnpm --filter @becatrack/web build` y verifica instalación PWA + `/offline`.

---

### Fase 9 — Ola 1: Extracción `service.ts` Core + App Móvil Demo (`BECARIO` Completo + `ADMIN` QR en Vivo)

#### Paso 9.0 — Congelación de Contratos Fase 9 *(Secuencial `ACTOR 2` en `main`)*
- [ ] Crear `packages/contracts/src/{asistencia,horas,staff,disciplina,proyectos,archivos}.ts`; actualizar `packages/contracts/src/index.ts` y `packages/contracts/tests/contracts.test.ts`.

#### ACTOR 1 — Servicios Core Ola 1 y Endpoints `/api/v1/*` *(Paralelo tras 9.0)*
- [ ] **F9.1 — Extracción `service.ts`:** crear `apps/web/src/modules/asistencia/service.ts` (lote QR 8 tokens + CRUD eventos + calendario por rol con IDs), `horas/service.ts` (resumen becario), `solicitudes-staff/service.ts` (turnos becario), `disciplina/service.ts` (becario + excusas 2-step R2 + `firmarActaBecario`) y `proyectos/service.ts` (becario + evidencias 2-step R2 + tareas propias); actualizar `asistencia/{procesar-escaneo,queries,actions}.ts`, `disciplina/actions.ts` y `proyectos/{actions,tareas}.ts` como adaptadores delgados web.
- [ ] **F9.2 — Rutas `/api/v1/*` Ola 1, pruebas y SDD:** crear `apps/web/src/app/api/v1/becario/{inicio,horas,apoyos-staff,disciplina}/route.ts`, `asistencia/{qr-lote,escanear}/route.ts`, `eventos/route.ts`, `eventos/[id]/route.ts`, `eventos/activos/route.ts`, `calendario/route.ts`, `disciplina/excusas/{upload-intent,upload-commit}/route.ts`, `disciplina/actas/[id]/firmar/route.ts`, `proyectos/route.ts`, `proyectos/[id]/route.ts`, `proyectos/[id]/evidencias/{upload-intent,upload-commit,enlace}/route.ts`, `proyectos/[id]/etapas/[etapaId]/enviar-revision/route.ts`, `proyectos/tareas/[id]/route.ts`, `archivos/[tipo]/[id]/url-descarga/route.ts`; crear `apps/web/tests/api-v1-ola1.test.ts` y actualizar `docs/SDD.md` (§10.2).

#### ACTOR 2 — Pantallas `BECARIO`, Escáner QR `ADMIN` y EAS Dev Build *(Paralelo tras 9.0)*
- [ ] **F9.3 — Helpers nativos y vistas `BECARIO`:** crear `apps/mobile/src/lib/{media-compress,r2-upload,pusher-client,deep-links}.ts`, `apps/mobile/app/(app)/(becario)/{_layout,index,calendario,apoyos-staff,horas,disciplina}.tsx` y `apps/mobile/app/(app)/(becario)/proyectos/{index,[id]}.tsx`.
- [ ] **F9.4 — Escáner QR `ADMIN` y docs:** crear `apps/mobile/app/(app)/(admin)/_layout.tsx` y `apps/mobile/app/(app)/(admin)/escanear/{index,[eventoId]}.tsx` (Pusher acotado a foco + `AppState`); actualizar `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app.json` (`becatrack://` + permisos cámara), `CONTEXT.md`, `CHANGELOG.md` y `docs/ROADMAP.md`.

#### Integración y Checkpoint — Fase 9
- [ ] Gate completo monorepo + demo funcional en Expo Go + primer **EAS Development Build APK** validando push reales vía `POST /api/v1/push/prueba` sobre FCM v1.

---

### Fase 10 — Ola 2: Extracción `service.ts` (Dependencias, Staff, Horas y Cierre Jornada) + Módulo `DEPENDENCIA` + APK Preview

#### Paso 10.0 — Congelación de Contratos Fase 10 *(Secuencial `ACTOR 2` en `main`)*
- [ ] Crear `packages/contracts/src/dependencias.ts`; ampliar `packages/contracts/src/{horas,staff,disciplina,index}.ts` y `packages/contracts/tests/contracts.test.ts`.

#### ACTOR 1 — Servicios Ola 2, Push de Negocio y `/api/v1/*` *(Paralelo tras 10.0)*
- [ ] **F10.1 — Extracción `service.ts`:** crear `apps/web/src/modules/dependencias/service.ts` (CRUD, `alternarActiva`, `cambiarClave` incl. masivo `null` con `TextEncoder` y revocación `SesionMovil`, `eliminarPerfil`, asignar/quitar/trasladar; mantiene `dependencias/importar.ts` web-only); ampliar `horas/service.ts` (`registrarHoras`, `eliminarRegistroHoras`, `obtenerConteoHorasAdmin`), `solicitudes-staff/service.ts` (crear/aprobar/rechazar/eliminar/valoraciones) y `disciplina/service.ts` (`cerrarJornadaStaffService` preservando `reconciliarActasEnTx` y `bloquearActas`); delegar desde `horas/actions.ts`, `solicitudes-staff/actions.ts`, `disciplina/actions.ts` y `dependencias/actions.ts` migrando push a `notificarUsuariosPush`.
- [ ] **F10.2 — Rutas `/api/v1/*` Ola 2, pruebas y SDD:** crear `apps/web/src/app/api/v1/dependencia/inicio/route.ts`, `horas/registros/route.ts`, `horas/registros/[id]/route.ts`, `horas/conteo/route.ts`, `staff/solicitudes/route.ts`, `staff/solicitudes/[id]/route.ts`, `staff/solicitudes/[id]/{aprobar,rechazar,valoraciones}/route.ts`, `staff/jornadas/[id]/cerrar/route.ts`, `dependencias/route.ts`, `dependencias/[id]/route.ts`, `dependencias/[id]/asignaciones/route.ts`, `dependencias/[id]/asignaciones/[becarioId]/route.ts`, `dependencias/asignaciones/trasladar/route.ts`; crear `apps/web/tests/api-v1-ola2.test.ts`; actualizar `tests/{cierre-tecnico,dependencias}.test.ts` y `docs/SDD.md` (§10.3).

#### ACTOR 2 — UI `DEPENDENCIA`, Staff/Horas `ADMIN`, Sentry y APK Preview *(Paralelo tras 10.0)*
- [ ] **F10.3 — Vistas `DEPENDENCIA` y `ADMIN` operativo:** crear `apps/mobile/src/lib/crash-reporting.ts` (`@sentry/react-native`), `apps/mobile/app/(app)/(dependencia)/{_layout,index,registro-horas,solicitudes-staff,calendario}.tsx`, `apps/mobile/app/(app)/(admin)/staff/{index,[id]}.tsx` y `apps/mobile/app/(app)/(admin)/horas/index.tsx`; actualizar `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app/(app)/(admin)/_layout.tsx`, `apps/mobile/app.json`, `CONTEXT.md`, `CHANGELOG.md` y `docs/ROADMAP.md`.

#### Integración y Checkpoint — Fase 10
- [ ] Gate completo monorepo + compilar **APK `preview`** vía EAS y probar en campo con los 3 roles.

---

### Fase 11 — Ola 3: Extracción `service.ts` Admin Restante + Paridad Móvil `ADMIN`

#### Paso 11.0 — Congelación de Contratos Fase 11 *(Secuencial `ACTOR 2` en `main`)*
- [ ] Crear `packages/contracts/src/{crm,periodos,tareas,metricas,horario,semaforo}.ts`; ampliar `packages/contracts/src/{disciplina,proyectos,index}.ts` y `packages/contracts/tests/contracts.test.ts`.

#### ACTOR 1 — Servicios Admin Restantes, Builders Excel y `/api/v1/*` *(Paralelo tras 11.0)*
- [ ] **F11.1 — Extracción `service.ts` y queries:** crear `apps/web/src/modules/crm/service.ts` (`editarBecario` revoca `SesionMovil` si recibe `nuevaClave` y usa `TextEncoder`), `periodos/service.ts`, `tareas/service.ts`, `metricas/queries.ts` (13 agregaciones extraídas de `metricas/page.tsx`), `horario/queries.ts` (solo lectura; `horario/actions.ts` queda web-only), `proyectos/exportar.ts` y `asistencia/exportar.ts`; completar ramas Admin de `disciplina/service.ts` y `proyectos/service.ts`; delegar desde `disciplina/actions.ts`, `proyectos/{actions,tareas}.ts`, `crm/actions.ts`, `periodos/actions.ts`, `tareas/actions.ts`, `metricas/page.tsx`, `api/proyectos/exportar/route.ts` y `dashboard/eventos/[id]/exportar/route.ts`; reutilizar `@becatrack/contracts` en `proyectos-etiquetas.ts` y `tareas/semaforo.ts`.
- [ ] **F11.2 — Rutas `/api/v1/*` Ola 3, pruebas y SDD:** crear `apps/web/src/app/api/v1/admin/inicio/route.ts`, `eventos/[id]/cerrar-asistencia/route.ts`, `disciplina/admin/route.ts`, `disciplina/excusas/[id]/revisar/route.ts`, `disciplina/llamados/route.ts`, `disciplina/llamados/[id]/levantar/route.ts`, `disciplina/actas/{upload-intent,upload-commit}/route.ts`, `disciplina/actas/[id]/{visibilidad,marcar-firmada,revocar}/route.ts`, `proyectos/[id]/{gestion,miembros,etapas}/route.ts`, `proyectos/[id]/etapas/reordenar/route.ts`, `proyectos/[id]/etapas/[etapaId]/revisar/route.ts`, `proyectos/[id]/tareas/route.ts`, `proyectos/carga/route.ts`, `crm/becarios/route.ts`, `crm/becarios/[id]/route.ts`, `crm/becarios/[id]/{seguimientos,horas-requeridas,servicio-periodo}/route.ts`, `periodos/route.ts`, `periodos/[id]/route.ts`, `tareas/route.ts`, `tareas/[id]/route.ts`, `metricas/route.ts`, `horario/disponibilidad/route.ts`, `exportar/{proyectos,disciplina}/route.ts` y `exportar/eventos/[id]/route.ts`; ampliar `api/v1/proyectos/route.ts` (`POST`) y `api/v1/proyectos/tareas/[id]/route.ts` (`DELETE`); crear `apps/web/tests/api-v1-ola3.test.ts` y actualizar `docs/SDD.md` (§10.4).

#### ACTOR 2 — UI `ADMIN` Completa, Share Sheet y Cierre Documental *(Paralelo tras 11.0)*
- [ ] **F11.3 — Vistas `ADMIN` y exportaciones móviles:** crear `apps/mobile/src/lib/share-export.ts`, `apps/mobile/app/(app)/(admin)/{index,mas}.tsx`, `eventos/{index,[id]}.tsx`, `disciplina/index.tsx`, `proyectos/{index,[id]}.tsx`, `crm/{index,[id]}.tsx`, `dependencias/index.tsx`, `periodos/index.tsx`, `tareas/index.tsx`, `metricas/index.tsx` y `horario/index.tsx` (solo consulta con aviso web-only para carga masiva); actualizar `apps/mobile/app/(app)/_layout.tsx`, `apps/mobile/app/(app)/(admin)/_layout.tsx`, `docs/PRD.md` (§2.11), `docs/ROADMAP.md`, `CONTEXT.md` y `CHANGELOG.md`.

#### Integración y Checkpoint — Fase 11
- [ ] Gate completo monorepo + validación manual en teléfono y tablet (`< 768 px` y `>= 768 px`).

---

### Fase 12 — Publicación en Tiendas Oficiales (Google Play y Apple App Store)

#### ACTOR 1 — Compliance Técnico, Páginas Legales y Telemetría Producción
- [ ] **F12.1:** crear `apps/web/src/app/privacidad/page.tsx`, `apps/web/src/app/soporte/page.tsx` (Guideline 5.1.1(v)) y `apps/web/prisma/seed-store-review.ts` (3 cuentas demo); actualizar `apps/web/src/app/api/v1/meta/client-policy/route.ts`, `apps/web/src/app/api/v1/health/route.ts` (uso R2 `ADMIN` vía `obtenerUsoDisciplinaR2` + `obtenerUsoProyectosR2`) y `docs/SDD.md` (§10.5).

#### ACTOR 2 — Release Engineering EAS, Google Play y App Store
- [ ] **F12.2:** crear `docs/MOBILE_RELEASE.md` y `apps/mobile/assets/{icon,adaptive-icon,splash-icon}.png`; actualizar `apps/mobile/app.json` (IDs finales, permisos, OTA `updates`), `apps/mobile/app/(app)/cuenta.tsx` (enlaces `/privacidad`, `/soporte` y aviso institucional), `CONTEXT.md`, `CHANGELOG.md` y `docs/ROADMAP.md`.

#### Integración y Checkpoint — Fase 12
- [ ] Builds `production` `.aab` y `.ipa` vía EAS, push FCM v1/APNs verificado en ambos OS, prueba cerrada completada y `426` validado con `client-policy` accesible.

---

## Tareas Pospuestas / Backlog *(Fases Anteriores — Sin Prioridad Activa)*

Tareas diferidas de fases previas, separadas para no confundirlas con el trabajo en curso:

- [ ] **P1.6 (Fase 3 — BD):** Alcance por periodo — evaluar/modelar `periodoId` para desactivaciones o bajas de dependencias acotadas por semestre.
- [ ] **P1.7 (Fase 3 — BD):** Limpieza de esquema legacy — eliminar tabla `AsignacionStaff` en migración final (confirmado sin referencias en código).
- [ ] **P2.6 (Fase 3 — Evolución):** Lector automático de notas académicas — carga y lectura automática de cortes/promedios desde documento.
- [ ] **P2.9 (Fase 3 — Extras v2 de Proyectos):** notificaciones/cron, pesos configurables por etapa, carpetas/versionado binario, `ProyectoHistorial`, vista diaria de calendario y PDF en servidor *(solo si el uso real lo exige)*.

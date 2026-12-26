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

#### Tanda 1: Proyectos MVP *(Implementado en local — pendiente commit)*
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

#### Tanda 2: Proyectos v1.1 (Backend) *(Implementado en local — pendiente commit)*
- [x] **P1.5 — Modelo y acciones de `ProyectoTarea`:**
  - Archivos: `prisma/schema.prisma`, `prisma/migrations/20261224000500_proyecto_tareas/migration.sql`, `src/lib/db.ts`, `src/modules/proyectos/tareas.ts`.
  - Tabla `ProyectoTarea` independiente, `EstadoTarea` + `VENCIDA` calculada, validación de pertenencia (`asignadoAId` miembro activo y `etapaId` del proyecto), y `CURRENT_SCHEMA_VERSION = 'v10-proyecto-tareas'` en `src/lib/db.ts`.

#### Bloque Refactorización y Limpieza *(Pendiente — sin cambios de esquema ni UI)*
- [ ] **R1.1 — Centralizar fechas `America/Bogota` (`src/lib/fechas.ts`):**
  - Archivos: `src/lib/fechas.ts` (nuevo, 100% puro sin `zod`), `src/lib/proyecto-fechas.ts`, `src/modules/asistencia/{queries,actions}.ts`, `src/modules/horas/actions.ts`, `src/modules/solicitudes-staff/actions.ts`, `src/modules/proyectos/{actions,tareas}.ts`, `src/modules/disciplina/actions.ts`.
  - Exportar `fechaYmdBogota`, `hoyBogotaYmd`, `parseFechaBogota` (rollover check `2026-02-31` → `NaN` + fallback `new Date(v)`) y `finDeHoyBogota`. Preservar sufijo `-05:00` en `asistencia/actions.ts`, cota `finDeHoyBogota()` en `horas/actions.ts` y mensaje exacto de calendario en `solicitudes-staff/actions.ts`.
- [ ] **R1.2 — Centralizar sanitización de nombres de archivo (`src/lib/r2.ts`):**
  - Archivos: `src/lib/r2.ts`, `src/modules/disciplina/actions.ts`, `src/modules/proyectos/actions.ts`, `src/app/api/excusas/[id]/soporte/route.ts`, `src/app/api/proyectos/archivos/[id]/route.ts`.
  - Añadir `sanitizarNombreArchivo(nombre, maxLen = 200)` en `src/lib/r2.ts` (preservar fallback `|| \`soporte.${ext}\`` en `disciplina` y `|| 'archivo'` en `proyectos`).
- [ ] **R1.3 — Helper de autenticación API (`src/lib/api-guards.ts`):**
  - Archivos: `src/lib/api-guards.ts` (nuevo, sin `react` ni `next/navigation`), `src/app/api/excusas/[id]/soporte/route.ts`, `src/app/api/proyectos/archivos/[id]/route.ts`, `src/app/api/proyectos/exportar/route.ts`, `src/app/(dashboard)/dashboard/eventos/[id]/exportar/route.ts`, `src/app/api/pusher/autorizar/route.ts`.
  - `requireApiUser(rolesPermitidos?: Rol[])` con `activo` + `dependenciaActiva` y `CABECERAS_DESCARGA_PRIVADA`, pasando roles explícitos en los 5 endpoints (`['ADMIN', 'BECARIO']` en `excusas/soporte` y `proyectos/archivos`).

#### Fase 3 — Cierre de BD (ACTOR 1)
- [ ] **P1.6 — Alcance por periodo (si se aprueba):** evaluar/modelar `periodoId` para desactivaciones o bajas de dependencias acotadas por semestre.
- [ ] **P1.7 — Limpieza de esquema legacy:** eliminar tabla `AsignacionStaff` en migración final (confirmado sin referencias en código).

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

#### Bloque Refactorización y Limpieza *(Pendiente — sin cambios de esquema ni UI)*
- [ ] **R2.1 — Eliminar assets boilerplate de `public/`:**
  - Eliminar `public/file.svg`, `public/globe.svg`, `public/next.svg`, `public/vercel.svg` y `public/window.svg` (0 referencias en `src/`).
- [ ] **R2.2 — Reubicar componente huérfano `MisSolicitudesStaff.tsx`:**
  - Mover `src/app/(dashboard)/dashboard/staff/MisSolicitudesStaff.tsx` a `src/app/(dashboard)/dashboard/apoyos-staff/MisSolicitudesStaff.tsx` y actualizar import en `apoyos-staff/page.tsx`.
- [ ] **R2.3 — Desacoplar fechas en UI y extraer `ModalDetalleEvento.tsx`:**
  - Archivos: `src/components/calendario/fechas.ts`, `src/components/proyectos/CamposProyecto.tsx`, `src/app/(dashboard)/dashboard/proyectos/page.tsx`, `src/app/(dashboard)/dashboard/proyectos/[id]/page.tsx`, `src/app/(dashboard)/dashboard/eventos/CalendarioEventos.tsx`, `src/app/(dashboard)/dashboard/eventos/ModalDetalleEvento.tsx` (nuevo).
  - Delegar/importar fechas desde `src/lib/fechas.ts` y extraer el modal de detalle (L306–L452) manteniendo exactamente las mismas clases Tailwind y comportamiento.
  - Verificar gate completo: `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm run build` y `npm test`.

#### Fase 3 — v2 y Evolución (ACTOR 2)
- [ ] **P2.6 — Lector automático de notas académicas:** omitido por indicación del responsable de esta entrega.
- [x] **P2.7 — Tiempo real / Pusher:** migración a canales privados `private-*` y monitoreo de cuota Sandbox (o evaluación de alternativa open-source tipo Soketi).
- [x] **P2.8 — Métricas y `README.md`:** ampliado `/dashboard/metricas` y actualizado `README.md`.
- [ ] **P2.9 — Extras v2 de Proyectos (solo si el uso real lo exige):** notificaciones/cron, pesos configurables por etapa, carpetas/versionado binario, `ProyectoHistorial`, vista diaria de calendario y PDF en servidor.

# SDD — Arquitectura y Diseño Técnico Detallado (BecaTrack)

Diseño técnico contrastado con el código real de `bektrack` (`prisma/schema.prisma`, `package.json`, `src/lib/*`, `src/modules/*`, `src/app/(dashboard)/dashboard/*`).  
Para requerimientos funcionales ver [PRD.md](PRD.md). Para fases ver [ROADMAP.md](ROADMAP.md).

---

## 1. Stack y Piezas Existentes (Reutilizar)

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4.
- **Datos y auth:** PostgreSQL 16 + Prisma 6 + Auth.js v5 (`src/auth.ts`, `src/lib/guards.ts`, `src/lib/permissions.ts`).
- **Tiempo real y push:** implementados **sin SDK npm** mediante `fetch` + `node:crypto`:
  - `src/lib/pusher.ts` (Pusher Sandbox; tope 100 conexiones concurrentes / 200,000 mensajes diarios).
  - `src/lib/expo-push.ts` (Expo Push Notifications).
- **Parsers instalados en `package.json`:** `csv-parse`, `exceljs`, `pdf-parse` (reutilizar en importador Bloque B; no hay librería de calendario ni fechas instalada).
- **Componentes UI / módulos listos:** `SidebarShell.tsx`, `BandejaSolicitudesStaff.tsx`, `PanelAprobacionStaff.tsx`, `TablaEvaluacionStaff.tsx`, `FiltroColumnaExcel.tsx`, `TablaCrmBecarios.tsx`, `SelectorBecario`, `SelectorSimple`, `src/modules/horas/queries.ts`, `src/modules/solicitudes-staff/becario.ts`, `src/app/(dashboard)/dashboard/metricas/page.tsx`.
- **Rutas consolidadas:** `/dashboard/eventos` (con `/dashboard/staff` y `/dashboard/asistencia` redirigiendo aquí), `/dashboard/apoyos-staff`, `/dashboard/solicitudes-staff`, `/dashboard/registro-horas`, `/dashboard/conteo-horas`, `/dashboard/crm`, `/dashboard/crm/[id]`, `/dashboard/metricas`.

---

## 2. Decisiones Arquitectónicas Cerradas (Bloque A)

1. **Fuente única de verdad de Apoyos Staff:** `SolicitudStaff` → `SolicitudStaffJornada` → `SolicitudStaffBecario` (con `solicitud.estado === 'APROBADA'`). El modelo legacy `AsignacionStaff` no se usa en calendario, conteos ni métricas (no se elimina destructivamente en Bloque A).
2. **Lenguaje de dominio unificado:** `Becario` es la entidad y término principal. `Becario.municipio` manda frente a `Student.municipio` (módulo de Horario) y sincroniza hacia `Student` en ediciones/importaciones.
3. **Regla OP-A como dependencia propia:** `Directiva OP-A` designa Staff y Servicio Social tanto para sí misma como para otras dependencias. Por lo tanto:
   - Cada dependencia (incluida `OP-A` para dependencias marcadas con `Dependencia.esInstitucional = true`) valora su propio Staff y Servicio Social.
   - Sobre el Staff y Servicio Social de **otras dependencias**, `Directiva OP-A` visualiza la valoración en **solo lectura** (la Server Action rechaza cualquier intento de edición cruzada retornando `{ ok: false }` o mensaje de error).
4. **Reuniones con historial preservado:** eliminar una reunión que ya tiene escaneos QR no borra en cascada; se marca con `estado = CANCELADA` y conserva el historial de asistencia.
5. **Convocatoria de reuniones (lista congelada):** al crear o editar un `Evento`, `Directiva OP-A` selecciona la audiencia por criterio (general, promoción, carrera, municipio o selección manual) y el sistema persiste la **lista congelada** de becarios convocados en tabla intermedia (`EventoConvocado`). Cambios posteriores en el perfil de un becario no alteran retroactivamente reuniones pasadas.
6. **Permisos y tope de Servicio Social:** `BECARIO` **no** carga horas (`PERMISOS.BECARIO` se mantiene sin `registroHoras`). Solo cargan `DEPENDENCIA` y `ADMIN` (`Directiva OP-A` para sus becarios asignados). Tope técnico por registro: **500** horas.
7. **Fuera de alcance en Bloque A:**
   - **Módulo de Proyectos** (se diseñará como módulo aparte).
   - **Lector automático de documentos de notas** (PDF/imagen/OCR para cortes académicos).

---

## 3. Diseño Técnico — Bloque A

> [!IMPORTANT]
> `src/lib/db.ts` está en `CURRENT_SCHEMA_VERSION = 'v8-dependencia-email-unique'`. Existen las migraciones SQL versionadas `20261224000100_bloque_a/`, `20261224000200_bloque_b/` y `20261224000300_dependencia_email_unique/` en `prisma/migrations/` (ver §4.4 para el procedimiento en bases existentes).

### 3.1. Calendario (`src/app/(dashboard)/dashboard/eventos/CalendarioEventos.tsx`)
- **Esquema Prisma (`Evento` + `EventoConvocado`):**
  - `Evento`: agregar `horaFin String @default("")` (validar formato `HH:mm` y `horaFin > horaInicio` cuando ambos existan), `estado EstadoEvento @default(ACTIVA)` (`ACTIVA | CANCELADA`) y `criterioConvocatoria String?`.
  - `EventoConvocado`: tabla intermedia `(eventoId, becarioId)` con `@@unique([eventoId, becarioId])` para almacenar la lista congelada de convocados.
- **Acciones y queries:**
  - `src/modules/asistencia/actions.ts`: `editarEvento` (protegido con `soloAdmin()`, actualiza lista congelada en transacción), `reactivarEvento(id)` y `eliminarEvento` (marca `estado = 'CANCELADA'` si existen `escaneos`). Revalida `/dashboard/eventos`. **Validación:** `HoraEventoSchema` (`src/modules/asistencia/horario.ts`) exige cadena vacía o formato `HH:mm` válido (`00:00`–`23:59`) y orden cronológico cuando ambos están presentes.
  - **Fallback legacy de convocatoria (`src/modules/asistencia/queries.ts`):** `detalleEvento`, `historialBecarioPorId` e `itemsCalendarioBecario` comprueban `criterioConvocatoria !== null` / `criterioConvocatoria: null` para evitar que reuniones con convocatoria explícitamente vacía caigan al fallback legacy de "todos los becarios activos".
  - `src/modules/solicitudes-staff/becario.ts`: exponer `fechaIso` (`j.fecha.toISOString()`) en cada jornada (hoy solo retorna `fechaTexto` en `es-CO`).
- **Feed unificado `ItemCalendario`:**
  - `tipo: 'EVENTO' | 'STAFF'`, `id`, `titulo`, `fechaIso`, `horaInicio`, `horaFin`, `estado`, `lugar?`, `dependencia?: { nombre, responsable?, email? }`.
  - **`Directiva OP-A`:** ve todos los `Evento` + todas las jornadas de `SolicitudStaff` con `estado === 'APROBADA'`.
  - **`Becario`:** solo lectura de los `Evento` donde está en `EventoConvocado` (con `estado = 'ACTIVA'`, o `CANCELADA` señalizada si aplica) + sus jornadas `SolicitudStaffBecario` aprobadas mostrando la **Dependencia**.
- **Zona horaria:** agrupar días/semanas/meses y navegar usando `America/Bogota` (UTC-5).

### 3.2. Servicio Social (`RegistroHoras`)
- **Alineación con código real:**
  - Mantener `Decimal(4, 1)` (soporta hasta `999.9`), ajustando Zod a `.gt(0).max(500)`.
  - Cambiar `estado EstadoRegistro @default(APROBADO)` para alinear el esquema con `registrarHoras()`.
- **Campos nuevos en `prisma/schema.prisma` (`RegistroHoras`):**
  - `diasSemana String?` (días seleccionados, ej. `"Lunes, Miércoles, Viernes"`).
  - `responsable String?` (override opcional del `Dependencia.responsable`).
  - `calificacion Int?` (entero `1..5`, validado en Zod).
  - `comentario String?`.
- **Seguridad / RBAC:**
  - `BECARIO` **no** accede a `/dashboard/registro-horas` ni puede invocar `registrarHoras`.
  - En `registrarHoras()`, solo la dependencia dueña (`DEPENDENCIA`) o `Directiva OP-A` cuando `dependencia.esInstitucional === true` puede escribir `calificacion` y `comentario` (se rechaza cualquier intento cruzado en servidor).

### 3.3. CRM de Becarios (`Becario`)
- **Campos nuevos en `prisma/schema.prisma`:**
  - `municipio String?` (fuente principal; `crearBecario` y `editarBecario` sincronizan hacia `Student.municipio`).
  - `nivelIngles String?` (ej. CEFR `A1–C2` o `"No reportado"`).
  - **Promedios por semestre/corte:** modelo `PromedioAcademico` (`id`, `becarioId`, `periodo`, `corte String @default("FINAL")`, `promedio Decimal(3,2)`, `creadoEn`, `actualizadoEn`) con `@@unique([becarioId, periodo, corte])` — preparado para soportar cortes dentro de un semestre y, en fase futura, carga automática desde documentos.
- **Archivos a actualizar:** `src/modules/crm/actions.ts`, `TablaCrmBecarios.tsx`, `FormBecario`, `GestionBecario` y `src/app/(dashboard)/dashboard/crm/[id]/page.tsx`.

---

## 4. Diseño Técnico — Bloque B (Decisiones cerradas)

> [!IMPORTANT]
> Las variables de Cloudflare R2 se documentan en `.env.example`. Ver §4.4 para el historial de migraciones.

### 4.1. Periodo Académico Global (`PeriodoAcademico`)
- **Modelo:** `PeriodoAcademico(id, codigo @unique, nombre, activo, visibleAdmin, visibleBecario, visibleDependencia, creadoEn, actualizadoEn)`.
- **Alcance transversal:** relación opcional `periodoId` en `Evento`, `RegistroHoras`, `SolicitudStaff`, `Excusa`, `LlamadoAtencion` y `ActaCompromiso`. Al crear registros se etiqueta con el periodo `activo = true`.
- **Gestión y filtro:** `src/lib/periodo.ts` (`obtenerPeriodoActivo`, `obtenerPeriodoActivoOpcional`, `obtenerPeriodosVisibles(rol)`, `resolverPeriodoConsulta`) y módulo `/dashboard/periodos` exclusivo para `Directiva OP-A`.
- **Regla de arranque (`a96d4a9`):** eliminados tanto la auto-creación `'2026-2'` como la auto-activación silenciosa del último periodo inactivo. `obtenerPeriodoActivo()` lanza un error si no hay periodo activo. `obtenerPeriodoActivoOpcional()` (retorna `null`) se usa en `obtenerPeriodosVisibles()` y `src/app/(dashboard)/dashboard/periodos/page.tsx` para que `Directiva OP-A` siempre pueda crear/activar el primer periodo.

### 4.2. Disciplina (`Excusa`, `LlamadoAtencion`, `ActaCompromiso`) y Cloudflare R2
- **Enums y modelos Prisma:**
  - `EstadoExcusa`: `PENDIENTE | APROBADA | RECHAZADA`.
  - `EstadoLlamado`: `VIGENTE | ANULADO`.
  - `EstadoActa`: `PENDIENTE | FIRMADA | ANULADA`.
  - `Excusa`: `becarioId`, `periodoId`, `eventoId?`, `jornadaStaffId?`, `motivo`, `estado`, `observacionAdmin?`, `soporteNombre`, `soporteMime`, `soporteTamano`, `soporteStorageKey`, `revisadoPorId?`, `revisadoEn?`, `creadoEn`.
  - `LlamadoAtencion`: `becarioId`, `periodoId`, `eventoId?`, `jornadaStaffId?`, `motivo`, `estado`, `excusaId?`, `motivoAnulacion?`, `anuladoPorId?`, `anuladoEn?`, `creadoEn` con `@@unique([becarioId, eventoId])` y `@@unique([becarioId, jornadaStaffId])`.
  - `ActaCompromiso`: `becarioId`, `periodoId`, `numeroCiclo @default(1)`, `estado`, `observaciones?`, `motivoAnulacion?`, `anuladaEn?`, `creadoEn`, `actualizadoEn` con `@@unique([becarioId, periodoId, numeroCiclo])`.
- **Almacenamiento privado Cloudflare R2 Free (10 GB):**
  - Cliente liviano `src/lib/r2.ts` con AWS Signature V4 (`node:crypto` + `fetch`, sin SDK pesado).
  - Validación previa en servidor: MIME allowlist (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`), máximo `3 MB` por archivo y cuota acumulada en BD `SUM(Excusa.soporteTamano) + size <= 9.5 GB`. Limpieza en R2 si falla la inserción SQL.
  - Descarga privada por `GET /api/excusas/[id]/soporte` (solo `ADMIN` o `BECARIO` dueño, con `X-Content-Type-Options: nosniff`).
- **Flujo transaccional y permisos:**
  - Al cerrar asistencia de un `Evento` (`/dashboard/eventos/[id]`), `cerrarAsistenciaYEmitirLlamados` emite `LlamadoAtencion` para convocados ausentes sin excusa aprobada; al llegar a múltiplos de 3 llamados vigentes en el mismo `periodoId`, se crea/activa `ActaCompromiso` dentro de la misma transacción. Para Staff, Directiva confirma las ausencias desde el detalle de la jornada finalizada. Se excluyen excusas aprobadas.
  - Solo `Directiva OP-A` aprueba/rechaza excusas o levanta llamados. Si una excusa aprobada o un levantamiento reduce los llamados vigentes por debajo de `3 * numeroCiclo`, el llamado pasa a `ANULADO` y el acta asociada pasa a `ANULADA` con `motivoAnulacion`.
  - El `Becario` radica excusas y consulta sus excusas, llamados y actas en `/dashboard/disciplina` (para periodos con `visibleBecario = true`).

### 4.3. Importador Masivo de Dependencias (CSV / Excel)
- Reutiliza `exceljs` y `csv-parse` ya instalados en `package.json`, restringido a `ADMIN`.
- Límite de `2 MB` / `500` filas y sanitización contra formula injection (`=`, `+`, `-`, `@`).
- **Dos fases (`src/modules/dependencias/importar.ts` + `ImportadorDependencias.tsx`):**
  1. `analizarArchivoDependencias`: clasifica filas en `nuevas`, `duplicadas` (cruce por `Dependencia.nombre`) e `invalidas`.
  2. `confirmarImportacionDependencias`: ejecuta en transacción aplicando la decisión **caso por caso** (`CREAR`, `ACTUALIZAR`, `OMITIR`) elegida por `Directiva OP-A`, creando cuentas `Usuario` (`rol: 'DEPENDENCIA'`, clave inicial `dependencia2026`, `debeCambiarClave: true`) para las nuevas. El correo se conserva en `Dependencia.email`. `src/lib/acceso.ts` autentica estas cuentas mediante la relación con la dependencia activa, por lo que no requiere duplicarlo en `Usuario.email`.
- **Unicidad de `Dependencia.email` (`a96d4a9`):** `Dependencia.email` es `String? @unique` (sin `@@index([email])`) en `prisma/schema.prisma`, respaldado por `prisma/migrations/20261224000300_dependencia_email_unique/migration.sql` (pre-chequeo `LOWER(TRIM(email))`, backfill, reemplazo de índice y rollback manual) y `CURRENT_SCHEMA_VERSION = 'v8-dependencia-email-unique'` en `src/lib/db.ts`. `guardarDependencia` distingue `nombre` vs. `email` en `P2002` (indicando si la dueña está inactiva). `importar.ts` detecta colisiones de correo (BD y archivo) en `analizarArchivoDependencias`, y revalida con `ConfirmacionImportacionSchema` + rollback atómico ante `P2002` en `confirmarImportacionDependencias`.

### 4.4. Cierre técnico

- Las migraciones `20261224000100_bloque_a` y `20261224000200_bloque_b` completan el historial SQL. La primera conserva los escaneos de reuniones legacy y las asociaciones históricas de tareas. Si existen identificadores duplicados entre `Reunion` y `Evento`, la migración se detiene para que se resuelvan antes de continuar.
- La base previamente sincronizada mediante `db push` requiere comparar su esquema con el historial y establecer la línea base de las migraciones ya aplicadas antes de ejecutar `migrate deploy`. Respaldar la base y verificar la diferencia en un entorno de ensayo. No ejecutar las migraciones de creación sobre tablas ya existentes.
- Las ausencias de Staff se confirman por Directiva en `/dashboard/solicitudes-staff/jornadas/[id]` (`cerrarJornadaStaff` en `src/modules/disciplina/actions.ts`, enlazado desde `CalendarioEventos.tsx`) para jornadas aprobadas y finalizadas. No existe un registro QR de Staff del cual inferir ausencias. Se excluyen excusas aprobadas y se evita duplicar llamados por becario y jornada (`@@unique([becarioId, jornadaStaffId])`).
- **Relación legacy `Tarea`–`Becario`:** `prisma/schema.prisma` añade `becarioId String?` (`onDelete: Restrict`) en `Tarea` y `tareasLegacy Tarea[]` en `Becario`.
- **Ajustes de auditoría implementados (`a96d4a9`):**
  - Eliminados `src/modules/staff/actions.ts` y `src/app/(dashboard)/dashboard/staff/FormStaff.tsx`.
  - `GET /api/mobile/becario/resumen` (`src/app/api/mobile/becario/resumen/route.ts`): eliminados `eventosStaff` del JSON y la consulta a `db.asignacionStaff.findMany`, dejando `turnosStaff` como fuente única.
  - `alternarActiva` (`src/modules/dependencias/actions.ts`): parámetro renombrado a `desactivar: boolean`.
  - `src/modules/horas/queries.ts`: eliminado `const total = horasRegistro;`, usa `horasRegistro` en `total` y `porcentaje` con comentario aclaratorio (`cantidadStaff` no se suma).
  - `src/modules/asistencia/queries.ts` (`historialBecarioPorId`): comentario aclaratorio sobre `estado` (asistencia) vs. `estadoEvento` (reunión).
  - `src/modules/solicitudes-staff/actions.ts`: validación de fecha calendario real `YYYY-MM-DD` en `JornadaInputSchema` y rechazo de fechas anteriores al día actual en `America/Bogota` solo cuando `usuario.rol === 'DEPENDENCIA'` en `crearSolicitudStaff` (permitiendo a `ADMIN` regularizar).
  - Cobertura de pruebas añadida en `tests/auditoria-hallazgos.test.ts` (separado de `tests/cierre-tecnico.test.ts` para no chocar con su mock global de `obtenerPeriodoActivo`).

### 4.5. Módulo de Gestión y Seguimiento de Proyectos *(Fase 3 — Diseño cerrado, pendiente implementación)*
- **Modelos y separación de dominio (`prisma/schema.prisma`):**
  - `Proyecto`: vinculado a `PeriodoAcademico`, con `estado` (`NO_INICIADO | EN_PLANIFICACION | EN_EJECUCION | PAUSADO | FINALIZADO | CANCELADO`), fechas inicio/fin, objetivo, alcance, `observaciones`, `archivado Boolean @default(false)`, `justificacionCierre String?` (obligatoria si `FINALIZADO` con etapas sin aprobar).
  - `ProyectoMiembro`: roles **por proyecto** `RolProyecto` (`LIDER | COLIDER | EQUIPO_TRABAJO`) — **no** se modifica `enum Rol` global. Incluye `fechaVinculacion`, `fechaDesvinculacion`, `activo` e **índice único parcial en PostgreSQL (`WHERE activo = true`)** para permitir re-vinculaciones sin perder historial.
  - `ProyectoEtapa`: 4 etapas plantilla iniciales (*Planificación y reunión inicial*, *Cotizaciones y presupuesto*, *Ejecución y seguimiento*, *Entregable final y cierre*), editables/ampliables. Transiciones explícitas: `PENDIENTE → CARGADO → EN_REVISION → APROBADO | RECHAZADO`, `RECHAZADO → CARGADO`. Exige observación no vacía al rechazar; bloquea borrado de etapas con entregables `APROBADO` o archivos. Progreso oficial: `totalEtapas === 0 ? 0 : Math.round((aprobadas / totalEtapas) * 100)`.
  - `ProyectoArchivo`: asociado directamente a `etapaId` (o general del proyecto). Soporta subida privada a R2 (**máx. 3 MB**) y `urlExterna` validada con `new URL()` (`https:` únicamente, sin credenciales/IPs privadas, `rel="noopener noreferrer nofollow"`, sin auto-fetch).
  - `ProyectoTarea` *(tanda v1.1)*: tabla independiente de `Tarea` (`/dashboard/tareas`). Reutiliza `EstadoTarea` (`PENDIENTE | EN_PROGRESO | COMPLETADA`); **`VENCIDA` se calcula dinámicamente** (`fechaLimite < hoy_bogota && estado !== 'COMPLETADA'`).
- **Cuota R2 compartida y seguridad de archivos (`src/lib/r2-quota.ts` + `src/lib/r2.ts`):**
  - Mantener `src/lib/r2.ts` libre de imports de Prisma; crear `src/lib/r2-quota.ts` con reserva atómica (lock transaccional `pg_advisory_xact_lock` o tabla `StorageQuota`) y partición lógica: **2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`** (9.5 GB totales). Migrar `radicarExcusa` (`src/modules/disciplina/actions.ts`) a este helper.
  - Añadir `MIMES_PERMITIDOS_PROYECTO` (PDF, `jpeg`/`png`/`webp`, y OOXML estricto `.docx/.xlsx/.pptx`; rechazar HTML/SVG y macros `.docm/.xlsm/.pptm`), verificando *magic bytes* y `byteLength <= 3 * 1024 * 1024`. No ensanchar `MIMES_PERMITIDOS_SOPORTE`.
  - Registrar errores (`key` + HTTP status) en `eliminarObjetoR2()` (`src/lib/r2.ts:168`) para evitar fugas silenciosas.
- **Autorización y rutas:**
  - Añadir `'proyectos'` a `MODULOS` y `PERMISOS` (`ADMIN` y `BECARIO`; nunca `DEPENDENCIA`) en `src/lib/permissions.ts`, y su icono en `ICONOS_MODULO` (`src/components/layout/Sidebar.tsx`).
  - Helper único `requireProjectRole(userId, proyectoId, allowedRoles)`: resuelve `proyectoId` desde BD, permite acceso total a `ADMIN`, rechaza siempre a `DEPENDENCIA` (`403`) y exige `ProyectoMiembro.activo = true`. `EQUIPO_TRABAJO` puede descargar archivos de sus proyectos activos.
  - Rutas API no cubiertas por `src/middleware.ts` (`/api/proyectos/archivos/[id]` y `/api/proyectos/exportar`): deben autenticar con `auth()`, validar pertenencia, enviar `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, `Content-Disposition: attachment` para tipos no-inline, y sanitizar celdas `exceljs` contra *formula injection* (`=`, `+`, `-`, `@`, `\t`, `\r`).
- **Calendario unificado *(tanda v1.1)*:**
  - Extraer kernel compartido a `src/components/calendario/` para no acoplar `proyectos` dentro de `src/modules/asistencia/`, extendiendo `ItemCalendario` con `tipo: 'EVENTO' | 'STAFF' | 'PROYECTO'`, `proyectoId`, `subtipo` y `href`.

---

## 5. Transversales y Seguridad

- **RBAC backend:** mantener rechazo en Server Actions (`{ ok: false }` / error) cuando `ADMIN` intenta editar la valoración de Staff o Servicio Social de una dependencia no institucional (`!esInstitucional`), permitiendo solo lectura, y validar ámbito en `DEPENDENCIA`.
- **Pusher Sandbox:** priorizar canales privados (`private-*`) y emisión agrupada en operaciones por lote.
- **Migraciones:** actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts` junto con cada migración de Prisma.
- **Sistema visual y micro-interacciones (`87916c9`):** `src/app/globals.css` define estilos de barras de desplazamiento suaves (`::-webkit-scrollbar*`, `scrollbar-width: thin`), utilidades `.scrollbar-sidebar` y `.scrollbar-subtle`, `scroll-behavior: smooth` (respetando `prefers-reduced-motion`), `scrollbar-gutter: stable`, `::selection` y `:focus-visible` institucionales. `Sidebar.tsx`, `SidebarShell.tsx`, `BarraProgreso.tsx`, `src/app/page.tsx`, `src/app/login/page.tsx` y `src/app/(dashboard)/dashboard/page.tsx` incorporan micro-interacciones (`active:scale`, hover lift, `tabular-nums`, `backdrop-blur-[2px]` en drawer móvil y anillos de foco).

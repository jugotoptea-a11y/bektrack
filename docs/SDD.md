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
- **Componentes UI / módulos listos:** `SidebarShell.tsx`, `BandejaSolicitudesStaff.tsx`, `PanelAprobacionStaff.tsx`, `TablaEvaluacionStaff.tsx`, `FiltroColumnaExcel.tsx`, `TablaCrmBecarios.tsx`, `SelectorBecario`, `SelectorSimple`, `EstadoMensaje.tsx`, `ModalDetalleEvento.tsx`, `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `src/lib/r2-quota.ts`, `src/lib/proyectos-etiquetas.ts`, `src/modules/horas/queries.ts`, `src/modules/solicitudes-staff/becario.ts`, `src/app/(dashboard)/dashboard/metricas/page.tsx`.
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
   - **Módulo de Proyectos:** implementado en Fase 3 (ver §4.5, mergeado en `main` — `b004e16`).
   - **Lector automático de documentos de notas** (PDF/imagen/OCR para cortes académicos).

---

## 3. Diseño Técnico — Bloque A

> [!IMPORTANT]
> `src/lib/db.ts` está en `CURRENT_SCHEMA_VERSION = 'v11-asignacion-dependencia-temporal'`. Hay **12 migraciones SQL versionadas** en `prisma/migrations/` (las primeras 11 aplicadas en Neon; `20261226000100_asignacion_dependencia_temporal/` está en working tree pendiente de aplicar en Neon).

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
  - **`Becario`:** solo lectura de los `Evento` donde está en `EventoConvocado` (las reuniones `CANCELADA` permanecen visibles tachadas con insignia `Cancelada`), sus jornadas `SolicitudStaffBecario` aprobadas mostrando la **Dependencia** y sus proyectos activos (`PROYECTO`).
  - **`Dependencia`:** rama exhaustiva en `src/app/(dashboard)/dashboard/eventos/page.tsx` que muestra en solo lectura únicamente sus jornadas `SolicitudStaff` aprobadas y activas (*Calendario de Staff*, sin `FormEvento`, reuniones ni proyectos).
  - **Fallback legacy en `disciplina/page.tsx`:** ya incluye `criterioConvocatoria: null` para coincidir con `queries.ts`.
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
- **Regla de arranque (`a96d4a9` + `H1.2`):** eliminados tanto la auto-creación `'2026-2'` como la auto-activación silenciosa del último periodo inactivo. `obtenerPeriodoActivo()` lanza un error si no hay periodo activo. `obtenerPeriodoActivoOpcional()` (retorna `null`) se usa en `src/app/(dashboard)/dashboard/periodos/page.tsx` y `src/modules/proyectos/actions.ts` para crear/activar el primer periodo o etiquetar proyectos opcionalmente (retirada la llamada descartada en `obtenerPeriodosVisibles()`).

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
  - Validación previa en servidor: MIME allowlist (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`), máximo `3 MB` por archivo, con reserva atómica en `src/lib/r2-quota.ts` (**2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`**, 9.5 GB totales; ver §4.5). Limpieza en R2 si falla la inserción SQL.
  - Descarga privada por `GET /api/excusas/[id]/soporte` mediante `requireApiUser(['ADMIN', 'BECARIO'])` con `Content-Disposition: attachment` y `CABECERAS_DESCARGA_PRIVADA` (`nosniff`, `private, no-store`). `radicarExcusa` valida `verificarMagicBytes`, exclusión mutua y pertenencia de `eventoId`/`jornadaStaffId`.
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

### 4.5. Módulo de Gestión y Seguimiento de Proyectos *(Fase 3 — Mergeado en `main` en `b004e16`)*
- **Modelos y enums (`prisma/schema.prisma`):**
  - Enums: `EstadoProyecto` (`NO_INICIADO | EN_PLANIFICACION | EN_EJECUCION | PAUSADO | FINALIZADO | CANCELADO`), `RolProyecto` (`LIDER | COLIDER | EQUIPO_TRABAJO`), `EstadoEtapa` (`PENDIENTE | CARGADO | EN_REVISION | APROBADO | RECHAZADO`).
  - `Proyecto`: `periodoId String?` (`PeriodoAcademico`), `estado EstadoProyecto`, `fechaInicio DateTime`, `fechaFin DateTime`, `objetivo`, `alcance`, `observaciones String?`, `archivado Boolean @default(false)`, `justificacionCierre String?` (obligatoria si `FINALIZADO` con etapas sin aprobar).
  - `ProyectoMiembro`: `proyectoId`, `becarioId`, `rol RolProyecto` — **no** se modifica `enum Rol` global. Incluye `fechaVinculacion`, `fechaDesvinculacion String?/DateTime?`, `activo Boolean @default(true)` e **índice único parcial en PostgreSQL (`WHERE activo = true`)** para permitir re-vinculaciones sin perder historial.
  - `ProyectoEtapa`: `proyectoId`, `orden Int`, `titulo`, `fechaLimite DateTime?`, `estado EstadoEtapa`, `observacionAdmin String?`, `revisadoPorId String?`, `revisadoEn DateTime?`. 4 etapas plantilla iniciales (*Planificación y reunión inicial*, *Cotizaciones y presupuesto*, *Ejecución y seguimiento*, *Entregable final y cierre*), editables/ampliables. Transiciones explícitas: `PENDIENTE → CARGADO → EN_REVISION → APROBADO | RECHAZADO`, `RECHAZADO → CARGADO`. Exige observación no vacía al rechazar; bloquea borrado de etapas con entregables `APROBADO` o archivos. Progreso oficial: `totalEtapas === 0 ? 0 : Math.round((aprobadas / totalEtapas) * 100)`.
  - `ProyectoArchivo`: `proyectoId`, `etapaId String?`, `nombre`, `mime String?`, `tamano Int?`, `storageKey String?`, `urlExterna String?`, `subidoPorId`, `creadoEn`. Subida privada a R2 (**máx. 3 MB**) o `urlExterna` validada con `new URL()` (`https:` únicamente, sin credenciales/IPs privadas, `rel="noopener noreferrer nofollow"`, sin auto-fetch). Limpieza con `eliminarObjetoR2()` si falla el `insert` en SQL.
  - `ProyectoTarea` *(tanda v1.1)*: tabla independiente de `Tarea` (`/dashboard/tareas`). `proyectoId`, `etapaId String?`, `asignadoAId String` (`Becario`), `titulo`, `descripcion String?`, `fechaLimite DateTime`, `estado EstadoTarea` (`PENDIENTE | EN_PROGRESO | COMPLETADA`). **`VENCIDA` se calcula dinámicamente** (`fechaLimite < hoy_bogota && estado !== 'COMPLETADA'`).
- **Cuota R2 compartida y seguridad de archivos (`src/lib/r2-quota.ts` + `src/lib/r2.ts`):**
  - `src/lib/r2.ts` permanece libre de imports de Prisma; `src/lib/r2-quota.ts` usa **`pg_advisory_xact_lock`** y partición lógica: **2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`** (9.5 GB totales). `radicarExcusa` (`src/modules/disciplina/actions.ts`) ya está migrada a este helper.
  - `MIMES_PERMITIDOS_PROYECTO` permite PDF, `jpeg`/`png`/`webp` y OOXML estricto `.docx/.xlsx/.pptx` (rechaza HTML/SVG y macros `.docm/.xlsm/.pptm`), verificando *magic bytes* y `byteLength <= 3 * 1024 * 1024`. No se ensancha `MIMES_PERMITIDOS_SOPORTE`.
  - `eliminarObjetoR2()` (`src/lib/r2.ts`) registra errores (`key` + HTTP status) para evitar fugas silenciosas.
- **UI, etiquetas y reordenamiento de Proyectos:**
  - `src/lib/proyectos-etiquetas.ts` centraliza etiquetas legibles en español y clases semánticas para `EstadoProyecto`, `RolProyecto`, `EstadoEtapa` y `EstadoTarea` (reutilizadas también en `/dashboard/tareas`).
  - `reordenarEtapa(etapaId, 'ARRIBA' | 'ABAJO')` en `src/modules/proyectos/actions.ts` permite a `ADMIN` ajustar el orden de etapas desde la pestaña `Etapas y evidencias`.
  - `ControlesProyecto.tsx` implementa **4 pestañas** en `/dashboard/proyectos/[id]`: `Resumen y equipo`, `Etapas y evidencias`, `Tareas` y **`Gestión`** (solo `ADMIN`: estado, edición y archivado).
- **Autorización y rutas (defensa en profundidad):**
  - `'proyectos'` está registrado en `MODULOS` y `PERMISOS` (`ADMIN` y `BECARIO`; nunca `DEPENDENCIA`) en `src/lib/permissions.ts`, ubicado **encima** de `'tareas'`, con su icono en `ICONOS_MODULO` (`src/components/layout/Sidebar.tsx`) y entradas en `DESCRIPCIONES_MODULO` / `ICONOS_TARJETA` (`src/app/(dashboard)/dashboard/page.tsx`).
  - Endurecer `moduloDeRuta()` en `src/lib/permissions.ts` usando límite de segmento (`pathname === m.ruta || pathname.startsWith(m.ruta + '/')`).
  - Helper único `requireProjectRole(userId, proyectoId, allowedRoles)`: resuelve `proyectoId` desde BD, permite acceso total a `ADMIN`, rechaza siempre a `DEPENDENCIA` (`403`) y exige `ProyectoMiembro.activo = true` y proyecto no archivado para `BECARIO`. `LIDER` y `COLIDER` comparten permisos de carga y envío a revisión; `EQUIPO_TRABAJO` solo consulta/descarga y actualiza `estado` en sus `ProyectoTarea` asignadas (`asignadoAId === becario.id`).
  - Rutas API no cubiertas por `src/middleware.ts` (`/api/proyectos/archivos/[id]`, `/api/proyectos/exportar`, `/api/excusas/[id]/soporte`, `/dashboard/eventos/[id]/exportar`): deben autenticar con `auth()`, **revalidar estado activo con `obtenerEstadoUsuario(userId)`** (evita ventana de 8 h de JWT / 60 s de cache), validar pertenencia (sin confiar en `?proyectoId=`/`?becarioId=` sin validar), enviar `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, sanitizar `filename` en `Content-Disposition` y sanitizar celdas `exceljs` contra *formula injection* (`=`, `+`, `-`, `@`, `\t`, `\r`). En `/api/proyectos/archivos/[id]`, rechazar registros que solo tengan `urlExterna`.
- **Calendario unificado único para los 3 roles *(tanda v1.1)*:**
  - Extraer kernel compartido a `src/components/calendario/` para no acoplar `proyectos` dentro de `src/modules/asistencia/`, extendiendo `ItemCalendario` con `tipo: 'EVENTO' | 'STAFF' | 'PROYECTO'`, `proyectoId`, `subtipo`, `href` y filtro/URL `?proyecto=<id>`.
  - **Guard crítico en `/dashboard/eventos/page.tsx`:** actualmente solo hace `if (usuario.rol === 'BECARIO')` y **cae al flujo `ADMIN`** para cualquier otro rol. Usar **rama exhaustiva `ADMIN | BECARIO | DEPENDENCIA | redirect('/dashboard')`** (sin añadir clave de módulo extra a `MODULOS`) y exigir `usuario.rol === 'ADMIN'` en `/dashboard/eventos/[id]`, `/escanear` y `/exportar`:
    - **`ADMIN`:** todos los `Evento` + todas las `SolicitudStaff` aprobadas + todas las fechas de `PROYECTO`.
    - **`BECARIO`:** solo `Evento` donde esté en `EventoConvocado` (o `criterioConvocatoria: null` legacy) + sus `SolicitudStaffBecario` aprobadas + `Proyecto` con `ProyectoMiembro.activo = true` y `archivado = false`.
    - **`DEPENDENCIA`:** **solo** `SolicitudStaff` donde `dependencia.usuarioId === usuario.id && estado === 'APROBADA' && dependencia.activa === true`. Sin `FormEvento`, sin edición/borrado, sin `Evento` ni `PROYECTO`, y etiqueta contextual (*Calendario de Staff*) en `Sidebar.tsx` / `dashboard/page.tsx`.
  - **Bloqueos obligatorios:** exigir `if (usuario.rol !== 'BECARIO') throw` en `obtenerTokenQr()` (`src/modules/asistencia/actions.ts`), y `usuario.rol === 'ADMIN'` explícito en `/dashboard/eventos/[id]`, `/escanear` y `/exportar`.

---

## 5. Transversales y Seguridad

- **RBAC backend:** mantener rechazo en Server Actions (`{ ok: false }` / error) cuando `ADMIN` intenta editar la valoración de Staff o Servicio Social de una dependencia no institucional (`!esInstitucional`), permitiendo solo lectura, y validar ámbito en `DEPENDENCIA`.
- **Pusher Sandbox:** priorizar canales privados (`private-*`) y emisión agrupada en operaciones por lote.
- **Migraciones:** actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts` junto con cada migración de Prisma.
- **Sistema visual, micro-interacciones (`87916c9`) y rediseño UI/UX (`P2.5b` + `H2.1–H2.3`, 2026-12-26):**
  - `src/app/globals.css` define tokens CUC en `@theme inline`, barras de desplazamiento suaves (`::-webkit-scrollbar*`, `scrollbar-width: thin`), utilidades `.scrollbar-sidebar` y `.scrollbar-subtle`, `scroll-behavior: smooth` (respetando `prefers-reduced-motion`), `scrollbar-gutter: stable`, `::selection`, `:focus-visible` global + `.sidebar-dark :focus-visible` (`#FCD116`) y `dialog::backdrop`.
  - `Sidebar.tsx` mantiene `Cerrar sesión` en una sola línea (`whitespace-nowrap`, rol en `title`), agrupa los 12 módulos de `ADMIN` en 3 secciones (*Seguimiento*, *Operación*, *Administración*), ubica `proyectos` encima de `tareas` y renombra `Dashboard` → `Métricas` en `src/lib/permissions.ts`.
  - CRM (`TablaCrmBecarios.tsx`, `CeldaAjustableCrm.tsx`, `GestionBecario.tsx`, `crm/[id]/page.tsx`): columna `Estado` (antes `Periodo Lectivo`) con estilo `Desvinculado` y selector bloqueado cuando `!b.activo` (incluyendo ficha individual); `GestionBecario` compacto usa `<dialog>` nativo (`showModal()`, scroll y `Escape`); `SelectorHorasMeta` sincroniza con `useEffect` y muestra error inline.
  - Feedback y modales: `src/components/ui/EstadoMensaje.tsx` unifica mensajes de éxito/error en los 8 formularios principales; `PanelDisciplinaAdmin.tsx` reemplazó `window.prompt` por `<dialog>` nativo validado; `ModalDetalleEvento.tsx` extraído desde `CalendarioEventos.tsx` con `Escape` y `role="dialog"`.
  - `disciplina/page.tsx` y `tareas/page.tsx`: etiquetas en español y badges semánticos compartidos (`proyectos-etiquetas.ts`), `SelectorPeriodoBarra.tsx` reutilizado y `timeZone: 'America/Bogota'` en `tareas/page.tsx`.
  - `Horario` (`HorarioWorkspace.tsx`, `AvailableStudentsTable.tsx`, `StudentScheduleModal.tsx`, `horario.css`): contraste WCAG en pestañas de Gestión, `.sr-only` + `position: relative` en `.modo-toggle` + `:focus-visible + label`, especificidad corregida de `td.est-promo` (`#7A5E0A`), y reglas responsivas (`@media (max-width: 640px)`, `overflow-x-auto`).
- **Refactorización y limpieza técnica (implementada en local — sin cambios de esquema):**
  - `src/lib/fechas.ts` (100% puro sin `zod` para cliente y servidor): centraliza `fechaYmdBogota`, `hoyBogotaYmd`, `esFechaCalendarioValida`, `parseFechaBogota` (rollover check y soporte `datetime-local` `-05:00`) y `finDeHoyBogota`.
  - `src/lib/r2.ts`: incluye `sanitizarNombreArchivo(nombre, maxLen = 200)` y pares *magic bytes* OOXML/ZIP corregidos (`0x03 0x04`, `0x05 0x06`, `0x07 0x08`).
  - `src/lib/api-guards.ts`: `requireApiUser(rolesPermitidos?: Rol[])` valida `auth()`, `obtenerEstadoUsuario()` (`activo` + `dependenciaActiva`) y normaliza `401`/`403` con `CABECERAS_DESCARGA_PRIVADA` en los 5 endpoints (`excusas/soporte`, `proyectos/archivos`, `proyectos/exportar`, `eventos/[id]/exportar`, `pusher/autorizar`).
  - Limpieza UI/assets ejecutada: eliminados los 5 SVGs boilerplate de `public/`, reubicado `MisSolicitudesStaff.tsx` en `apoyos-staff/`, y extraído `ModalDetalleEvento.tsx` desde `CalendarioEventos.tsx`. Descartados por YAGNI: dividir `proyectos/actions.ts` y `FormDependencia.tsx`.
  - **Hardening de auditoría técnica (2026-12-26, ver `H1.1–H1.4` / `H2.1–H2.3` en `ROADMAP.md`):**
    - *Serverless / Vercel:* `estado-usuario.ts` omite `cacheEstado` (60 s) cuando `process.env.VERCEL === '1'`; `limite-intentos.ts` (`Map` local) se mantiene para EC2 de un contenedor (pendiente store compartido si escala a multi-instancia/Vercel).
    - *Contrato RPC en Proyectos:* validar `obtenerEstadoUsuario` en acciones/ramas `ADMIN` sin invocar `requireModule()` (que lanza `NEXT_REDIRECT` y rompe retornos `{ ok, mensaje }`).
    - *Integridad y R2:* en `eliminarBecario`, borrar objetos R2 **únicamente tras el `COMMIT` SQL**; en `excusas/[id]/soporte`, usar `Content-Disposition: attachment` + `verificarMagicBytes`; bloquear borrado físico de solicitudes Staff `APROBADA` y verificar `_count.solicitudesStaff` en `eliminarPerfil`.
    - *Descartado por YAGNI:* paginación en tablas de ~105 becarios, reescritura a `createMany` de transacciones pequeñas (usar `{ timeout: 20_000 }`), librerías custom de modales/confirmaciones (preferir `<dialog>` nativo), reemplazo masivo de hex existentes a `@theme inline` (solo migración oportunista en archivos tocados) y máquinas ARIA `listbox`/`option` manuales.
    - *Restricciones UI/UX verificadas (2026-12-26):* `login/page.tsx` debe mantener `type="text"` (`autoComplete="username"`) porque `ADMIN` autentica con `'admin'`; en `horario.css`, sustituir `display: none` por `.sr-only` requiere `position: relative` en `.modo-toggle` y reglas `:focus-visible + label`.
  - Gate obligatorio: `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm run build` y `npm test`.

---

## 6. Ajustes UX, Operativos y Modelo Temporal de `AsignacionDependencia` *(Fase 4 — Implementado en working tree, pendiente migración en Neon y commit)*

Diseño consolidado tras 2 rondas Goldfish (`egm-design`, `egm-codebase-details`, `egm-implementation-readiness`).

- **Separación de dominios:**
  - **Servicio Social (`AsignacionDependencia`):** máximo **1 dependencia activa por becario** (`fechaFin IS NULL`), con historial de traslados dentro del mismo periodo (`periodoId`, `fechaInicio`, `fechaFin`, `motivoCambio`). Back-relation obligatoria `asignacionesDependencia AsignacionDependencia[]` en `PeriodoAcademico`.
  - **Apoyos Staff (`SolicitudStaffBecario`):** desacoplado de `AsignacionDependencia`; un becario puede prestar Staff en cualquier dependencia sin alterar su asignación de Servicio Social.
- **Invariantes SQL y drift Prisma 6:**
  - Índice único parcial manual: `CREATE UNIQUE INDEX "AsignacionDependencia_becario_activa_key" ON "AsignacionDependencia" ("becarioId") WHERE "fechaFin" IS NULL;` (verificar en PR/CI que futuras migraciones `prisma migrate dev` no emitan `DROP INDEX`).
  - `CHECK ("fechaFin" IS NULL OR "fechaFin" >= "fechaInicio")`.
  - `trasladarBecarioDependencia`: serializado con `pg_advisory_xact_lock(hashtextextended('asignacion_dep\0' || becarioId, 0))`, solo fechas pasadas/presentes en `America/Bogota` (`fechaYmdBogota` + normalización `parseFechaBogota` / clamp `fechaFinCierre >= activa.fechaInicio`), `updateMany(..., fechaFin: null)` verificando `count === 1`, y `try/catch` de `P2002` **fuera** de `db.$transaction`.
  - Escrituras/lecturas impactadas: `asignarBecarioDependencia` (sin `upsert` sobre `dependenciaId_becarioId`), `quitarBecarioDependencia` (`updateMany` cerrando `fechaFin`), `horas/actions.ts` (`findFirst` con `fechaFin: null`), `registro-horas/page.tsx`, `dependencias/page.tsx` y `dashboard/page.tsx` línea 103.
- **Anti-duplicado en *Seguimiento* (`agregarSeguimiento`):** Client Component `FormSeguimiento.tsx` con `useActionState`, retorno `{ ok: boolean; mensaje: string }`, y `pg_advisory_xact_lock(hashtextextended(becarioId || '\0' || tipoTrimmed || '\0' || notaTrimmed, 0))` (sin `revalidatePath` cuando se rechaza un duplicado en la ventana de `10 s`).
- **Cambios UI clave:** `hoyBogotaYmd()` en `FormRegistro.tsx`; `valoracionPendiente` en `JornadaSolicitudDTO` / `SolicitudStaffItem` comparando `finJornada.getTime() <= Date.now()` (`^\d{2}:\d{2}(?::\d{2})?$`); desmontaje condicional en `FormExcusa.tsx`; `FiltroColumnaExcel.tsx` reutilizado en `TablaDependencias.tsx` y columna `Dependencia` del CRM; y armonización visual de `proyectos/{page,[id]/page,carga/page}.tsx` y `HorarioWorkspace.tsx`. *(Pulidos menores pendientes documentados en `2026-12-26_DRIFT_REPORT.md`.)*

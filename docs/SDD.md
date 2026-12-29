# SDD — Arquitectura y Diseño Técnico Detallado (BecaTrack)

Diseño técnico contrastado con el código real del monorepo `bektrack` (`apps/web/prisma/schema.prisma`, `apps/web/package.json`, `apps/web/src/lib/*`, `apps/web/src/modules/*`, `apps/web/src/app/(dashboard)/dashboard/*`, `packages/contracts/src/*`, `apps/mobile/*`).  
Para requerimientos funcionales ver [PRD.md](PRD.md). Para fases ver [ROADMAP.md](ROADMAP.md).

---

## 1. Stack y Piezas Existentes (Reutilizar)

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript + Tailwind CSS v4 (`apps/web/`).
- **Datos y auth:** PostgreSQL 16 + Prisma 6 + Auth.js v5 (`apps/web/src/auth.ts`, `apps/web/src/lib/guards.ts`, `apps/web/src/lib/permissions.ts` re-exportando `@becatrack/contracts`).
- **Tiempo real y push:** implementados **sin SDK npm** en backend mediante `fetch` + `node:crypto`:
  - `apps/web/src/lib/pusher.ts` (Pusher Sandbox; tope 100 conexiones concurrentes / 200,000 mensajes diarios).
  - `apps/web/src/lib/expo-push.ts` y `apps/web/src/lib/push-transport.ts` (Expo Push Notifications).
- **Parsers instalados en `apps/web/package.json`:** `csv-parse`, `exceljs`, `pdf-parse` (no hay librería de calendario ni fechas instalada). *(Higiene pendiente `Fase 12.5` `D12.10`: existen 8 paquetes sin importaciones en `apps/web/src/` — `three`, `@react-three/fiber`, `@react-three/drei`, `gsap`, `@gsap/react`, `lenis`, `motion` y `@types/three` — marcados para retiro.)*
- **Componentes UI / módulos listos:** `SidebarShell.tsx`, `BandejaSolicitudesStaff.tsx`, `PanelAprobacionStaff.tsx`, `TablaEvaluacionStaff.tsx`, `TablaRegistroHoras.tsx`, `FiltroColumnaExcel.tsx`, `TablaCrmBecarios.tsx`, `SelectorBecario`, `SelectorSimple`, `EstadoMensaje.tsx`, `ModalDetalleEvento.tsx`, `apps/web/src/lib/fechas.ts`, `apps/web/src/lib/api-guards.ts`, `apps/web/src/lib/r2-quota.ts`, `apps/web/src/lib/proyectos-etiquetas.ts`, `apps/web/src/modules/horas/queries.ts`, `apps/web/src/modules/solicitudes-staff/becario.ts`, `apps/web/src/app/(dashboard)/dashboard/metricas/page.tsx`.
- **Configuración Vercel (`apps/web/vercel.json`):** fija `regions: ["cle1"]` y `maxDuration: 15` sobre `src/app/api/**/*.ts` *(ver restricciones serverless y cobertura de exportaciones en §10.6)*.
- **Rutas consolidadas:** `/dashboard/eventos` (con `/dashboard/staff` y `/dashboard/asistencia` redirigiendo aquí, más alias `apps/web/src/app/(dashboard)/dashboard/asistencia/[id]/exportar/route.ts` re-exportando `GET` desde `/dashboard/eventos/[id]/exportar/route.ts`), `/dashboard/apoyos-staff`, `/dashboard/solicitudes-staff`, `/dashboard/registro-horas`, `/dashboard/conteo-horas`, `/dashboard/crm`, `/dashboard/crm/[id]`, `/dashboard/metricas`, `/privacidad` y `/soporte`.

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
> `apps/web/src/lib/db.ts` está en `CURRENT_SCHEMA_VERSION = 'v14-mobile-auth-push'`. Hay **16 migraciones SQL versionadas**: 12 aplicadas históricamente en Neon (`20261226000100_asignacion_dependencia_temporal/` incluida) y `#13`–`#16` (`actas_plantillas`, `actas_pdf_r2`, `periodos_backfill_legacy`, `mobile_auth_push_ratelimit`) pendientes de verificar/aplicar vía `pnpm db:deploy` en `Gate 0`.

### 3.1. Calendario (`apps/web/src/app/(dashboard)/dashboard/eventos/CalendarioEventos.tsx`)
- **Esquema Prisma (`Evento` + `EventoConvocado`):**
  - `Evento`: incluye `horaFin String @default("")` (validado en formato `HH:mm` y `horaFin > horaInicio` cuando ambos existan), `estado EstadoEvento @default(ACTIVA)` (`ACTIVA | CANCELADA`) y `criterioConvocatoria String?`.
  - `EventoConvocado`: tabla intermedia `(eventoId, becarioId)` con `@@unique([eventoId, becarioId])` para almacenar la lista congelada de convocados.
- **Acciones y queries:**
  - `apps/web/src/modules/asistencia/actions.ts`: `editarEvento` (protegido con `soloAdmin()`, actualiza lista congelada en transacción), `reactivarEvento(id)` y `eliminarEvento` (marca `estado = 'CANCELADA'` si existen `escaneos`). Revalida `/dashboard/eventos`. **Validación:** `HoraEventoSchema` (`apps/web/src/modules/asistencia/horario.ts`) exige cadena vacía o formato `HH:mm` válido (`00:00`–`23:59`) y orden cronológico cuando ambos están presentes.
  - **Fallback legacy de convocatoria (`apps/web/src/modules/asistencia/queries.ts`):** `detalleEvento`, `historialBecarioPorId` e `itemsCalendarioBecario` comprueban `criterioConvocatoria !== null` / `criterioConvocatoria: null` para evitar que reuniones con convocatoria explícitamente vacía caigan al fallback legacy de "todos los becarios activos".
  - `apps/web/src/modules/solicitudes-staff/becario.ts`: expone `fechaIso` (`j.fecha.toISOString()`) junto con `fechaTexto` en `es-CO` para cada jornada.
- **Feed unificado `ItemCalendario`:**
  - `tipo: 'EVENTO' | 'STAFF' | 'PROYECTO'`, `id`, `titulo`, `fechaIso`, `horaInicio`, `horaFin`, `estado`, `lugar?`, `dependencia?: { nombre, responsable?, email? }`.
  - **`Directiva OP-A`:** ve todos los `Evento` + todas las jornadas de `SolicitudStaff` con `estado === 'APROBADA'`.
  - **`Becario`:** solo lectura de los `Evento` donde está en `EventoConvocado` (las reuniones `CANCELADA` permanecen visibles tachadas con insignia `Cancelada`), sus jornadas `SolicitudStaffBecario` aprobadas mostrando la **Dependencia** y sus proyectos activos (`PROYECTO`).
  - **`Dependencia`:** rama exhaustiva en `apps/web/src/app/(dashboard)/dashboard/eventos/page.tsx` que muestra en solo lectura únicamente sus jornadas `SolicitudStaff` aprobadas y activas (*Calendario de Staff*, sin `FormEvento`, reuniones ni proyectos).
  - **Fallback legacy en `disciplina/page.tsx`:** incluye `criterioConvocatoria: null` para coincidir con `queries.ts`.
- **Zona horaria:** agrupa días/semanas/meses y navega usando `America/Bogota` (UTC-5).

### 3.2. Servicio Social (`RegistroHoras`)
- **Alineación implementada en `apps/web/prisma/schema.prisma`:**
  - `Decimal(4, 1)` (soporta hasta `999.9`), validado en Zod con `.gt(0).max(500)`.
  - `estado EstadoRegistro @default(APROBADO)` alineado con `registrarHoras()`.
  - Campos implementados en `RegistroHoras`: `diasSemana String?`, `responsable String?`, `calificacion Int?` (`1..5`) y `comentario String?`.
  - En UI administrativa (`/dashboard/registro-horas`), `TablaRegistroHoras.tsx` expone tabla filtrable para `ADMIN`.
- **Seguridad / RBAC:**
  - `BECARIO` **no** accede a `/dashboard/registro-horas` ni puede invocar `registrarHoras`.
  - En `registrarHoras()`, solo la dependencia dueña (`DEPENDENCIA`) o `Directiva OP-A` cuando `dependencia.esInstitucional === true` puede escribir `calificacion` y `comentario` (se rechaza cualquier intento cruzado en servidor).

### 3.3. CRM de Becarios (`Becario`)
- **Campos implementados en `apps/web/prisma/schema.prisma`:**
  - `municipio String?` (fuente principal; `crearBecario` y `editarBecario` sincronizan hacia `Student.municipio`).
  - `nivelIngles String?` (ej. CEFR `A1–C2` o `"No reportado"`).
  - **Promedios por semestre/corte:** modelo `PromedioAcademico` (`id`, `becarioId`, `periodo`, `corte String @default("FINAL")`, `promedio Decimal(3,2)`, `creadoEn`, `actualizadoEn`) con `@@unique([becarioId, periodo, corte])` — oculto temporalmente en UI y con mutaciones bloqueadas desde Fase 5 preservando historial hasta el lector automático de notas.
- **Archivos actualizados:** `apps/web/src/modules/crm/{actions,service}.ts`, `TablaCrmBecarios.tsx`, `FormBecario`, `GestionBecario` y `apps/web/src/app/(dashboard)/dashboard/crm/[id]/page.tsx`.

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
- **Unicidad de `Dependencia.email` (`a96d4a9`):** `Dependencia.email` es `String? @unique` (sin `@@index([email])`) en `apps/web/prisma/schema.prisma`, respaldado por `apps/web/prisma/migrations/20261224000300_dependencia_email_unique/migration.sql` (pre-chequeo `LOWER(TRIM(email))`, backfill, reemplazo de índice y rollback manual; introdujo `v8-dependencia-email-unique` en ese hito, hoy en `v14-mobile-auth-push`). `guardarDependencia` distingue `nombre` vs. `email` en `P2002` (indicando si la dueña está inactiva). `importar.ts` detecta colisiones de correo (BD y archivo) en `analizarArchivoDependencias`, y revalida con `ConfirmacionImportacionSchema` + rollback atómico ante `P2002` en `confirmarImportacionDependencias`.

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
  - **Guard crítico en `/dashboard/eventos/page.tsx` (implementado):** `apps/web/src/app/(dashboard)/dashboard/eventos/page.tsx` utiliza la **rama exhaustiva `DEPENDENCIA | ADMIN | BECARIO | redirect('/dashboard')`** (sin añadir clave de módulo extra a `MODULOS`) y exige `usuario.rol === 'ADMIN'` en `/dashboard/eventos/[id]`, `/escanear` y `/exportar`:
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
  - CRM (`TablaCrmBecarios.tsx`, `CeldaAjustableCrm.tsx`, `GestionBecario.tsx`, `crm/[id]/page.tsx`): columna `Dependencia` (reemplazó `Estado` / `Periodo Lectivo` en Fase 4; `SelectorPeriodoLectivo` se mantiene en `crm/[id]/page.tsx` bloqueado cuando `!b.activo`), estilo `Desvinculado` en filas inactivas; `GestionBecario` compacto usa `<dialog>` nativo (`showModal()`, scroll y `Escape`); `SelectorHorasMeta` sincroniza con `useEffect` y muestra error inline.
  - Feedback y modales: `src/components/ui/EstadoMensaje.tsx` unifica mensajes de éxito/error en los 8 formularios principales; `PanelDisciplinaAdmin.tsx` reemplazó `window.prompt` por `<dialog>` nativo validado; `ModalDetalleEvento.tsx` extraído desde `CalendarioEventos.tsx` con `Escape` y `role="dialog"`.
  - `disciplina/page.tsx` y `tareas/page.tsx`: etiquetas en español y badges semánticos compartidos (`proyectos-etiquetas.ts`), `SelectorPeriodoBarra.tsx` reutilizado y `timeZone: 'America/Bogota'` en `tareas/page.tsx`.
  - `Horario` (`apps/web/src/modules/horario/components/*.tsx`): en Fase 5 se migró a Tailwind v4 con tokens CUC y el archivo huérfano `horario.css` ya fue eliminado en `Gate 0` `G0.3`.
- **Refactorización y limpieza técnica (implementada en local — sin cambios de esquema):**
  - `src/lib/fechas.ts` (100% puro sin `zod` para cliente y servidor): centraliza `fechaYmdBogota`, `hoyBogotaYmd`, `esFechaCalendarioValida`, `parseFechaBogota` (rollover check y soporte `datetime-local` `-05:00`) y `finDeHoyBogota`.
  - `src/lib/r2.ts`: incluye `sanitizarNombreArchivo(nombre, maxLen = 200)` y pares *magic bytes* OOXML/ZIP corregidos (`0x03 0x04`, `0x05 0x06`, `0x07 0x08`).
  - `src/lib/api-guards.ts`: `requireApiUser(rolesPermitidos?: Rol[])` valida `auth()`, `obtenerEstadoUsuario()` (`activo` + `dependenciaActiva`) y normaliza `401`/`403` con `CABECERAS_DESCARGA_PRIVADA` en los 5 endpoints (`excusas/soporte`, `proyectos/archivos`, `proyectos/exportar`, `eventos/[id]/exportar`, `pusher/autorizar`).
  - Limpieza UI/assets ejecutada: eliminados los 5 SVGs boilerplate de `public/`, reubicado `MisSolicitudesStaff.tsx` en `apoyos-staff/`, y extraído `ModalDetalleEvento.tsx` desde `CalendarioEventos.tsx`. Descartados por YAGNI: dividir `proyectos/actions.ts` y `FormDependencia.tsx`.
  - **Hardening de auditoría técnica (2026-12-26, ver `H1.1–H1.4` / `H2.1–H2.3` en `ROADMAP.md`):**
    - *Serverless / Vercel:* `estado-usuario.ts` omite `cacheEstado` (60 s) cuando `process.env.VERCEL === '1'`; en Fase 8 (`557e485`), `limite-intentos.ts` fue migrado del `Map` en memoria a persistencia en PostgreSQL (`IntentoLogin`) para soportar despliegues serverless multi-instancia.
    - *Contrato RPC en Proyectos:* validar `obtenerEstadoUsuario` en acciones/ramas `ADMIN` sin invocar `requireModule()` (que lanza `NEXT_REDIRECT` y rompe retornos `{ ok, mensaje }`).
    - *Integridad y R2:* en `eliminarBecario`, borrar objetos R2 **únicamente tras el `COMMIT` SQL**; en `excusas/[id]/soporte`, usar `Content-Disposition: attachment` + `verificarMagicBytes`; bloquear borrado físico de solicitudes Staff `APROBADA` y verificar `_count.solicitudesStaff` en `eliminarPerfil`.
    - *Descartado por YAGNI:* paginación en tablas de ~105 becarios, reescritura a `createMany` de transacciones pequeñas (usar `{ timeout: 20_000 }`), librerías custom de modales/confirmaciones (preferir `<dialog>` nativo), reemplazo masivo de hex existentes a `@theme inline` (solo migración oportunista en archivos tocados) y máquinas ARIA `listbox`/`option` manuales.
    - *Restricciones UI/UX verificadas (2026-12-26):* `login/page.tsx` debe mantener `type="text"` (`autoComplete="username"`) porque `ADMIN` autentica con `'admin'`.
  - Gate obligatorio: `pnpm prisma:validate && pnpm typecheck && pnpm lint && pnpm test && pnpm build:web`.

---

## 6. Ajustes UX, Operativos y Modelo Temporal de `AsignacionDependencia` *(Fase 4 — Mergeado en `main` — `b615e44`, 12/12 migraciones aplicadas en Neon)*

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
- **Cambios UI clave:** `hoyBogotaYmd()` en `FormRegistro.tsx`; `valoracionPendiente` en `JornadaSolicitudDTO` / `SolicitudStaffItem` comparando `finJornada.getTime() <= Date.now()` (`^\d{2}:\d{2}(?::\d{2})?$`); desmontaje condicional en `FormExcusa.tsx`; `FiltroColumnaExcel.tsx` reutilizado en `TablaDependencias.tsx` y columna `Dependencia` del CRM; y armonización visual de `proyectos/{page,[id]/page,carga/page}.tsx` y `HorarioWorkspace.tsx`. *(Pulidos menores de Fase 4 completados en `b615e44`.)*

---

## 7. Pulido UI/UX, Reconstrucción de Horario y Rediseño de Disciplina / Actas PDF *(Fase 5 — Completada en `f4de11c` / `f227950`; `PlantillaActa`/`pdf-lib` retirados en Fase 7 §9)*

> [!NOTE]
> Sección conservada como referencia histórica de Fase 5. El subsistema `PlantillaActa`, la generación PDF server-side con `pdf-lib`/`@pdf-lib/fontkit`, `/api/disciplina/actas/preview`, `src/assets/*` y `ACTA_FIRMA_R2_KEY` fueron **retirados en Fase 7 (§9)**, y `ModalHitosBecario.tsx` fue reemplazado por `ModalFichaBecario.tsx` en Fase 6 (§8.4).

Requerimientos funcionales en [PRD.md](PRD.md) §2.9; tareas archivo por archivo en [ROADMAP.md](ROADMAP.md) (Fase 5). *(Aprobado tras 2 iteraciones `egm-review-loop`, 0 Blockers.)*  
Activos de referencia: `C:\Users\sebas\OneDrive\Documents\OP-A\2026\ACTAS Y LLAMADOS\ACTAS\3`.

### 7.1. Modelo de Datos y Migración #13 (`CURRENT_SCHEMA_VERSION = 'v12-actas-plantillas'`)

No se añade ningún campo `manual` ni `origen` en `LlamadoAtencion`, y `enum EstadoActa` conserva sus 3 valores (`PENDIENTE`, `FIRMADA`, `ANULADA`).

```prisma
model PlantillaActa {
  id            String           @id @default(cuid())
  nombre        String           @unique // trim, máx. 120 chars
  descripcion   String?          // máx. 300 chars
  cuerpoTexto   String           // Texto plano (máx. 2800 chars) con placeholders cerrados
  activa        Boolean          @default(true)
  creadoPorId   String?
  creadoEn      DateTime         @default(now())
  actualizadoEn DateTime         @updatedAt
  actas         ActaCompromiso[]
}

model ActaLlamado {
  id        String          @id @default(cuid())
  actaId    String
  acta      ActaCompromiso  @relation(fields: [actaId], references: [id], onDelete: Cascade)
  // NO ejecutar llamadoAtencion.delete físico fuera de eliminarBecario.
  llamadoId String
  llamado   LlamadoAtencion @relation(fields: [llamadoId], references: [id], onDelete: Cascade)
  creadoEn  DateTime        @default(now())

  @@unique([actaId, llamadoId])
  @@index([llamadoId])
}
```

- **Columnas nullable nuevas en `ActaCompromiso`:** `plantillaId` (`onDelete: SetNull`), `fechaGeneracion` (`DateTime?`, almacenada con `parseFechaBogota`), `emitidaEn`, `emitidaPorId`, `textoResueltoSnapshot`, `nombreSnapshot`, `llamadosSnapshot` (`Json?`: `Array<{ id, fechaYmd, motivo, origenTitulo: string | null }>`), `revocadaEn`, `motivoRevocacion` y relación `llamadosVinculados`.
- **Por qué `onDelete: Cascade` en `ActaLlamado.llamado`:** evita `P2003` en `eliminarBecario`; en el flujo disciplinario normal los llamados se anulan lógicamente (`estado = 'ANULADO'`).
- **Seed idempotente en `migration.sql`:** insertar las 2 plantillas base (*Inasistencia reiterada* y *Mixta: inasistencia y otros motivos*) con `INSERT INTO "PlantillaActa" ... ON CONFLICT ("nombre") DO NOTHING` para no depender de `prisma/seed.ts` (exige `HORARIO_DATABASE_URL` y `BECATRACK_ADMIN_PASSWORD`).
- **Seguridad Prisma 6 / rollout / rollback:** inspeccionar SQL generado para confirmar que **no** contenga `DROP INDEX "AsignacionDependencia_becario_activa_key"`. Aplicar `prisma migrate deploy` antes de desplegar `v12`. Rollback: revertir app (columnas/tablas aditivas nullable quedan sin uso).

### 7.2. Máquina de Estados, Concurrencia y Bloqueo Retroactivo (`src/modules/disciplina/actions.ts`)

| Sub-estado lógico | `estado` | `fechaGeneracion` | `revocadaEn` | `reconciliarActasEnTx` | Descarga PDF Becario |
| --- | --- | --- | --- | --- | --- |
| **Borrador pendiente** | `PENDIENTE` | `null` | `null` | Reutilizable; auto-anulable si sobran | Bloqueada (`403`) |
| **Auto-anulada (borrador)** | `ANULADA` | `null` | `null` | Reactivable si vuelven a requerirse | Bloqueada (`403`) |
| **Emitida vigente** | `PENDIENTE` | `!= null` | `null` | **Inmutable** | Permitida |
| **Firmada** | `FIRMADA` | `!= null` | `null` | **Inmutable** | Permitida |
| **Revocada (terminal)** | `ANULADA` | `!= null` | `!= null` | **Terminal / inmutable** (no se resucita) | Bloqueada (`403`) |

```mermaid
flowchart LR
  L["3 LlamadoAtencion VIGENTE sin acta activa"] -->|reconciliarActasEnTx| B["PENDIENTE borrador (fechaGeneracion=null)"]
  B -->|emitirActaCompromiso| E["PENDIENTE emitida (snapshot + ActaLlamado)"]
  E -->|marcarActaFirmada| F["FIRMADA (fechaGeneracion != null)"]
  E -->|revocarActaCompromiso| R["ANULADA revocada (revocadaEn != null, terminal)"]
  F -->|revocarActaCompromiso| R
  E -->|Becario descarga| PDF["GET /api/disciplina/actas/[id]/pdf"]
  F -->|Becario descarga| PDF
  L2["levantarLlamado / revisarExcusa(APROBADA)"] -->|Lock + check ActaLlamado antes de mutar| Chk{"¿En acta emitida/firmada no revocada?"}
  Chk -->|Sí| Blk["Rollback + error: revocar primero el acta"]
  Chk -->|No| OK["Anular llamado / aprobar excusa"]
  R -.->|Libera bloqueo| OK
```

1. **Lock obligatorio en las 4 operaciones:** `emitirActaCompromiso`, `revocarActaCompromiso`, `levantarLlamado` y `revisarExcusa` (`decision === 'APROBADA'`) ejecutan al inicio de `$transaction`: `SELECT pg_advisory_xact_lock(hashtext('acta:' || becarioId || ':' || periodoId))`.
2. **Orden estricto antes de mutar:** en `levantarLlamado` y `revisarExcusa`, verificar `ActaLlamado` (`acta.fechaGeneracion IS NOT NULL AND acta.revocadaEn IS NULL`) **antes** de `updateMany`; si bloquea, lanzar error centinela para rollback y retornar `{ ok: false, mensaje }`.
3. **`emitirActaCompromiso` *(ajustes pendientes en `F5.7.2`)*:** guardia `soloAdminDisciplina()`. Valida `actaId` borrador (`PENDIENTE`, `fechaGeneracion == null`, `revocadaEn == null`), `llamadoIds` distintos de longitud 3 (`z.string().min(1)`) no vinculados a otra acta activa, `fechaGeneracion` (`parseFechaBogota` + `esFechaCalendarioValida`) y `verificarCabeEnUnaPagina()`. `llamadosSnapshot.fechaYmd` toma `evento.fecha` / `jornadaStaff.fecha` (o `llamado.creadoEn` en `America/Bogota`), ordenado ascendente por `(fechaYmd, creadoEn, id)`. Persiste `emitidaEn`, `emitidaPorId`, `plantillaId`, `textoResueltoSnapshot`, `nombreSnapshot`, `llamadosSnapshot` y las 3 filas de `ActaLlamado`. *(Pendiente en `F5.7.2` — hoy en `dev` no implementado: normalizar CRLF `\r\n?` → `\n`, sanitizar `{`, `}`, `<`, `>` y controles en interpolaciones de BD, acotar `cuerpoFinal` a 12,000 chars con fallback ante `""`, y ejecutar `verificarCabeEnUnaPagina()` antes del advisory lock.)*
4. **`marcarActaFirmada`:** exigir `fechaGeneracion != null && revocadaEn == null && estado === 'PENDIENTE'`. *(En `dev` actual el mensaje aún dice `'Solo se pueden firmar actas en estado PENDIENTE.'`; actualizar en `F5.7.2`.)*
5. **`revocarActaCompromiso`:** exclusivo `ADMIN` (`soloAdminDisciplina()`), permitido en `PENDIENTE` emitida y `FIRMADA`; motivo obligatorio en `<dialog>`. Fija `estado = 'ANULADA'`, `revocadaEn`, `anuladaEn`, `motivoRevocacion` y `motivoAnulacion` preservando snapshots y `ActaLlamado`. *(Por defecto **no** llama a `reconciliarActasEnTx` para evitar borradores fantasma al levantar un llamado; en `F5.7.2` se añade el parámetro opcional `recrearBorrador = false` para re-emisión por corrección de plantilla/fecha/texto.)*
6. **Algoritmo exacto de `reconciliarActasEnTx`:** ignora actas con `fechaGeneracion != null`; cuenta `vigentesLibres` (llamados `VIGENTE` sin `ActaLlamado` en acta activa no revocada); `borradoresRequeridos = Math.floor(vigentesLibres / 3)`. Reutiliza borradores `PENDIENTE` existentes, luego reactiva `ANULADA` (`fechaGeneracion == null`), luego crea con `numeroCiclo = ++maxNumeroCiclo`, y auto-anula excedentes `PENDIENTE` (`fechaGeneracion == null`) en orden `numeroCiclo desc`.

### 7.3. Motor PDF Bajo Demanda (`pdf-lib`), Plantillas y Endpoints

- **Dependencias open-source (MIT):** `pdf-lib` (~500 KB) y `@pdf-lib/fontkit`. En `next.config.ts`: añadir ambos a `serverExternalPackages` y configurar `outputFileTracingIncludes` con `./src/assets/acta/**/*` y `./src/assets/fonts/**/*` para `/api/disciplina/actas/preview`, `/api/disciplina/actas/\\[id\\]/pdf` (brackets escapados para minimatch/picomatch en Next.js 15; confirmar trazado en `.next/.../*.nft.json` tras `npm run build`) y `/dashboard/disciplina`. Resolver rutas siempre con `path.join(process.cwd(), ...)` (nunca `__dirname`).
- **Assets solo-servidor (fuera de `public/`):** `src/assets/acta/{banner-cuc,pie-cuc}.png` y `src/assets/fonts/RedHatDisplay-{Regular,Bold}.ttf` + `OFL.txt` (estáticos; `pdf-lib` no soporta `WOFF2` variable). **Repositorio público + Vercel serverless:** `firma-directora.png` está excluida en `.gitignore` y debe almacenarse en el bucket privado **Cloudflare R2** existente mediante `ACTA_FIRMA_R2_KEY` (ej. `config/firma-directora.png`; evita el límite de 4 KB/64 KB de variables de entorno en Vercel/Lambda). Firmante centralizado en `src/modules/disciplina/acta-config.ts`.
- **Validación de plantillas (`src/modules/disciplina/plantillas.ts`):** texto plano sin HTML ni `dangerouslySetInnerHTML`, escáner de un solo paso para `{`/`}` (sin desbalanceo ni anidamiento), lista blanca `{nombre, documento, promocion, fecha_acta, fechas_llamados, motivos_llamados}`, sin caracteres de control fuera de `\n`/`\t`, límites Zod (`nombre` 120 + `P2002`, `descripcion` 300, `cuerpoTexto` 2,800). Fecha formateada con `Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'long', year: 'numeric' })`.
- **Endpoints:**
  - `POST /api/disciplina/actas/preview`: `requireApiUser(['ADMIN'])`, verificación `Origin` proxy-safe (`x-forwarded-host` primer valor, `host`, `AUTH_URL`/`NEXTAUTH_URL`; rechaza `Origin` ausente salvo `Sec-Fetch-Site: same-origin` con `403`), body Zod, `Content-Type: application/pdf`, `Content-Disposition: inline`, `CABECERAS_DESCARGA_PRIVADA`. Consumido vía `fetch()` + `URL.createObjectURL(blob)` (mantiene `X-Frame-Options: DENY`) con `URL.revokeObjectURL(prev)`.
  - `GET /api/disciplina/actas/[id]/pdf`: `requireApiUser(['ADMIN', 'BECARIO'])`, ownership check, `403` para `BECARIO` si `fechaGeneracion == null || revocadaEn != null`, `409` para `ADMIN` si `textoResueltoSnapshot == null`, `200` histórico si emitida/revocada, `Content-Disposition: attachment` con `sanitizarNombreArchivo`, `CABECERAS_DESCARGA_PRIVADA`. Sin almacenamiento en R2 ni botón permanente en UI admin.

**Contrato del backend en `dev` (actualizado con ajustes de `F5.7.2`)**

- `guardarPlantillaActa(entrada, id?)` crea o actualiza una plantilla. En creación (`PlantillaActaSchema`) recibe `nombre`, `descripcion` (`string | null | undefined`), `cuerpoTexto` y `activa` (default `true`); en actualización (`PlantillaActaUpdateSchema`, `F5.7.2`) exige `activa: z.boolean()` explícito y permite limpiar `descripcion` con `null`.
- `prepararActaCompromiso`, `emitirActaCompromiso` y el POST de vista previa reciben `actaId`, `plantillaId`, tres `llamadoIds` distintos y `fechaGeneracion` en formato `YYYY-MM-DD`. `cuerpoFinal` permite editar el texto resuelto en `preview` y `emitirActaCompromiso` (`prepararActaCompromiso` lo ignora en `F5.7.2`). La preparación devuelve `{ ok, texto }` cuando tiene éxito.
- `revocarActaCompromiso(actaId, motivo, recrearBorrador = false)` *(parámetro opcional añadido en `F5.7.2`)* conserva los datos emitidos. La emisión guarda también `nombreSnapshot` para reproducir la firma aunque cambie la ficha.
- `obtenerHitosBecario` devuelve hasta 100 elementos `HitoBecario` con fecha local `YYYY-MM-DD`, tipo, título y detalle. Las mutaciones de promedios permanecen bloqueadas.
- La migración #13 está versionada y pendiente de aplicación. Las pruebas y el build quedan a cargo del usuario.

### 7.4. CRM, Horario y Ajustes Puntuales UI

- **CRM:** retirar `ultimoPromedio` en `crm/page.tsx` (y `"promedios"` del subtítulo), `TablaCrmBecarios.tsx` y `crm/[id]/page.tsx` (retirando `<form action=...>` callers); bloquear `guardarPromedioAcademico` y `eliminarPromedioAcademico` en `src/modules/crm/actions.ts` retornando `{ ok: false, mensaje }` preservando la tabla en DB. Nueva `obtenerHitosBecario(becarioId)` con `requireModule('crm')` y `findUnique` (DTO `HitoBecario`, sin `RegistroHoras`, orden descendente `America/Bogota`, tope 100 hitos, eventos separados para fechas de cierre/anulación/revocación) consumida por `ModalHitosBecario.tsx` (`<dialog>` nativo con botón `"Abrir ficha completa"` → `/dashboard/crm/[id]`).
- **Disciplina UI:** include `jornadaStaff: { select: { orden: true, solicitud: { select: { nombreEvento: true } } } }` en consultas admin (`excusas`, `llamados`) y becario (`llamados`) de `disciplina/page.tsx`. En `PanelDisciplinaAdmin.tsx`, 3 tarjetas resumen como pestañas por registro con `FiltroColumnaExcel.tsx` (`src/app/(dashboard)/dashboard/crm/FiltroColumnaExcel.tsx`) y botón `"Emitir llamado"` en `Llamados`. *(Pendiente en `F5.7.3`: botón cabecera `"Plantillas de acta"` con CRUD en `<dialog>`, título `"Llamados vigentes"`, contador `estado !== 'ANULADA'`, prop `plantillas`, exclusión de `actasVinculadas`, y retiro del botón permanente `PDF` en Admin.)* En `PanelDisciplinaBecario.tsx`, las 3 tarjetas permanecen clicables; descarga PDF solo tras emisión. Actualizar copy de `FormExcusa.tsx` *(nota sobre revocación previa pendiente en `F5.7.3`)*.
- **Ajustes UI:** retirar subtítulo de bienvenida en `dashboard/page.tsx` *(decisión confirmada: mantener eliminado el párrafo completo, ya cubierto por badge de rol + `Hola, {usuario.name}`)*; `MiQr` grande a la izquierda con barra compacta debajo para `BECARIO` *(dimensionamiento `1366×768` pendiente en `F5.7.4`)*; quitar botón rojo QR, `<div>` divisor y `QrCode` (conservar `Link`) en `conteo-horas/page.tsx`; `Solicitudes Staff` 40%/60% (`lg:grid-cols-[minmax(360px,2fr)_3fr] xl:grid-cols-[2fr_3fr] items-start`, prop `compacto?: boolean` en `FormSolicitudStaff.tsx`, apilar `<aside>` de valoraciones en `BandejaSolicitudesStaff.tsx`); `Registro de horas` con `ModalRegistroHoras.tsx` (`!esAdmin`, `onExito`, `key={formKey}`, banner externo; `<details>` se mantiene en `ADMIN`; `enModal` para eliminar doble borde/título pendiente en `F5.7.4`); verificar tipografía en `proyectos/page.tsx` y `proyectos/[id]/page.tsx` *(ver `F5.7.4`)*.
- **Reconstrucción de `Horario y Disponibilidad`:** migrar los 7 componentes a Tailwind v4 + tokens CUC de `globals.css` (retirar import `'../horario.css'` en `HorarioWorkspace.tsx`, eliminar `style={{ ... }}` estáticos y `CucLogo` duplicado; en `WeeklyTimetable.tsx` solo se admiten coordenadas dinámicas de bloques horarios), borrar `src/modules/horario/horario.css` y verificar `/dashboard/horario` y `/dashboard/horario/gestion`.

### 7.5. Plan de Cierre e Integración Fase 5 en `dev` (`F5.7` — ejecución unificada)

Plan consolidado tras el drift report del 2026-12-27 (ya adoptado y eliminado) y 2 iteraciones Goldfish sobre `dev` (`b9ce98e`, 0 conflictos Git). **Un solo agente** ejecuta los pasos A → E en `C:\Users\sebas\Downloads\crm-op\bektrack`. *(Nota de diseño: no se añaden columnas Prisma nuevas en `F5.7` para mantener intacta la migración #13 `20261227000100_actas_plantillas`.)*

#### Archivos permitidos (allowlist exacta)

| Grupo | Archivo exacto (relativo al repo) |
| :--- | :--- |
| **A — Contratos & Disciplina page** | `src/app/(dashboard)/dashboard/disciplina/page.tsx`, `src/app/(dashboard)/dashboard/crm/ModalHitosBecario.tsx` |
| **B — Backend Disciplina, Staff, R2 & PDF** | `src/modules/disciplina/plantillas.ts`, `src/modules/disciplina/acta-pdf.ts`, `src/modules/disciplina/actions.ts`, `src/app/api/disciplina/actas/preview/route.ts`, `src/app/api/disciplina/actas/[id]/pdf/route.ts`, `src/modules/solicitudes-staff/queries.ts`, `src/lib/r2.ts` |
| **C — UI Disciplina, Registro, Inicio & Proyectos** | `src/app/(dashboard)/dashboard/disciplina/PanelDisciplinaAdmin.tsx`, `src/app/(dashboard)/dashboard/disciplina/PanelDisciplinaBecario.tsx`, `src/app/(dashboard)/dashboard/disciplina/FormExcusa.tsx`, `src/app/(dashboard)/dashboard/registro-horas/FormRegistro.tsx`, `src/app/(dashboard)/dashboard/registro-horas/ModalRegistroHoras.tsx`, `src/app/(dashboard)/dashboard/page.tsx`, `src/modules/asistencia/components/MiQr.tsx`, `src/app/(dashboard)/dashboard/proyectos/page.tsx`, `src/app/(dashboard)/dashboard/proyectos/[id]/page.tsx` |
| **C — UI Horario** | `src/modules/horario/components/SearchFilters.tsx`, `src/modules/horario/components/AvailableStudentsTable.tsx`, `src/modules/horario/components/WeeklyTimetable.tsx`, `src/modules/horario/components/CsvUploadPanel.tsx`, `src/modules/horario/components/PdfUploadPanel.tsx` |
| **D — Pruebas** | `tests/disciplina-actas.test.ts`, `tests/permissions.test.ts`, `tests/cierre-tecnico.test.ts` |
| **E — Fallback condicional (solo si falla `.nft.json`)** | `next.config.ts` |

#### A. Bloqueantes de integración y contratos TS (prioridad 1)
1. **`src/app/(dashboard)/dashboard/disciplina/page.tsx`:**
   - Admin `db.plantillaActa.findMany`: **quitar `where: { activa: true }`** y añadir `activa: true` al `select`. Pasar `plantillas={plantillas}` a `<PanelDisciplinaAdmin />`.
   - Admin `db.llamadoAtencion.findMany`: ya usa `include:` (devuelve `becarioId`); añadir `actasVinculadas: { select: { acta: { select: { fechaGeneracion: true, revocadaEn: true } } } }`. En `llamados.map(...)`, mapear `becarioId: l.becarioId` y `vinculadoActaActiva: l.actasVinculadas.some((v) => Boolean(v.acta.fechaGeneracion && !v.acta.revocadaEn))`.
   - Admin `actas.map(...)`: mapear `becarioId: a.becarioId`.
   - Becario `actas` (`page.tsx` L84–88) y `PanelDisciplinaBecario.tsx`: mantener visibilidad de borradores solo si se etiquetan explícitamente como `"En elaboración (aún sin emitir)"` cuando `!a.emisionDisponible && a.estado === 'PENDIENTE'`.
2. **`src/app/(dashboard)/dashboard/crm/ModalHitosBecario.tsx`:**
   - Eliminar `export type HitoBecario` local e importar `type { HitoBecario }` desde `@/modules/crm/actions`.
   - Renderizar `h.fecha` (en lugar de `h.fechaTexto`) y una insignia con etiquetas en español: `const ETIQUETA_TIPO_HITO: Record<HitoBecario['tipo'], string> = { REGISTRO: 'Registro', LLAMADO: 'Llamado', ACTA: 'Acta', PROYECTO: 'Proyecto', DEPENDENCIA: 'Dependencia' }`.
   - Reemplazar `id="hitos-titulo"` / `aria-labelledby="hitos-titulo"` fijos por `const tituloId = useId();`.
   - Refrescar `obtenerHitosBecario(becarioId)` al abrir (no cachear permanentemente si `hitos !== null`) para evitar datos obsoletos tras editar/desactivar en `GestionBecario`.

#### B. Bugs de backend, seguridad y estado (prioridad 1 — *checkpoint: `npx tsc --noEmit` al cerrar B + C*)
3. **`src/modules/disciplina/plantillas.ts`:**
   - Exportar dos helpers puros:
     - `normalizarSaltosLinea(texto: string): string` → `texto.replace(/\r\n?/g, '\n')`.
     - `sanitizarValorActa(valor: string): string` → `normalizarSaltosLinea(valor).replace(/[{}<>\x00-\x08\x0B-\x1F\x7F]/g, ' ').trim()`.
   - En **Zod 3.24.2** no existe `.transform(...).trim()`: usar `z.preprocess((v) => (typeof v === 'string' ? normalizarSaltosLinea(v) : v), z.string().trim().superRefine(...))` en `PlantillaActaSchema.cuerpoTexto`.
   - En `PlantillaActaSchema.descripcion`: usar `z.preprocess((v) => (typeof v === 'string' ? normalizarSaltosLinea(v).trim() : v), z.string().max(300).superRefine((s, ctx) => { if (/[\x00-\x08\x0B-\x1F\x7F]/.test(s)) ctx.addIssue({ code: 'custom', message: 'La descripción contiene caracteres inválidos.' }); }).nullable().optional().transform((v) => v || null))` (rechaza controles y persiste `null` si queda vacía).
   - Crear `PlantillaActaUpdateSchema` (`PlantillaActaSchema.omit({ activa: true }).extend({ activa: z.boolean() })`) sin `.default(true)` para exigir estado explícito al editar.
   - En `SolicitudActaSchema`: definir `cuerpoFinal: z.string().optional().transform((v) => (v === undefined ? undefined : normalizarSaltosLinea(v))).transform((v) => (v && v.trim() ? v : undefined)).pipe(z.string().max(12000).optional())` (preserva `undefined` cuando se omite y evita fallo de `""` con `??`).
   - En `validarPlantillaTexto`: normalizar CRLF al inicio.
   - En `validarTextoResuelto`: **mantener retorno `boolean`** (no romper callers existentes) y añadir un helper hermano `errorTextoResuelto(texto: string): string | null` (normaliza CRLF y devuelve mensaje específico para vacío, `> 12000` chars o caracteres inválidos). Actualizar `obtenerDatosActa` (`plantillas.ts:102`) y `generarActaPdf` (`acta-pdf.ts:36`) para llamar `errorTextoResuelto(texto)` y lanzar `new ActaPdfValidacionError(error)` si no es `null`.
   - En `obtenerDatosActa`: aplicar `sanitizarValorActa` a `nombre`, `documento`, `promocion`, `origenTitulo` y cada `motivo` (tanto al interpolar como en `llamadosSnapshot`). Si se llama con `{ ignorarCuerpoFinal: true }` (desde `prepararActaCompromiso`), resolver siempre desde la plantilla ignorando `datos.cuerpoFinal`.
4. **`src/modules/disciplina/acta-pdf.ts`:**
   - Exportar `export class ActaPdfValidacionError extends Error {}` y lanzarla para texto inválido, desbordamiento de una página y glifos no soportados (permite a `preview/route.ts` distinguir `400` de `500`).
   - Cachear los 4 `Buffer` de repo (`banner-cuc.png`, `pie-cuc.png`, 2 TTF) a nivel de módulo (`let recursosCache: Promise<...> | null = null;`).
   - **Firma externa (repositorio público + Vercel):** descargar `firma-directora.png` desde el bucket privado **Cloudflare R2** usando `process.env.ACTA_FIRMA_R2_KEY` (reutilizando `src/lib/r2.ts`; si `ACTA_FIRMA_R2_KEY` está vacía, usar solo en desarrollo local `path.join(process.cwd(), 'src', 'assets', 'acta', 'firma-directora.png')`; en producción, lanzar error `500` si falta o no es legible). Cachear su `Buffer` en memoria de instancia (y **no** leerla cuando `opciones?.vistaPrevia === true`).
   - En `envolver(texto, fuente, tam, anchoMax, opciones?: { permitirCorte?: boolean }): string[] | null`: cuando `permitirCorte` es `false` (por defecto en `tam > 9`), retornar `null` si una palabra no cabe para que el bucle `11 → 9` pruebe tamaños menores; cuando `permitirCorte === true` (en `tam === 9` y para `nombreCorto` en firma), partir tokens largos por caracteres y retornar siempre `string[]`. Actualizar la llamada de `nombreCorto` (L74–76) con `{ permitirCorte: true }` y reducir tamaño de `9` a `7.5` pt si supera 2 líneas (sin truncar silenciosamente con `.slice(0, 2)`).
   - Sanitizar `nombre` con `sanitizarValorActa(nombre)` antes de dibujar la firma.
   - Aceptar parámetro opcional `opciones?: { vistaPrevia?: boolean }`: cuando `vistaPrevia === true`, **no** dibujar `firma-directora.png` y superponer texto diagonal `"VISTA PREVIA — SIN VALIDEZ"` (impide generar cartas firmadas arbitrarias sin registro en BD).
   - Capturar errores de glifos no soportados por `fontkit` y lanzar `new ActaPdfValidacionError('El texto contiene símbolos no soportados por la fuente del acta.')`.
5. **`src/modules/disciplina/actions.ts`:**
   - `emitirActaCompromiso`: pre-validar con `obtenerDatosActa(db, datos, fecha)` + `verificarCabeEnUnaPagina(textoPre, nombrePre)` **fuera** de `$transaction` (evita retener `pg_advisory_xact_lock` durante I/O y CPU de `pdf-lib`); luego dentro de `$transaction` + lock re-validar `obtenerDatosActa(tx, datos, fecha)` y ejecutar `verificarCabeEnUnaPagina` de nuevo solo si `textoTx !== textoPre || nombreTx !== nombrePre`.
   - `prepararActaCompromiso`: invocar `obtenerDatosActa(db, parsed.data, fecha, { ignorarCuerpoFinal: true })`.
   - `marcarActaFirmada`: actualizar mensaje de error a `'Solo se pueden firmar actas emitidas, vigentes y en estado PENDIENTE.'`.
   - `guardarPlantillaActa`: usar `PlantillaActaSchema` en creación y `PlantillaActaUpdateSchema` en edición; capturar `P2025` retornando `{ ok: false, mensaje: 'Plantilla no encontrada.' }`.
   - `revocarActaCompromiso(actaId, motivo, recrearBorrador = false)`: si `recrearBorrador === true`, ejecutar `reconciliarActasEnTx(tx, acta.becarioId, acta.periodoId)` dentro de la misma transacción (evita dejar 3 llamados vigentes huérfanos cuando se revoca para corregir plantilla/fecha/texto).
   - `emitirLlamadoManual`: validar `tx.becario.findFirst({ where: { id: becarioId, usuario: { activo: true } }, select: { id: true } })` antes de crear el llamado.
   - **`cerrarJornadaStaff` (bug crítico real detectado en `dev`):** `jornada.horaFin` usa formato 12 h (`'06:00 PM'` de `HORAS`), por lo que ``new Date(`${fin}T${jornada.horaFin}-05:00`)`` produce `Invalid Date`. Parsear estrictamente con regex `/^(0?[1-9]|1[0-2]):([0-5]\d)\s*(AM|PM)$/i` (normalizando espacio único + mayúsculas antes de `toMin`) o fallback 24 h `/^([01]?\d|2[0-3]):([0-5]\d)(?::([0-5]\d))?$/`, verificando `min !== null && Number.isFinite(min) && min >= 0 && min < 1440` y convirtiendo a `HH:mm` para `parseFechaBogota`.
6. **`src/modules/solicitudes-staff/queries.ts` (bug crítico real detectado en `dev`):**
   - `HORA_FIN_RE = /^\d{2}:\d{2}(?::\d{2})?$/` no coincide con `'10:00 AM'` / `'06:00 PM'`, haciendo que `calcularValoracionPendiente` caiga siempre a `'23:59:59'`. Reutilizar la misma validación estricta 12 h AM/PM + `toMin(horaFin)` (manteniendo `HORA_FIN_RE` para cadenas 24 h legacy).
7. **`src/app/api/disciplina/actas/preview/route.ts`:**
   - `origenPermitido`: validar contra `AUTH_URL`/`NEXTAUTH_URL`; aceptar `request.headers.get('host')` solo cuando `process.env.NODE_ENV !== 'production'`; aceptar `x-forwarded-host`/`x-forwarded-proto` **solo** cuando `process.env.AUTH_TRUST_HOST === 'true'` (alineado con `.env.example`, evitando romper EC2 detrás de Nginx con una variable nueva inexistente).
   - Límite de tamaño por **bytes UTF-8** (no UTF-16): si el header `content-length !== null`, parsear entero estricto no negativo (`400` si inválido, **`413`** si `> 20_000`); leer `request.body` stream contando bytes hasta `20_000` (`413` si excede).
   - Llamar `generarActaPdf(texto, nombre, { vistaPrevia: true })`.
   - Devolver **`400`** para `SyntaxError` / Zod / dominio / `ActaPdfValidacionError`, y **`500`** (con `console.error` y JSON seguro + `CABECERAS_DESCARGA_PRIVADA`) para cualquier otro error (p. ej. `ENOENT` en `src/assets/`).
8. **`src/app/api/disciplina/actas/[id]/pdf/route.ts` y `src/lib/r2.ts`:**
   - En `pdf/route.ts`: incluir `periodo: { select: { visibleBecario: true } }`; si `auth.usuario.rol === 'BECARIO' && !acta.periodo.visibleBecario`, responder `403`. Envolver `generarActaPdf` en `try/catch` devolviendo `500` JSON seguro con `CABECERAS_DESCARGA_PRIVADA` y `console.error`.
   - En `src/lib/r2.ts` (`sanitizarNombreArchivo`): normalizar tildes con `.normalize('NFD').replace(/[\u0300-\u036f]/g, '')` antes de reemplazar no-ASCII.

#### C. UI de Disciplina, Registro, Inicio, Proyectos y Horario (prioridad 2)
9. **`src/app/(dashboard)/dashboard/disciplina/PanelDisciplinaAdmin.tsx`:**
   - Actualizar tipos: añadir `becarioId: string` a `ActaAdminItem` y `LlamadoAdminItem`, `vinculadoActaActiva: boolean` a `LlamadoAdminItem` y `activa: boolean` a `PlantillaActaItem`.
   - En `<select>` de emisión: listar `plantillas.filter((p) => p.activa)`.
   - Filtrar `llamadosDisponibles` por `l.becarioId === actaEnEdicion.becarioId && l.estado === 'VIGENTE' && !l.vinculadoActaActiva`.
   - Importar `guardarPlantillaActa` y `prepararActaCompromiso` desde `@/modules/disciplina/actions`.
   - **Emisión:** pasar objeto `{ actaId: plantillaActiva, plantillaId: plantillaSel, llamadoIds: llamadosSel, fechaGeneracion, cuerpoFinal: cuerpoFinal.trim() ? cuerpoFinal : undefined }` a `emitirActaCompromiso`; no enviar `cuerpoFinal` al llamar `prepararActaCompromiso`; añadir botón `"Preparar texto"` que muestra `<textarea rows={8} maxLength={12000}>` con `cuerpoFinal` editable; limpiar `cuerpoFinal` (`''`) y `previewUrl` cuando cambie `plantillaSel`, `llamadosSel` o `fechaGeneracion`, **y también limpiar/revocar `previewUrl` en el `onChange` de `cuerpoFinal`**; usar `AbortController` / contador de secuencia en `generarPreview`, leer `{ error }` JSON de respuestas no-2xx, revocar `previewUrl` vía `useRef` en replace/close/unmount (eliminando `eslint-disable-next-line react-hooks/exhaustive-deps`); envolver `confirmarEmision` en `iniciarTransicion` (`disabled={... || !previewUrl || pendiente}`) y mostrar errores dentro del `<dialog>`.
   - **CRUD de plantillas:** añadir botón `"Plantillas de acta"` en la cabecera de la pestaña `Actas` que abre un `<dialog>` con lista (badge `Activa`/`Inactiva`) + formulario inline de creación/edición (`descripcion: descripcion.trim() || null` para que Prisma limpie descripciones vaciadas, checkbox explícito `activa`, botón `"Nueva plantilla"` que resetea, lista de placeholders permitidos, permanece abierto mostrando `<EstadoMensaje />`). Renombrar el botón por fila de borrador a `"Emitir acta"`.
   - **Retiro y pulidos:** eliminar `puedeDescargar` y el botón permanente `PDF` de las filas Admin; corregir etiqueta de badge auto-anulada (`a.revocada ? 'Revocada' : a.estado === 'ANULADA' ? 'Anulada' : a.emitida ? 'Emitida' : 'Borrador'`); mantener `accionDialogo` abierto tanto si `res.ok === false` como en el bloque `catch` (mostrando `errorDialogo` inline); añadir checkbox `"Crear nuevo borrador para reemitir"` en el `<dialog>` `REVOCAR` (`recrearBorrador`); resetear `<form ref={emitirFormRef}>` al emitir llamado con éxito; cambiar título de 1.ª tarjeta a `'Llamados vigentes'` y contador de Actas a `actas.filter((a) => a.estado !== 'ANULADA').length`; agregar estados `ordenExcusa` / `ordenLlamado` / `ordenActa` (`'asc' | 'desc' | null`) ordenando por `estado` (`localeCompare(..., 'es')`) en `FiltroColumnaExcel`.
   - En `PanelDisciplinaBecario.tsx`: mostrar `actas.filter((a) => a.estado !== 'ANULADA').length` en la 3.ª tarjeta y etiquetar borradores (`!a.emisionDisponible && a.estado === 'PENDIENTE'`) como `"En elaboración (aún sin emitir)"`.
   - En `FormExcusa.tsx`: aclarar en el texto de ayuda *"salvo si el llamado ya está vinculado a un acta emitida vigente (Directiva debe revocarla primero)"*.
10. **`ModalRegistroHoras.tsx` + `FormRegistro.tsx`:** añadir prop `enModal?: boolean` en `FormRegistro` que omita el borde/sombra de tarjeta (manteniendo `p-5` interno) y el bloque `<div className="md:col-span-2">` completo (`<h2>` + `<p>`), y pasar `enModal` en `ModalRegistroHoras.tsx` L85. Cambiar `<input name="horas" step="any">` a `step="0.1"` (acorde a `Decimal(4, 1)`).
11. **`dashboard/page.tsx` + `MiQr.tsx`:** mantener eliminado el subtítulo de bienvenida en `dashboard/page.tsx`. En `MiQr.tsx`, añadir prop `compacto?: boolean` (pasar `compacto` en `dashboard/page.tsx` L159; contenedor `max-w-[280px] p-3`, QR `toDataURL(token, { width: 260, margin: 2 })`, `<img>`/skeleton `max-w-[260px]`, espaciados `mt-2.5`/`mt-2`) para que `MiQr` + `"Mi avance de Servicio Social"` quepan en `1366×768` sin recorte.
12. **`proyectos/page.tsx` y `proyectos/[id]/page.tsx`:** mantener `<h1>` en `text-2xl font-extrabold` y alinear pesos a la convención del resto de módulos: en `proyectos/page.tsx`, cambiar L110 (`Filtrar` `<button>`), L117 (`Nuevo proyecto` `<summary>`) y L150 (título `<Link>` de tarjeta) a `font-bold`; en `proyectos/[id]/page.tsx`, cambiar `<dt>` (L97–118) a `font-bold`.
13. **Horario (`SearchFilters.tsx`, `AvailableStudentsTable.tsx`, `WeeklyTimetable.tsx`, `CsvUploadPanel.tsx`, `PdfUploadPanel.tsx`):**
    - `SearchFilters.tsx` L450–480: envolver cada `<input type="radio" className="peer sr-only" />` y su `<label>` en un `<div className="relative">` independiente para aislar `peer-focus-visible`.
    - `SearchFilters.tsx` L157 y `AvailableStudentsTable.tsx` L182: convertir los `<div>` disparadores de dropdown en `<button type="button" aria-expanded={...} aria-haspopup="listbox" className="... text-left">`. Convertir también `"-- Todos --"` (`SearchFilters.tsx` L182) y `"Todas"` (`AvailableStudentsTable.tsx` L206) a `<button type="button">`, y los `<th onClick>` de ordenamiento (`AvailableStudentsTable.tsx`) a `<button type="button">` con `aria-sort` en el `<th>`.
    - `WeeklyTimetable.tsx`: reemplazar los 3 `style={{ ... }}` estáticos por clases Tailwind v4 **con guiones bajos en `calc()`** (`w-[75px] h-[26px]` / `w-[80px] h-[28px]`, `h-[26px]` / `h-[28px]`, `w-[calc((100%_-_75px)/6)]` / `w-[calc((100%_-_80px)/6)]`); conservar únicamente el `style={{ ... }}` dinámico de posicionamiento de bloques (L143).
    - `CsvUploadPanel.tsx`: llamar `URL.revokeObjectURL(url)` tras `link.click()` en `downloadCsvTemplate`.
    - **Tabla exacta hex → token (aplicar en los 5 archivos de Horario):**

| Hex actual | Reemplazo exacto |
| :--- | :--- |
| `#1A1A2E`, `#333`, `#404040` | `#262626` |
| `#64748B`, `#475569` | `#595959` |
| `#CBD5E1`, `#E2E8F0`, `#E4D3D3`, `#DDDDDD`, `#EEE` | `#CCCCCC` (o `neutral-200` en bordes internos de tabla) |
| `#F8FAFC`, `#F1F5F9`, `#F3F3F3`, `#F1EFEF` | `#F7F7F7` (o `neutral-100`) |
| `#FDF1F2`, `#FFF7F7`, `#FEF2F2` | `bg-[#A3161A]/5` / `hover:bg-[#A3161A]/5` (error: `bg-[#A3161A]/10`) |
| `#7F1D1D`, `#5A2021`, `#8a1216` | `#7A1013` (primario hover) o `#A3161A` |
| `#067026` | `hover:bg-[#078930]/90` |
| `#7A5E0A` | `#262626` sobre `bg-[#FCD116]/25` (o conservar `#7A5E0A` solo si se verifica contraste ≥ 4.5:1 con `#C9A227/15`) |

#### D. Pruebas ejecutables (prioridad 2 — *checkpoint: `npm test`*)
14. **`tests/disciplina-actas.test.ts`:**
    - Añadir los mocks faltantes: `generarActaPdf` y `ActaPdfValidacionError` en `@/modules/disciplina/acta-pdf`, `db.becario.findFirst`, `db.llamadoAtencion.create`, `@/lib/periodo` (`obtenerPeriodoActivo` → `{ id: 'p' }`), `@/auth` y `@/lib/estado-usuario` (`plantillaActa.findFirst`, `llamadoAtencion.findMany` y `actaCompromiso.findUnique` ya existen en L6–9).
    - **Ajustar test existente** `'emite con tres llamados libres y conserva el snapshot'` (L62–76): al mover `obtenerDatosActa` + `verificarCabeEnUnaPagina` fuera de `$transaction`, `actaCompromiso.findUnique` se llama **3 veces** (1.ª fuera de `tx` para pre-validación, 2.ª dentro de `tx` para `referencia`, 3.ª dentro de `tx` para `obtenerDatosActa`).
    - Cubrir: `guardarPlantillaActa` (creación, edición, `activa: false` sin reactivación silenciosa, `descripcion: null`, `P2002`, `P2025`), `prepararActaCompromiso` (ignora `cuerpoFinal`), normalización CRLF y sanitización `{}`/`<>` en motivos, `cuerpoFinal: ""` → fallback plantilla y `undefined` omitido, `emitirLlamadoManual` rechazando becario inactivo, `revocarActaCompromiso` con `recrearBorrador: true`, `POST /api/disciplina/actas/preview` (`403` no-admin, `403` `Origin` inválido, `AUTH_TRUST_HOST=true` vs `false` con `X-Forwarded-Host`, **`413`** payload >20,000 bytes UTF-8, `400` `ActaPdfValidacionError`, `500` error PDF/asset, `200` inline con `{ vistaPrevia: true }`) y `GET /api/disciplina/actas/[id]/pdf` (`404`, `403` becario ajeno / `!visibleBecario` / borrador / revocada, `409` admin sin snapshot, `500` error PDF, `200` histórico admin y emitido becario).
15. **`tests/permissions.test.ts`:** mockear `@/lib/db` y `@/modules/disciplina/acta-pdf` (`generarActaPdf`), y reemplazar el comentario de ownership (L98–103) invocando los handlers reales `POST /api/disciplina/actas/preview` y `GET /api/disciplina/actas/[id]/pdf` (`ADMIN`, `BECARIO` dueño, `BECARIO` ajeno y `DEPENDENCIA`).
16. **`tests/cierre-tecnico.test.ts`:** cambiar `horaFin: '10:00'` a un valor real 12 h `'06:00 PM'` en `cerrarJornadaStaff` y añadir test de `calcularValoracionPendiente` con `'10:00 AM'` fijando `ahoraMs` explícitamente: `sameDay 10:05 AM -05:00` → `true` y `sameDay 09:55 AM -05:00` → `false`. *(Nota aceptada en `tests/crm-crud.test.ts`: las cascadas SQL reales `ActaLlamado` → `onDelete: Cascade` se garantizan en `migration.sql`, no en los mocks de Vitest.)*

#### E. Gate manual y decisiones críticas de despliegue (usuario)
17. **CI/CD legacy (`.github/workflows/deploy.yml`):** se retiró `npx prisma db push` (solo corre `npx prisma migrate deploy`, protegiendo `"AsignacionDependencia_becario_activa_key"` y el `CHECK` en BD). **Nota importante:** no se usa AWS/EC2; la producción real corre en **Vercel + Neon**, por lo que ese workflow no aplica migraciones automáticamente a Neon (ejecutar manualmente con `DIRECT_URL` — ver §8.1). En **Vercel → Settings → Environment Variables**, confirmar `AUTH_TRUST_HOST=true`, `AUTH_URL` (dominio real de producción) y `ACTA_FIRMA_R2_KEY=config/firma-directora.png` (solo requerida para generar/descargar PDF emitido, no para cargar `/dashboard/disciplina`).
18. **¡URGENTE — Firma expuesta en repo público!** `src/assets/acta/firma-directora.png` ya está en `.gitignore` y `ACTA_FIRMA_R2_KEY` en `.env.example`, pero el archivo sigue rastreado en el índice y en el historial de `origin/ACTOR1` y `origin/dev`. El usuario debe sacarlo del índice (`git rm --cached src/assets/acta/firma-directora.png`), purgarlo del historial público (`git filter-repo --path src/assets/acta/firma-directora.png --invert-paths` + force-push coordinado) y subir `firma-directora.png` al bucket privado de **Cloudflare R2** (`config/firma-directora.png`).
19. Ejecutar `npx prisma validate`, `npx tsc --noEmit`, `npm run lint`, `npm test`, `npm run build` (si `src/assets/` no aparece en el `.nft.json` de `/api/disciplina/actas/[id]/pdf`, cambiar la clave en `next.config.ts` a `'/api/disciplina/actas/[id]/pdf'` o `'/*'`).
20. Aplicar migración #13 `20261227000100_actas_plantillas` en Neon (`npm run db:deploy`) verificando que se conserve `"AsignacionDependencia_becario_activa_key"`.

---

## 8. Correcciones Post-Despliegue Vercel/Neon (CRM, Multi-orden, Proyectos y Disciplina — Fase 6)

Diseño consolidado tras 1 iteración `egm-review-loop` (`egm-implementation-readiness`, `egm-codebase-details`, `egm-design`) e integración de las 3 decisiones de producto:

1. **CRM:** **`Gestionar` permanece exactamente como funciona hoy** (`GestionBecario compacto`). **`Ver ficha`** deja de mostrar solo hitos y se convierte en la **ventana central con la ficha completa del becario** (manteniendo hitos como sección aislada con reintento).
2. **Infraestructura:** **no se usa AWS/EC2**. Producción real es **Vercel + Neon**; `.github/workflows/deploy.yml` es legacy y no ejecuta migraciones contra Neon.
3. **Conteo de horas y matrices:** multi-orden acumulable en **CRM**, **Conteo de horas** y **Dependencias** (y `Estado` en Disciplina sin cambios de contrato).

### 8.1. Diagnóstico y Migración #13 en Neon (Incidencias 1 y 5 — `Digest: 962156571`)

- **Síntoma:** al abrir `/dashboard/disciplina`, tanto `ADMIN` como `BECARIO` reciben `"Application error: a server-side exception has occurred while loading bektrak.vercel.app. Digest: 962156571"` *(nota: `bektrak.vercel.app` es literal de la captura de error de Vercel frente al repo `bektrack`)*; además, **Ver ficha** en CRM falla con `"No se pudieron cargar los hitos del becario."`.
- **Causa probable (pendiente de confirmación en Vercel Logs):** `main` (`f227950`) incluye Fase 5 (`CURRENT_SCHEMA_VERSION = 'v12-actas-plantillas'`), pero **no** hay despliegue automático de migraciones hacia Neon desde Vercel (no se usa AWS/EC2). Tanto la rama `BECARIO` como la rama `ADMIN` de `src/app/(dashboard)/dashboard/disciplina/page.tsx` consultan columnas/tablas de la migración #13 (`ActaCompromiso`, `ActaLlamado`, `PlantillaActa`), y `obtenerHitosBecario` (`src/modules/crm/actions.ts:404`) selecciona `emitidaEn`, `revocadaEn` y `motivoRevocacion`.
- **Aclaración clave:** `ACTA_FIRMA_R2_KEY` solo se lee al generar el PDF emitido en `/api/disciplina/actas/[id]/pdf` (`src/modules/disciplina/acta-pdf.ts:50-65`); **no** puede causar `Digest: 962156571` al abrir `/dashboard/disciplina`.
- **Alcance real de la migración #13 (`20261227000100_actas_plantillas/migration.sql`):** es aditiva, crea `PlantillaActa` y `ActaLlamado`, añade columnas nullable en `ActaCompromiso`, agrega constraints `FOREIGN KEY` e índices, inserta 2 plantillas base (`INSERT ... ON CONFLICT ("nombre") DO NOTHING`) y **conserva** `"AsignacionDependencia_becario_activa_key"`.
- **Procedimiento manual obligatorio (sin `db push`):**
  1. Revisar **Vercel → Logs** del deploy que sirve `bektrak.vercel.app` para confirmar si el error es `P2021`/`P2022` (esquema desfasado) u otro fallo runtime.
  2. Ejecutar `npx prisma migrate status` usando conexión **directa** (`DIRECT_URL`, nunca el pooler PgBouncer).
  3. Ejecutar `npm run db:deploy` (`npx prisma migrate deploy`) apuntando a la BD Neon de producción.
  4. Verificar existencia de `PlantillaActa`, `ActaLlamado`, columnas nuevas de `ActaCompromiso` y preservación de `"AsignacionDependencia_becario_activa_key"`.
  5. Purgar `src/assets/acta/firma-directora.png` del historial público si aún persiste y confirmar `ACTA_FIRMA_R2_KEY` en Vercel para descarga de PDFs.

### 8.2. Pestañas de Proyectos sin Scrollbar Vertical (Incidencia 4)

- **Archivo:** `src/components/proyectos/ControlesProyecto.tsx` (`PestañasProyecto`).
- **Causa raíz:** `overflow-x-auto` en `<div role="tablist">` obliga al navegador a computar `overflow-y: auto` (CSS Overflow). Combinado con `-mb-px` en cada `<button role="tab">` (y redondeos subpixel en Windows con escalado DPI), aparece una barra vertical de `1px` sobre el scrollbar global de `7px` (`src/app/globals.css`).
- **Fix exacto:**
  - En `<div role="tablist">`: reemplazar `border-b border-neutral-200` por `shadow-[inset_0_-1px_0_0_var(--color-neutral-200)]` y añadir `overflow-y-hidden`.
  - En `<button role="tab">`: quitar `-mb-px` y añadir `focus-visible:-outline-offset-2` (evita recortar el `outline-offset: 2px` global de `globals.css:64-67`).

### 8.3. Multi-orden y Filtros Reutilizables (Incidencia 2)

- **Helper compartido (`src/lib/tabla-orden.ts` — crear):**
  - `export type DireccionOrden = 'asc' | 'desc';`
  - `export type CriterioOrden<K extends string> = { col: K; dir: DireccionOrden };`
  - `actualizarOrdenMultiple<K>(actual: CriterioOrden<K>[], col: K, dir: DireccionOrden): CriterioOrden<K>[]` — si `col` existe actualiza `dir` **manteniendo su prioridad**; si no, lo agrega al final (`N + 1`).
  - `quitarOrdenMultiple<K>(actual: CriterioOrden<K>[], col: K): CriterioOrden<K>[]`
  - `obtenerEstadoOrden<K>(actual: CriterioOrden<K>[], col: K): { dir: DireccionOrden | null; prioridad: number | null }` (prioridad 1-based).
  - `ordenarPorCriterios<T, K>(filas: readonly T[], criterios: readonly CriterioOrden<K>[], comparador: (a: T, b: T, col: K) => number, desempate?: (a: T, b: T) => number): T[]` — **no muta** `filas`, aplica criterios en secuencia hasta `!== 0`, y siempre usa `desempate` cuando `criterios` está vacío o empata.
  - `compararTextoONulo(a: string | null | undefined, b: string | null | undefined, numeric?: boolean): number` — trata `null`, `undefined`, `''` y `'—'` como faltantes y los envía **siempre al final** tanto en `asc` como en `desc` (ver en helper/wrapper de dirección).
  - Mover `contarOpciones(valores: string[], ordenNumerico?: boolean)` a `src/lib/tabla-orden.ts` para evitar duplicación en 4 tablas (`TablaCrmBecarios`, `TablaDependencias`, `TablaConteoHoras`, `PanelDisciplinaAdmin`).
- **Estado inicial obligatorio (evita inversión en `CUJ`):** `criteriosOrden` **inicia en `[]`** en CRM, Conteo de horas y Dependencias (usando `nombre asc` solo como desempate implícito). Así, al hacer clic en **Promoción ↓** → prioridad `1`, y luego **Becario ↓** → prioridad `2`. **`Limpiar todo`** restablece búsqueda, filtros y `criteriosOrden` a `[]` (e incluye `criteriosOrden.length > 0` en `hayFiltrosActivos`).
- **`FiltroColumnaExcel.tsx` (modificar):** añadir props opcionales `prioridadOrden?: number | null` y `onQuitarOrden?: () => void`. Mostrar badge numérico (`1`, `2`, ...) con `aria-label` descriptivo (`Orden ${prioridadOrden}, ...`) cuando `ordenActivo !== null && prioridadOrden != null`, y botón `"Quitar orden de esta columna"` solo cuando `ordenActivo !== null && onQuitarOrden`. Compatibilidad intacta con `PanelDisciplinaAdmin.tsx` (verificar visualmente que `Estado` no muestre badge/botón vacío).
- **`TablaCrmBecarios.tsx` (modificar):** migrar de `columnaOrden`/`direccionOrden` a `criteriosOrden: CriterioOrden<ColumnaOrden>[] = []`, mostrar chips removibles de ordenamiento activo junto a los chips de filtros (ej. `1. Promoción ↓`), y mantener **Gestionar** intacto.
- **`Conteo de horas` (`src/modules/horas/queries.ts`, `TablaConteoHoras.tsx`, `conteo-horas/page.tsx`):**
  - En `resumenHorasListado`: añadir `promocion: true` al `select` de `becario` **y** consultar `db.student.findMany({ where: { id: { in: docs } }, select: { id: true, promo: true } })` en paralelo para aplicar el mismo fallback que CRM (`b.promocion ?? est?.promo ?? '—'`).
  - Tipo `FilaConteoHoras`: `{ id, documento, nombre, activo, promocion, programa, horasRegistro, requeridas, porcentaje, ratioReal }`.
  - Columnas filtrables/ordenables en `TablaConteoHoras`: `Promoción` (numérico, `'—'` al final), `Documento` (numérico), `Becario` (enlace `<Link href="/dashboard/crm/${id}">` + badge `Desvinculado` cuando `!activo`, filtro `Activo`/`Inactivo`), `Programa`, `Horas registradas` (numérico), `Meta` (numérico), `Avance` (ordena por `ratioReal = horasRegistro / requeridas`, mantiene `<BarraProgreso porcentaje={porcentaje} />`, filtro: `Sin horas (0 h)`, `En progreso`, `Meta cumplida (≥100%)`). Vista móvil con `overflow-x-auto` y `min-w-[200px]` en `Avance`.
- **`TablaDependencias.tsx` (modificar):** migrar `orden` simple a `criteriosOrden = []`, mostrar chips de ordenamiento activo removibles y usar `contarOpciones` compartido.
- **Pruebas unitarias (`tests/tabla-orden.test.ts` — crear):** cubrir `actualizarOrdenMultiple`, `quitarOrdenMultiple`, `obtenerEstadoOrden`, `ordenarPorCriterios` (caso `promocion desc` + `nombre desc`, preservación de prioridad al invertir dirección, `'—'`/`null` siempre al final, no-mutación, lista vacía) y `contarOpciones`.

### 8.4. CRM — **Ver ficha** en Ventana Central (Incidencia 1)

- **Regla de negocio cerrada por el usuario:**
  - **`Gestionar` (`GestionBecario compacto`):** **no se modifica su función ni su modal rápido**.
  - **`Ver ficha` (`ModalHitosBecario.tsx` → `ModalFichaBecario.tsx`):** abre un **`<dialog>` central amplio** con la **ficha completa del becario** (mismos bloques que `/dashboard/crm/[id]`) + sección `Hitos` aislada.
- **Backend (`src/modules/crm/actions.ts`):**
  - Extraer helper interno `consultarHitosBecario(becarioId)` (sin re-ejecutar `requireModule('crm')`) reutilizado por `obtenerHitosBecario` y por la nueva Server Action `obtenerFichaBecario(becarioId): Promise<{ ok: true; data: FichaBecarioData } | { ok: false; error: string }>`.
  - `obtenerFichaBecario` ejecuta `await requireModule('crm')`, consulta con `Promise.all` (`db.becario.findUnique` con `take: 100` en `seguimientos`, `take: 50` en `dependenciasAsignadas` y `solicitudesStaff` + `resumenHoras(becarioId)`), y envuelve `consultarHitosBecario` en `try/catch` para retornar `{ hitos: HitoBecario[] | null, hitosError: string | null }` sin abortar toda la ficha si hitos falla.
  - Serializar **todas las fechas** en servidor con `America/Bogota` (`fechaYmdBogota` o `Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota' })`) corrigiendo el desfase UTC actual de `desactivadoEn` (`crm/[id]/page.tsx:113`) y `evaluadoEn` (`crm/[id]/page.tsx:279`).
  - Exportar `type FichaBecarioData` con todos los campos ya serializados.
  - En `agregarSeguimiento`: añadir `revalidatePath('/dashboard/crm')` junto a `revalidatePath('/dashboard/crm/${becarioId}')`.
- **Componente compartido `'use client'` (`src/app/(dashboard)/dashboard/crm/FichaBecarioDetalle.tsx` — crear):**
  - Recibe `{ data: FichaBecarioData; modoModal?: boolean; onMutacion?: () => void; onEliminado?: () => void; onReintentarHitos?: () => void }`.
  - Cero imports de servidor/`db`. Reutiliza `BarraProgreso`, `SelectorHorasMeta`, `SelectorPeriodoLectivo`, `GestionBecario` (no compacto), `FormSeguimiento`, y muestra el bloque `Hitos` con botón `Reintentar` si `data.hitosError !== null`.
  - En `/dashboard/crm/[id]/page.tsx`: llamar al helper de servidor compartido, usar `notFound()` si no existe (reemplaza `findUniqueOrThrow`), y renderizar `<FichaBecarioDetalle data={data} />` sin pasar callbacks.
- **Un único `<dialog>` en `TablaCrmBecarios.tsx` (`ModalFichaBecario.tsx` — crear; retirar `ModalHitosBecario.tsx`):**
  - `TablaCrmBecarios` guarda `fichaBecarioId: string | null` y monta **una sola** instancia de `ModalFichaBecario` (no un `<dialog>` por fila).
  - Estructura `flex flex-col max-h-[90vh] w-[min(96vw,68rem)]`: header fijo con nombre, badge, enlace **`Abrir ficha completa`** (`/dashboard/crm/${becarioId}`) y botón cerrar (`X`); cuerpo interno con `overflow-y-auto`.
  - Control de carreras con `requestId` ref (descarta respuestas obsoletas si el usuario cambia rápido de becario).
  - Al cambiar de becario, montar `<FichaBecarioDetalle key={data.id} ... />` para reiniciar `useActionState`/`editando` limpiamente.
- **Callbacks y conflictos de `<dialog>` en componentes CRM (todos incluidos en allowlist):**
  - `src/app/(dashboard)/dashboard/crm/GestionBecario.tsx`: añadir props opcionales `onSuccess?: () => void` y `onEliminado?: () => void` (sin alterar el modo `compacto`). Cambiar retorno de `editarBecario` o rastrear un contador/objeto `{ ok, mensaje, seq }` en `useActionState` para que **dos guardados idénticos consecutivos** sí disparen `onSuccess`. En `eliminarBecario`, cuando `!redirigirAlEliminar`, invocar `onEliminado?.()` (cierra el modal y hace `router.refresh()`).
  - `src/app/(dashboard)/dashboard/crm/[id]/FormSeguimiento.tsx`: añadir prop opcional `onSuccess?: () => void` (ejecutar cuando `estado?.ok === true`).
  - `src/app/(dashboard)/dashboard/crm/CeldaAjustableCrm.tsx`: añadir `onActualizado?: () => void` a `SelectorHorasMeta` y `SelectorPeriodoLectivo` para refrescar `Progreso Horas` en el modal. En `SelectorPeriodoLectivo`, ignorar eventos `scroll` ocurridos dentro de un `<dialog>` abierto o recalcular posición en lugar de cerrar abruptamente si el usuario desplaza el cuerpo del modal; coordinar `Escape` (`e.stopPropagation()` / `preventDefault`) para cerrar solo el dropdown sin disparar `cancel` del `<dialog>`.
  - `src/components/ui/SelectorSimple.tsx`: **usa `position: absolute; z-50`** (no `fixed`). Verificar que no quede recortado dentro del `<dialog>` (no envolver `FormSeguimiento` en `overflow-hidden`) y coordinar `Escape` con el `<dialog>` para cerrar primero el desplegable y luego el modal.

### 8.5. Proyectos — Modal Central al Hacer Clic en la Tarjeta (Incidencia 3)

- **Estrategia:** Next.js `15.5.29` App Router **Parallel + Intercepting Route** bajo `/dashboard/proyectos`, reutilizando el detalle existente del servidor (sin duplicar 670 líneas de Server Actions/RBAC).
- **Archivos a crear/modificar:**
  1. `src/components/proyectos/ProyectoDetalleView.tsx` (**crear** — Server Component extraído de `proyectos/[id]/page.tsx`): props `{ id: string; usuario: { id: string; rol: 'ADMIN' | 'BECARIO' }; acceso: AccesoProyecto; modoModal?: boolean }`. No expone `email`/`documento` de miembros hacia Client Components. Cuando `modoModal === true`: oculta `<Link href="/dashboard/proyectos">Volver a proyectos</Link>`, oculta `<ImprimirProyecto />` (evita recorte al imprimir dentro de `<dialog>`), y deja un único encabezado limpio dentro del modal (con `<a href="/dashboard/proyectos/${id}">Abrir página completa para imprimir</a>`).
  2. `src/components/proyectos/ModalRutaProyecto.tsx` (**crear** — `'use client'`): `<dialog>` `flex flex-col w-[min(96vw,68rem)] max-h-[90vh]` abierto con `showModal()` al montar; barra superior compacta fija con `<a href="/dashboard/proyectos/${proyectoId}">Abrir página completa</a>` (navegación **dura** `<a>`, nunca `<Link>`, para omitir la intercepción) y botón cerrar (`X` / `Escape` / backdrop) que usa `router.back()` con fallback `router.push('/dashboard/proyectos')` cuando no hay historial interno. Cuerpo con `overflow-y-auto`.
  3. `src/app/(dashboard)/dashboard/proyectos/layout.tsx` (**crear**): renderiza `<>{children}{modal}</>`.
  4. `src/app/(dashboard)/dashboard/proyectos/@modal/default.tsx` (**crear**): `return null`.
  5. `src/app/(dashboard)/dashboard/proyectos/@modal/page.tsx` (**crear**): `return null` (cierra el modal en soft navigation de vuelta a `/dashboard/proyectos`).
  6. `src/app/(dashboard)/dashboard/proyectos/@modal/carga/page.tsx` (**crear**): `return null` (**crítico:** evita colisión con la ruta hermana estática `/dashboard/proyectos/carga`).
  7. `src/app/(dashboard)/dashboard/proyectos/@modal/[...catchAll]/page.tsx` (**crear**): `return null` (cierra el modal en cualquier otra soft navigation dentro del layout).
  8. `src/app/(dashboard)/dashboard/proyectos/@modal/not-found.tsx` (**crear**): mensaje limpio dentro de un modal cerrable si un proyecto no existe o no hay permisos.
  9. `src/app/(dashboard)/dashboard/proyectos/@modal/(.)[id]/page.tsx` (**crear**): **`export const dynamic = 'force-dynamic';`**, valida `if (id === 'carga') return null`, ejecuta `requireModule('proyectos')`, filtro `ADMIN | BECARIO` y `requireProjectRole`, y renderiza `<ModalRutaProyecto proyectoId={id}><ProyectoDetalleView id={id} usuario={usuario} acceso={acceso} modoModal /></ModalRutaProyecto>`.
  10. `src/app/(dashboard)/dashboard/proyectos/[id]/page.tsx` (**modificar**): delegar en `<ProyectoDetalleView />` (`modoModal={false}`).
  11. `src/app/(dashboard)/dashboard/proyectos/page.tsx` (**modificar**): envolver toda la tarjeta `<article>` en `<Link href={/dashboard/proyectos/${p.id}} prefetch={false} aria-label={`Abrir proyecto ${p.nombre} (${ETIQUETA_ESTADO_PROYECTO[p.estado]}, ${p.progresoOficial}%)`} className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A3161A]">`. **`prefetch={false}` es obligatorio** para evitar invocaciones masivas de Server Component/Neon por cada tarjeta visible. Sin elementos interactivos anidados dentro del `<Link>`.

### 8.6. Alternativas Evaluadas

- **Multi-orden:** se descartó `@tanstack/react-table` (añade dependencia innecesaria cuando ya existe `FiltroColumnaExcel.tsx`) y `Shift+clic` oculto (poco descubrible frente a clics normales + badges numéricos `1`, `2`).
- **Proyectos:** se descartó duplicar la vista en un Client Modal + API REST por riesgo de regresión de RBAC en 670 líneas de Server Actions ya probadas.
- **CRM `Ver ficha`:** se descartó Intercepting Route en CRM porque `TablaCrmBecarios` mantiene filtros/multi-orden complejos en cliente y `Gestionar` ya usa `<dialog>` nativo.
- **CSS `PestañasProyecto`:** se descartó `scrollbar-none` porque oculta el indicador horizontal en móvil sin eliminar el overflow vertical real de `1px`.
- **Migraciones Vercel + Neon (sin AWS/EC2):** se documenta ejecución manual previa al deploy (`DIRECT_URL` + `prisma migrate status` + `npm run db:deploy`). *Mejora futura opcional:* adaptar un workflow de GitHub Actions que corra `prisma migrate deploy` solo contra el secreto `DIRECT_URL` de Neon al hacer push a `main`.

### 8.7. Gobernanza (`AGENTS.md` §4)

Al aprobarse e implementarse la Fase 6, los cambios de comportamiento quedan documentados aquí (`docs/SDD.md`), en `docs/ROADMAP.md`, `docs/PRD.md` y `CONTEXT.md`. No dejar archivos temporales `.md` de draft o reportes de revisión dentro del repositorio.

---

## 9. Rediseño de Disciplina: Bug 6 Llamados → 3 Actas, Retiro de Plantillas, Actas PDF en R2 y Vistas Excel *(Fase 7 — `F7.1–F7.3` implementadas en `6a84089`/`9fd89ff`; pendiente `F7.4` en Neon)*

Diseño técnico consolidado tras **2 iteraciones `/egm-review-loop`** (`egm-design`, `egm-codebase-details`, `egm-implementation-readiness`) y validado por el usuario. Requerimientos funcionales en [PRD.md](PRD.md) §2.10; fases incrementales en [ROADMAP.md](ROADMAP.md) Fase 7.

### 9.1. Diagnóstico y Resolución del Bug #1 (6 Llamados → 3 Actas)

- **Causas raíz verificadas:**
  1. En `reconciliarActasEnTx` (`src/modules/disciplina/actions.ts:65-96`), las actas legacy `FIRMADA` (previas a migración #13) tienen `fechaGeneracion = null` y 0 filas en `ActaLlamado`; sus 3 llamados seguían contándose como `libres` mientras `pendientes` excluía el acta `FIRMADA`, disparando un borrador extra (1 `FIRMADA` + 2 `PENDIENTE` = 3 actas para 6 llamados).
  2. `disciplina/page.tsx` entregaba todas las actas (incluidas `ANULADA`, revocadas y borradores sin emitir) a `PanelDisciplinaBecario.tsx` (L266–268) y `PanelDisciplinaAdmin.tsx` (L1074) sin separación ni filtro por defecto.
  3. Los borradores excedentes preexistentes en Neon requieren saneamiento SQL idempotente.
- **Módulo puro `src/modules/disciplina/reglas.ts` (sin `'use server'`, exigido por Next.js 15):**
  - `WHERE_ACTA_EMITIDA_ACTIVA`: `{ estado: { not: 'ANULADA' }, revocadaEn: null, OR: [{ estado: 'FIRMADA' }, { emitidaEn: { not: null }, archivoStorageKey: { not: null } }] }`.
  - `calcularVersionActa(acta)`: hash SHA-256 truncado (24 hex) de `${acta.archivoStorageKey}:${acta.actualizadoEn.toISOString()}` (token opaco anti-TOCTOU sin exponer `archivoStorageKey`).
  - `asegurarExtensionPdf(nombre, fallbackBase, maxLen = 120)`: sanitiza, elimina `.pdf` duplicado y garantiza extensión única `.pdf`.
- **Partición disjunta en `reconciliarActasEnTx`:**
  - Toda acta `FIRMADA` no revocada con filas en `ActaLlamado` (`v12` o `v13`) descuenta y protege sus llamados vía `WHERE_ACTA_EMITIDA_ACTIVA`.
  - Toda acta `FIRMADA` no revocada con `0` filas en `ActaLlamado` (`a.estado === 'FIRMADA' && !a.revocadaEn && (a._count?.llamadosVinculados ?? 0) === 0`) descuenta `3` vía `cupoLegacy`.
  - Borradores puros: `!a.emitidaEn && !a.archivoStorageKey && !a.revocadaEn && a.estado !== 'FIRMADA'`.
  - `requeridos = Math.floor(Math.max(0, libres - actasLegacyFirmadas.length * 3) / 3)`. Reconcilia únicamente borradores puros (anula excedente en `numeroCiclo DESC` con `visibleBecario: false`; reactiva anulados en `numeroCiclo ASC` antes de crear nuevos con `@default(false)`).

### 9.2. Modelo de Datos, Migración #14 (`CURRENT_SCHEMA_VERSION = 'v13-actas-pdf-r2'`) y Cuota R2

> [!IMPORTANT]
> **Regla Prisma 6 obligatoria:** `prisma/migrations/20261228000100_actas_pdf_r2/migration.sql` **NO** debe contener `DROP INDEX "AsignacionDependencia_becario_activa_key"`.

- **`prisma/schema.prisma`:**
  - Eliminar modelo `PlantillaActa`. Conservar `ActaLlamado` (`onDelete: Cascade`).
  - En `ActaCompromiso`: retirar `plantillaId`, `plantilla`, `textoResueltoSnapshot`, `nombreSnapshot`, `llamadosSnapshot`; añadir `visibleBecario Boolean @default(false)`, `archivoNombre String?`, `archivoMime String?`, `archivoTamano Int?`, `archivoStorageKey String?`, `firmadaEn DateTime?`, `firmadaPorId String?` e índice `@@index([becarioId, estado, revocadaEn])`.
- **Migración #14 forward-only (`prisma/migrations/20261228000100_actas_pdf_r2/migration.sql`):**
  1. `DROP CONSTRAINT IF EXISTS "ActaCompromiso_plantillaId_fkey"`, `DROP COLUMN IF EXISTS` de las 4 columnas de plantilla/snapshot y `DROP TABLE IF EXISTS "PlantillaActa"`.
  2. `ADD COLUMN` de las 7 columnas nuevas + `CREATE INDEX "ActaCompromiso_becarioId_estado_revocadaEn_idx"`.
  3. **Limpieza de actas `v12` `PENDIENTE` sin PDF:** `DELETE FROM "ActaLlamado"` y `UPDATE "ActaCompromiso"` (reseteando `emitidaEn`, `fechaGeneracion`, `emitidaPorId`, `visibleBecario = false`, `actualizadoEn = CURRENT_TIMESTAMP`) donde `estado = 'PENDIENTE' AND ("emitidaEn" IS NOT NULL OR "fechaGeneracion" IS NOT NULL) AND "archivoStorageKey" IS NULL AND "revocadaEn" IS NULL`.
  4. **Backfill `FIRMADA`:** `UPDATE "ActaCompromiso" SET "visibleBecario" = true, "firmadaEn" = COALESCE("firmadaEn", "actualizadoEn"), "actualizadoEn" = CURRENT_TIMESTAMP WHERE "estado" = 'FIRMADA' AND "revocadaEn" IS NULL`.
  5. **Saneamiento CTE del Bug #1:** calcula `llamados_libres` (excluyendo vínculos a `estado <> 'ANULADA' AND revocadaEn IS NULL AND (estado = 'FIRMADA' OR (emitidaEn IS NOT NULL AND archivoStorageKey IS NOT NULL))`), `legacy_firmadas` (`estado = 'FIRMADA' AND revocadaEn IS NULL AND NOT EXISTS (ActaLlamado)`), y `borradores_rank` (`ROW_NUMBER() OVER (PARTITION BY "becarioId", "periodoId" ORDER BY "numeroCiclo" ASC, "creadoEn" ASC, "id" ASC)` vs `GREATEST(0, FLOOR((COALESCE(ll.libres, 0) - COALESCE(lf.total_legacy, 0) * 3) / 3.0))`), anulando `rn > requeridos` con `estado = 'ANULADA'`, `visibleBecario = false`, `motivoAnulacion = 'Ajuste automático de consistencia (3 llamados vigentes = 1 acta).'`, `anuladaEn = CURRENT_TIMESTAMP` y `actualizadoEn = CURRENT_TIMESTAMP`.
- **Cuota R2 compartida (`src/lib/r2-quota.ts`) y `eliminarBecario`:**
  - `Excusa` + `ActaCompromiso` comparten la partición de **2 GB** (`MAX_BYTES_EXCUSAS` / alias `MAX_BYTES_DISCIPLINA`, `ParticionCuota = 'EXCUSA' | 'ACTA' | 'PROYECTO'`, lock `(7001, 1)`), manteniendo **7.5 GB** intactos para `PROYECTO` (9.5 GB totales).
  - Helper `obtenerUsoDisciplinaR2(client)` defensivo (`agg?._sum?.soporteTamano ?? 0` + `agg?._sum?.archivoTamano ?? 0`), reutilizado en `reservarCuotaR2` y en los pre-chequeos de `radicarExcusa` y `emitirActaCompromiso`. El mensaje de error conserva la subcadena `'límite de almacenamiento'`.
  - **Orden obligatorio de locks (anti-deadlock):** siempre `bloquearActas` → `reservarCuotaR2`, nunca inverso.
  - En `eliminarBecario` (`src/modules/crm/actions.ts`): consultar `excusas.soporteStorageKey` y `actas.archivoStorageKey` (defensivo `(becario.actas ?? [])`) **dentro** de `db.$transaction` antes de `tx.becario.delete` y borrar en R2 tras el `COMMIT`.

### 9.3. Máquina de Estados, Server Actions y `GET /api/disciplina/actas/[id]/pdf`

| Sub-estado | `estado` | `emitidaEn` | `archivoStorageKey` | `visibleBecario` | `revocadaEn` | Visible Becario |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **Borrador sin PDF** | `PENDIENTE` | `null` | `null` | `false` | `null` | No |
| **Emitida oculta** | `PENDIENTE` | `!= null` | `!= null` | `false` | `null` | No |
| **Emitida visible** | `PENDIENTE` | `!= null` | `!= null` | `true` | `null` | **Sí** (ver PDF + firmar) |
| **Firmada (con PDF)** | `FIRMADA` | `!= null` | `!= null` | `true` / `false` | `null` | Sí (si `visibleBecario`) |
| **Firmada sin PDF (legacy / v12)** | `FIRMADA` | `null` o `!= null` | `null` | `true` / `false` | `null` | Sí (si `visibleBecario`, sin PDF) |
| **Auto-anulada (borrador)** | `ANULADA` | `null` | `null` | `false` | `null` | No |
| **Revocada (terminal)** | `ANULADA` | conserva | conserva | `false` | `!= null` | No |

- **Server Actions (`src/modules/disciplina/actions.ts`, todas las mutaciones de actas serializadas bajo `bloquearActas`):**
  - `emitirActaCompromiso(formData: FormData)` *(solo `ADMIN`, `{ timeout: 20_000 }`)*: valida `actaId`, fecha estricta `/^\d{4}-\d{2}-\d{2}$/` + `parseFechaBogota`, exactamente **3 `llamadoIds` distintos**, `visibleBecario` y `archivo` (`File` obligatorio si `!actaPre.archivoStorageKey`; opcional al editar acta emitida oculta). Pre-valida `estado === 'PENDIENTE'`, `!revocadaEn`, **`!visibleBecario`** (anti-TOCTOU) y los 3 llamados **antes** de subir a R2; valida `r2Configurado()`, `<= 3 MB`, `application/pdf` + magic bytes `%PDF-`, y delta neto `Math.max(0, archivo.size - (acta.archivoTamano ?? 0))`. Captura `subirObjetoR2` devolviendo `{ ok: false, mensaje }`; dentro de `tx`, toda validación fallida lanza `EmisionActaError` (clase privada) para garantizar `if (nuevaKey) await eliminarObjetoR2(nuevaKey)` en `catch`. Tras `COMMIT`, elimina `anteriorKey` (best-effort) y revalida `/dashboard/disciplina` y `/dashboard/crm`.
  - `cambiarVisibilidadActa(actaId, visible)` *(solo `ADMIN`)*: bloquea `visible = true` si `archivoStorageKey === null && estado !== 'FIRMADA'`; permite ocultar/mostrar actas emitidas y `FIRMADA` sin PDF.
  - `firmarActaBecario(actaId, aceptacion, versionDocumento)` *(solo `BECARIO`)*: exige `aceptacion === true`, ownership, `estado === 'PENDIENTE'`, `emitidaEn !== null`, `archivoStorageKey !== null`, `visibleBecario === true`, `revocadaEn === null`, `periodo.visibleBecario === true` y `calcularVersionActa(actaActual) === versionDocumento` (anti-TOCTOU); guarda `estado = 'FIRMADA'`, `firmadaEn`, `firmadaPorId` y revalida `/dashboard/disciplina` y `/dashboard/crm`.
  - `marcarActaFirmada(actaId, observaciones?)` *(solo `ADMIN`)*: rechaza `observaciones > 1000` chars; exige `estado === 'PENDIENTE'`, `emitidaEn != null`, `archivoStorageKey != null`, `revocadaEn == null`; guarda `firmadaEn`, `firmadaPorId` y conserva `visibleBecario`.
  - `revocarActaCompromiso(actaId, motivo, recrearBorrador = false)` *(solo `ADMIN`)*: permite revocar `revocadaEn == null` donde `estado = 'FIRMADA'` o (`estado = 'PENDIENTE' && emitidaEn != null && archivoStorageKey != null`); fija `estado = 'ANULADA'`, `visibleBecario = false`, conserva PDF en R2.
  - `comprobarLlamadosLibres`: usa `WHERE_ACTA_EMITIDA_ACTIVA`.
  - Eliminar `guardarPlantillaActa`, `prepararActaCompromiso`, `plantillas.ts`, `acta-pdf.ts`, `acta-config.ts`, `/api/disciplina/actas/preview`, `src/assets/*`, `pdf-lib`, `@pdf-lib/fontkit`, `outputFileTracingIncludes` en `next.config.ts` (conservando `serverExternalPackages: ['pdf-parse']`), `ACTA_FIRMA_R2_KEY` en `.env.example` y regla de firma en `.gitignore`.
- **`GET /api/disciplina/actas/[id]/pdf` (`runtime = 'nodejs'`):** `requireApiUser(['ADMIN', 'BECARIO'])`; `403` para `BECARIO` si no es dueño, `!periodo.visibleBecario`, `!visibleBecario`, `revocadaEn != null`, `estado === 'ANULADA'` o `!archivoStorageKey`; `409` para `ADMIN` sin PDF; `502` ante fallo R2; literal `'Content-Type': 'application/pdf'`, `'Content-Security-Policy': "frame-ancestors 'none'"`, `CABECERAS_DESCARGA_PRIVADA`, nombre vía `asegurarExtensionPdf`, e `inline` solo cuando `?modo=ver` (de lo contrario `attachment`).

### 9.4. Consultas Compartidas, Vistas Excel y CRM

- **`src/modules/disciplina/queries.ts` (sin `'use server'`):**
  - `calcularNumerosAparicion(becarioIds)`: consulta `actaCompromiso` con `becarioId: { in: becarioIds }, estado: { not: 'ANULADA' }, revocadaEn: null` y ordena inmutablemente por `creadoEn ASC, numeroCiclo ASC, id ASC` (reutilizado en Admin, Excel y Becario).
  - Lookup `db.student.findMany({ where: { id: { in: docs } }, select: { id: true, promo: true, correo: true } })`: `promocion = becario.promocion ?? est?.promo ?? '—'`, `correo = becario.usuario.email ?? est?.correo ?? '—'`.
  - `obtenerActasAdmin(periodoId, { incluirAnuladas = false })` y `obtenerLlamadosAdmin(periodoId, { incluirAnulados = false })` (`disciplina/page.tsx` los invoca con `true` para contadores y toggles cliente; `/api/disciplina/exportar` usa el parámetro `?incluirAnulados`, default `false`).
  - `obtenerActasBecario(becarioId, periodoId)`: filtra `visibleBecario: true, revocadaEn: null, estado: { not: 'ANULADA' }`, incluye `llamados` vinculados y `versionDocumento`.
- **Exportación Excel (`src/modules/disciplina/exportar.ts` + `GET /api/disciplina/exportar`, `runtime = 'nodejs'`):**
  - `requireApiUser(['ADMIN'])`, `tipo: z.enum(['actas', 'llamados'])` (`400` si inválido), `periodoParam = params.get('periodo')?.trim() || undefined` validado estrictamente contra `obtenerPeriodosVisibles('ADMIN')` (`404` si el código no existe; sin fallback silencioso).
  - Hoja **`Actas`:** `N° Aparición` (entero o `''`), `Promoción`, `Documento` (texto), `Becario`, `Correo`, `Semestre` (entero o `''`), `Fecha` (`YYYY-MM-DD`), `Estado` (`Firmada` / `No firmada` / `Revocada` / `Anulada`).
  - Hoja **`Llamados`:** `Promoción`, `Documento` (texto), `Becario`, `Correo`, `Semestre` (entero o `''`), `Fecha` (`YYYY-MM-DD`), `Tipo de evento` (`Reunión` / `Apoyo Staff` / `Institucional / Manual`), `Motivo` (nombre de reunión/jornada o motivo).
  - Todas las celdas de texto sanitizadas con `textoExcelSeguro()` (`src/lib/excel-seguro.ts`) y cabeceras `CABECERAS_DESCARGA_PRIVADA` desde `@/lib/api-guards`.
- **UI (`PanelDisciplinaAdmin.tsx` y `PanelDisciplinaBecario.tsx`):**
  - Tablas estilo Excel con **paridad funcional completa con `TablaCrmBecarios.tsx`** (`Directiva OP-A`): buscador global en vivo, contador `Mostrando X de Y`, `FiltroColumnaExcel` en encabezados con autofiltros (checkboxes + búsqueda interna), multi-orden acumulable vía `src/lib/tabla-orden.ts` (`criteriosOrden = []` inicial, badges numéricos `1`, `2`, ..., `compararTextoONulo` enviando nulos/`'—'` al final), chips removibles de **Orden activo** y **Filtros activos**, botón **"Limpiar todo"**, toggles `"Mostrar anuladas/revocadas"` / `"Mostrar anulados"` apagados por defecto, botones `"Descargar Excel"`, modal de emisión con validación cliente `<= 3 MB` (evita `413` crudo de Vercel a 4.5 MB) + selector de 3 llamados incluyendo propios del acta en edición (`actaActivaId === null || actaActivaId === acta.id`), enlaces PDF con `rel="noopener noreferrer"` y modal `"Firmar acta"` en el portal del becario.
- **CRM (`src/modules/crm/actions.ts`):** añadir `firmadaEn: true` en `consultarHitosBecario` (L458–460, L475–479) y emitir hito `{ id: 'acta-firmada:' + a.id, tipo: 'ACTA', fecha: a.firmadaEn, titulo: 'Acta firmada', detalle: 'Ciclo ' + a.numeroCiclo }`.

### 9.5. Alternativas Evaluadas y Riesgos Clave

- **Alternativas descartadas:** guardar PDF en PostgreSQL `bytea` (infla Neon frente a R2 ya existente); crear 3.ª partición R2 fija (recorta cupo de Excusas); generar `.xlsx` en navegador (añade ~500 KB al bundle y rompe patrón de `/api/proyectos/exportar`); editar la migración #13 (rompe checksums en `_prisma_migrations`); añadir columna `tipoEvento` redundante en BD (riesgo de drift con `eventoId`/`jornadaStaffId`); relajar `X-Frame-Options: DENY` para `<iframe>` PDF; exportar constantes no-`async` desde `'use server'` (prohibido en Next.js 15).
- **Riesgos mitigados:** preservación de `"AsignacionDependencia_becario_activa_key"`, anti-TOCTOU (`versionDocumento` + bloqueo de edición en visible + `bloquearActas`), limpieza R2 ante rollback (`EmisionActaError`) y en `eliminarBecario` (lectura dentro de `tx`), límite 4.5 MB de Vercel (validación cliente 3 MB), CSP `frame-ancestors 'none'` en `?modo=ver`, y límite conocido de actas legacy `FIRMADA` sin `ActaLlamado` (aritmética protegida por `cupoLegacy` y revocabilidad habilitada).

---

## 10. Arquitectura Monorepo Web + Móvil, Extracción `service.ts`, API `/api/v1/*` y Contratos *(Fases 8–12 — Aprobada tras `/egm-brainstorm` + `/egm-review-loop`)*

Requerimientos funcionales y frontera Web-Only en [PRD.md](PRD.md) §2.11; roadmap sin solapamiento para `ACTOR 1` y `ACTOR 2` en [ROADMAP.md](ROADMAP.md) (Gate 0 y Fases 8–12).

### 10.1. Topología Monorepo, Fronteras y `Paso X.0` (Congelación de Contratos)

- **Monorepo único con `pnpm@9` workspaces** (sin Turborepo inicial; el repositorio vacío hermano `bektrack-mobile` se retira en Gate 0; se descarta crear un tercer proyecto backend en Vercel por doble cold start, salto HTTP extra y doble cuota):
  - `apps/web` (`@becatrack/web`): Next.js 15 App Router — único backend + web en Vercel + Neon + Cloudflare R2 (`outputFileTracingRoot: path.join(__dirname, '../..')`, `transpilePackages: ['@becatrack/contracts']`, Vercel `Root Directory = apps/web` + Ignored Build Step).
  - `apps/mobile` (`@becatrack/mobile`): Expo SDK 54 + Expo Router + React Native alineado a `react@19.1.0` (`metro.config.js` con `watchFolders` y `disableHierarchicalLookup: true`).
  - `packages/contracts` (`@becatrack/contracts`): única dependencia `zod@3.24.2`; **prohibido** importar `@prisma/client`, `node:*`, `react`, `next/*`, `expo*` o clases Tailwind (`eslint.boundaries.mjs` cableado en los 3 `eslint.config.mjs`). Validaciones de longitud en bytes usan `TextEncoder` (nunca `Buffer.byteLength`).
- **Patrón obligatorio `service.ts` + adaptadores delgados:**
  - La lógica de negocio, transacciones y advisory locks se extraen incrementalmente a `apps/web/src/modules/<dominio>/service.ts` (o `queries.ts`), sin `'use server'`, `FormData`, `redirect()`, `auth()` ni `revalidatePath()`.
  - Tipos base en `apps/web/src/lib/service-result.ts`: `ActorContext` y `ServiceResult<T>`.
  - `actions.ts` web y Route Handlers `/api/v1/**` actúan como adaptadores delgados sobre el mismo `service.ts` sin reescribir la UI web.
  - **Integridad de dominio:** `cerrarJornadaStaffService` y `cerrarAsistenciaYEmitirLlamadosService` se extraen en `src/modules/disciplina/service.ts` (preservando `reconciliarActasEnTx` y `bloquearActas`).
- **Regla anti-deadlock entre actores:** cada fase (F8–F11) ejecuta un micro-paso secuencial **`Paso X.0`** donde `ACTOR 2` congela y mergea `packages/contracts/**` en `main` antes de abrir las ramas paralelas de `ACTOR 1` y `ACTOR 2`.
- **Estado tras `Paso 8.0a`, `G0.3`, `F8.7` y Fases 9–12:** el monorepo `pnpm@9` ya está estructurado en `apps/web/`, `apps/mobile/` y `packages/contracts/` con `pnpm-lock.yaml` generado, `eslint.boundaries.mjs`, manifiestos completos y `.github/workflows/ci.yml` actualizado (`[dev, main]`, `pnpm@9`, jobs `prisma-guard`/`contracts`/`web`/`mobile`). El bridge temporal `contracts-bridge.ts` fue eliminado, todos los consumidores de `apps/web` y `apps/web/src/lib/permissions.ts` importan/re-exportan directamente desde `@becatrack/contracts`, `packages/contracts/src/auth.ts` valida `SemverLikeSchema` y `.max(512)`, `apps/mobile` alinea tipos (`PushDevice`, `{ ok: true; desactivados: number }`), fallback `'1.0.0'` y orden de desregistro push en `cambiar-clave.tsx`, y los **77** endpoints autenticados/condicionales de los **78** `/api/v1/*` registran `setActor(...)` (el endpoint público `GET /api/v1/meta/client-policy` permanece intencionalmente sin `setActor`). Pendiente: cerrar `Fase 12.5` (ajustes pre-release de §10.6), `Gate 0` (`G0.1`/`G0.2`/`G0.4`), verificación monorepo y cutover Vercel (`Root Directory = apps/web`).

### 10.2. Esquema Prisma de Migración #16 (`CURRENT_SCHEMA_VERSION = 'v14-mobile-auth-push'`)

> [!IMPORTANT]
> **Guard CI Prisma 6:** ninguna migración puede contener `DROP INDEX` sobre `"AsignacionDependencia_becario_activa_key"`, `"ProyectoMiembro"` ni `"Usuario_admin_activo"`.

- **4 enums nuevos (12 → 16 enums totales verificados en `apps/web/tests/contracts-parity.test.ts`):** `ProveedorPush` (`EXPO | FCM`), `PlataformaMovil` (`ANDROID | IOS`), `EstadoUploadIntent` (`PENDIENTE | CONFIRMADO | EXPIRADO | CANCELADO`), `ParticionCuotaR2` (`DISCIPLINA | PROYECTO`).
- **Modificación en `Usuario`:** añadir `tokenVersion Int @default(1)`. **`Usuario.expoPushToken String?` se conserva temporalmente en `apps/web/prisma/schema.prisma` aunque Ola 2 ya migró todos los envíos a `notificarUsuariosPush` (`0` referencias en `apps/web/src/`):** **no eliminar la columna antes de aplicar la migración #16 en Neon (`Gate 0` `G0.1`)**, porque su SQL (`20261229000100_mobile_auth_push_ratelimit/migration.sql`) lee `"Usuario"."expoPushToken"` para el backfill hacia `"DispositivoPush"`; retirarla en una migración #17 posterior. En `apps/web/src/lib/db.ts` L24, se asigna `globalForPrisma.prisma = db` también en producción bajo el guard `CURRENT_SCHEMA_VERSION`.
- **4 modelos nuevos (todos con `onDelete: Cascade` hacia `Usuario` para preservar `eliminarBecario`/`eliminarPerfil`):**
  - `SesionMovil(id, usuarioId, familiaId, tokenHash @unique, dispositivoNombre?, plataforma?, appVersion?, expiraEn, rotadoEn?, revocadoEn?, reemplazadoPorId?, ultimoUsoEn, creadoEn)`.
  - `DispositivoPush(id, usuarioId, token @unique, proveedor @default(EXPO), plataforma? /* nullable para backfill desde Usuario.expoPushToken */, deviceId?, appVersion?, activo @default(true), ultimoUsoEn, creadoEn)`.
  - `IntentoLogin(clave @id, fallos @default(0), ventanaInicio, bloqueadoHasta?, actualizadoEn)` — reemplaza el `Map` en memoria de `limite-intentos.ts` (firmas `async` y `await` en `src/lib/acceso.ts`). `BLOQUEO_MS` (15 min) actúa como ventana de fallos y duración de bloqueo; `registrarFallo` corre en `$transaction` con manejo de `P2025`.
  - `UploadIntentR2(id, usuarioId, particion, storageKeyStaging @unique, storageKeyFinal, mimeEsperado, tamanoEsperado, estado @default(PENDIENTE), expiraEn, creadoEn)`.

### 10.3. Estándar `/api/v1/*`, Seguridad, R2 Prefirmado, Push y Tiempo Real

- **Auth, secretos y revocación:** Access JWT HS256 de **15 min** (`MOBILE_JWT_SECRET`) + Refresh Token opaco de **30 días** (hash SHA-256 en `SesionMovil`, rotación obligatoria con revocación de `familiaId` ante reutilización). **Política de secretos:** en producción (`NODE_ENV`/`VERCEL_ENV === 'production'`) `MOBILE_JWT_SECRET` y `QR_SIGNING_SECRET` se exigen con `>= 32` caracteres (*fail-fast*; fallback temporal a `AUTH_SECRET` solo en desarrollo/test o con `ALLOW_AUTH_SECRET_FALLBACK=true`; `secretoLegacy()` solo usa `AUTH_SECRET`). `requireApiActor` (`src/lib/api-guards.ts`, preservando `requireApiUser` y `CABECERAS_DESCARGA_PRIVADA` como wrappers retrocompatibles) valida `claims.tv === estado.tokenVersion` en `origenAuth === 'bearer'` (exigiendo entero `>= 1` sin default a `1`; las cookies Auth.js aún no portan `tv`), además de `activo` y `debeCambiarClave` vía `estado-usuario.ts`.
  - **Cobertura de revocación:** `cuenta` (`cambiarClaveService`), `dependencias` (`cambiarClave` incl. masivo `null` y `alternarActiva` al desactivar) y `crm` (`editarBecario` con `nuevaClave` y `cambiarEstadoBecario` al desactivar) ya incrementan `tokenVersion`, revocan `SesionMovil` y usan `utf8ByteLength` (`TextEncoder`, mínimo `8`).
- **`debeCambiarClave`, `logout` y CSRF:** bloqueo duro `403 PASSWORD_CHANGE_REQUIRED` en `/api/v1/*` salvo `GET /api/v1/auth/me`, `POST /api/v1/auth/{refresh,logout}`, `POST /api/v1/cuenta/password` y `DELETE /api/v1/push/dispositivos`. En `POST /api/v1/auth/logout`, si el Access JWT expiró o falta pero se recibe un `refreshToken` válido y no revocado, resolver `usuarioId` desde `SesionMovil` para revocar toda su `familiaId` y desactivar `pushToken` del mismo dueño en una sola transacción (nunca desactivar por `pushToken` sin prueba de propiedad); devolver `400 VALIDATION_ERROR` ante cuerpos JSON no vacíos malformados. En mutaciones por cookie se exige `Sec-Fetch-Site === 'same-origin'` u `Origin` coincidente con `AUTH_URL`, `request.url` o `VERCEL_URL` (confiar en `x-forwarded-host` únicamente cuando `process.env.VERCEL === '1'`). `LoginRequestSchema` usa `z.string().trim().min(1)` (sin `.email()`) para aceptar `'admin'`.
- **Sobre canónico, versión mínima y observabilidad (`src/lib/api-v1.ts`):** `{ data, meta? }` / `{ error: { code, message, fieldErrors?, requestId } }` con `X-Request-Id`, catálogo cerrado `ErrorCode` (`VALIDATION_ERROR`, `UNAUTHORIZED`, `FORBIDDEN`, `PASSWORD_CHANGE_REQUIRED`, `NOT_FOUND`, `CONFLICT`, `APP_UPDATE_REQUIRED`, `RATE_LIMITED`, `QUOTA_EXCEEDED`, `SERVICE_UNAVAILABLE`, `INTERNAL_ERROR`), mapeo Prisma (`P2024 → 503`, `P2002 → 409`, `P2003 → 400`, `P2025 → 404`) y paginación `?page=1&pageSize=25` (`<= 100`; responder `400` en parámetros inválidos en vez de fallback silencioso).
  - **Logs JSON (`logger.ts`):** `handleApiV1` emite un log `api_v1_request` por petición (`requestId`, `route`, `method`, `status`, `durationMs`, y `userId`/`rol` cuando el handler invoca `setActor`), preserva `prismaCode` en `api_v1_prisma_error`, incluye `stack` truncado en `level === 'error'` y redacta `clave` junto a `password|secret|token|authorization|cookie`. En `POST /api/v1/auth/logout`, cuando se revoca únicamente por `refreshToken` sin Bearer JWT, se registra `setActor({ id: ownerUsuarioId, rol: 'UNKNOWN' })`.
  - **Chequeo `426 APP_UPDATE_REQUIRED` y `503` mantenimiento:** exime `GET /api/v1/health`, `GET /api/v1/meta/client-policy` y llamadas sin header `X-App-Version`. Un `X-App-Version` malformado responde `400 VALIDATION_ERROR` (sin *fail-open*); si `MOBILE_MAINTENANCE_MODE="true"`, `evaluarVersionApp()` devuelve `'maintenance'` (`503 SERVICE_UNAVAILABLE` con `MOBILE_NOTICE`); si `appVersion < minAppVersion` o (`MOBILE_FORCE_UPDATE="true"` y `appVersion < latestAppVersion`), responde `426 APP_UPDATE_REQUIRED`. `LoginRequestSchema`/`RefreshRequestSchema` validan `appVersion` con `SemverLikeSchema`, y `obtenerPoliticaCliente()` valida contra `ClientPolicySchema`.
  - **`GET /api/v1/health`:** exento de `426`; ejecuta `SELECT 1` con timeout de `3 s`, solo invoca `requireApiActor(..., { rolesPermitidos: ['ADMIN'], permitirCambioClave: true })` y `setActor` condicionalmente cuando llegan credenciales (`Authorization`/`Cookie`), loguea fallos de BD/R2 y expone telemetría `r2` (`obtenerUsoDisciplinaR2` + `obtenerUsoProyectosR2`, 2 consultas `aggregate` en Neon solo para `ADMIN` autenticado).
  - *Excepciones de formato:* `POST /api/v1/realtime/pusher/auth` (`application/x-www-form-urlencoded` → `{ auth }` crudo, compartiendo `autorizarCanalEventoPusher` con `/api/pusher/autorizar`) y `GET /api/v1/exportar/{proyectos,disciplina,eventos/[id]}` (binario `.xlsx`; `proyectos` autoriza `['ADMIN', 'BECARIO']`).
- **R2 con 0 egress Vercel:** descargas vía `POST /api/v1/archivos/[tipo]/[id]/url-descarga` → URL prefirmada SigV4 de **60 s**. Subidas móviles (≤ 3 MB tras compresión HEIC→JPEG ≤ 1600 px) en 2 pasos: `upload-intent` (crea `UploadIntentR2` `PENDIENTE` contado en `r2-quota.ts`, entrega PUT prefirmado en `staging/` con TTL por defecto **300 s** firmando `content-type`) → `PUT` directo a R2 → `upload-commit` (`headObjetoR2` + `leerCabeceraBytesR2(key, 16)` + `verificarMagicBytes` + `copiarObjetoR2` moviendo fuera de `staging/` hacia prefijo definitivo `excusas/`|`actas/`|`proyectos/`, o marca `CANCELADO` liberando cuota). Regla lifecycle R2 de **24 h** limpia únicamente `staging/`. En actas se respeta `bloquearActas` → `reservarCuotaR2` y el delta neto de reemplazo.
- **Push FCM v1/APNs y `after()`:** `expo-notifications` (FCM v1 Android / APNs iOS vía EAS; Expo Go omite registro remoto y se prueba en **EAS Development Build**). En backend, `PushTransport` (`push-transport.ts`) usa `EXPO_ACCESS_TOKEN`, desactiva tokens `DeviceNotRegistered`, no suma `enviados` cuando la respuesta `200 OK` carece de arreglo `data`, y `POST /api/v1/push/dispositivos` rechaza `proveedor !== 'EXPO'` hasta implementar transporte FCM nativo. Tanto `emitirEventoPusher` (`procesar-escaneo.ts`) como push de negocio (`horas/service.ts` y `solicitudes-staff/service.ts`, ya migrados a `notificarUsuariosPush`/`DispositivoPush` en `F10.1`) se ejecutan mediante `ejecutarPostRespuesta(fn)` (`apps/web/src/lib/post-response.ts`, envolviendo `after()` de `next/server` con fallback seguro en Vitest). *(Ver ajuste obligatorio de payloads push ↔ `deep-links.ts` en §10.6 `D12.1`.)*
- **Pusher acotado (< 100 conexiones) y lote QR con `nbf`:** Pusher en móvil solo se conecta en la pantalla enfocada de asistencia en vivo de `ADMIN` (`useIsFocused() && AppState === 'active'`); el resto usa Push-to-Invalidate + refetch en foco. `asistencia/token.ts` adopta formato v2 `${becarioId}.${nbfMs}.${expMs}.${hmac}` (`QR_SIGNING_SECRET`, tolerancia `5 s` sobre `nbfMs`, fallback legacy 3 partes + `AUTH_SECRET` hasta fecha de retiro) y `GET /api/v1/asistencia/qr-lote` emite 8 tokens escalonados (`30 s` paso, `60 s` vigencia) + `serverEpochMs`. **Contrato de error obligatorio:** `procesarEscaneoQr` (`src/modules/asistencia/procesar-escaneo.ts`) debe manejar explícitamente `motivo: 'no_vigente'`.

### 10.4. Retiro de `/api/mobile/*`, PWA Instalable en `apps/web` y Dependencias Móviles Fijadas

- Las 5 rutas legacy `src/app/api/mobile/**` se retiran en Fase 8 al activarse `/api/v1/*`.
- **PWA instalable (Fase 8 — `ACTOR 1`, ubicada en `apps/web/`, sin dependencias npm):** `apps/web/src/app/manifest.ts` (`MetadataRoute.Manifest`), `apps/web/public/icons/{icon-192,icon-512,icon-maskable-512}.png`, `apps/web/src/app/offline/page.tsx`, `apps/web/src/components/pwa/PwaRegister.tsx` (montado en `apps/web/src/app/layout.tsx`) y `apps/web/public/sw.js` con cabeceras `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store, must-revalidate` y `Service-Worker-Allowed: /` en `apps/web/next.config.ts`.
  - **Regla de seguridad del Service Worker:** estrictamente `network-only` para `/api/*`, `/dashboard/*` (HTML/RSC) y URLs externas/R2 (no interceptar `mode === 'navigate'` cross-origin con `event.respondWith` para preservar `Content-Disposition`/redirecciones en PDFs firmados). Nunca cachear datos autenticados ni PII en dispositivos compartidos. Solo precarga `/offline`, los 3 íconos PWA y `/logo-opcion-atlantico.png` (usar `caches.match('/offline')` y `caches.match(url.pathname)`).
- Dependencias cerradas de `apps/mobile`: `expo-router`, `StyleSheet` nativo (sin NativeWind), `@expo-google-fonts/red-hat-display`, `expo-font`, `@tanstack/react-query`, `expo-secure-store`, `expo-network`, `pusher-js`, `expo-notifications`, `expo-constants`, `expo-camera`, `react-native-qrcode-svg`, `react-native-svg`, `expo-image-manipulator`, `expo-document-picker`, `expo-file-system`, `expo-sharing`, `expo-web-browser`, `expo-haptics` y (opcional en builds nativos) `@sentry/react-native`.

### 10.5. Estado de Implementación por Olas (Fases 9–12)

- **Contratos compartidos (`packages/contracts/src/*`):** implementados los **20** módulos de contratos Zod puros (`enums`, `errors`, `common`, `permissions`, `auth`, `push`, `meta`, `asistencia`, `horas`, `staff`, `disciplina`, `proyectos`, `archivos`, `dependencias`, `crm`, `periodos`, `tareas`, `semaforo`, `metricas`, `horario`) y cubiertos en `packages/contracts/tests/contracts.test.ts`.
- **Servicios de dominio y API `/api/v1/*` (`apps/web/src/modules/*/service.ts` + `apps/web/src/app/api/v1/**`, 78 rutas):**
  - **Ola 1 (Fase 9):** `asistencia/service.ts`, `horas/service.ts`, `solicitudes-staff/service.ts`, `disciplina/service.ts`, `proyectos/service.ts`, `lib/archivos-privados.ts` y rutas `/api/v1/{becario/*,asistencia/*,eventos/*,calendario,disciplina/excusas/upload-*,disciplina/actas/[id]/firmar,proyectos/*,archivos/[tipo]/[id]/url-descarga}` (`tests/api-v1-ola1.test.ts`).
  - **Ola 2 (Fase 10):** `dependencias/service.ts` + ampliación de `horas`, `solicitudes-staff` y `disciplina` (cierre de jornada Staff y push vía `notificarUsuariosPush`), más rutas `/api/v1/{dependencia/inicio,horas/*,staff/*,dependencias/*}` (`tests/api-v1-ola2.test.ts`).
  - **Ola 3 (Fase 11):** `crm/service.ts`, `periodos/service.ts`, `tareas/service.ts`, `metricas/queries.ts`, `horario/queries.ts` (solo consulta; `horario/actions.ts` y `dependencias/importar.ts` permanecen Web-Only), `proyectos/exportar.ts`, `asistencia/exportar.ts`, reuso de `@becatrack/contracts` en `proyectos-etiquetas.ts`/`tareas/semaforo.ts` y rutas `/api/v1/{admin/inicio,eventos/[id]/cerrar-asistencia,disciplina/*,proyectos/*,crm/*,periodos/*,tareas/*,metricas,horario/disponibilidad,exportar/*}` (`tests/api-v1-ola3.test.ts`).
- **Cliente móvil Expo (`apps/mobile/`):**
  - Helpers nativos en `apps/mobile/src/lib/{api-client,auth-store,query-client,push-client,media-compress,r2-upload,pusher-client,deep-links,crash-reporting,share-export,dates}.ts` y componentes CUC en `apps/mobile/src/components/{icons,ui}.tsx`. *(Deuda técnica menor: `r2-upload.ts` y `share-export.ts` importan `expo-file-system/legacy` sobre Expo SDK 54 `~19.0.24`.)*
  - Navegación estricta por rol desde `app/_layout.tsx` y `app/(app)/_layout.tsx`: `(becario)` (Inicio con lote QR rotatorio de 8 tokens, Calendario, Apoyos Staff, Horas, Disciplina con carga 2-step R2 y firma digital, Proyectos y detalle), `(dependencia)` (Inicio, Registro de horas con atajo *Hoy*, Solicitudes Staff multijornada + valoración 1–5, Calendario de Staff) y `(admin)` (Inicio, Escáner QR nativo con `CameraView` + Pusher acotado a foco/`AppState`, Staff + detalle/cierre, Eventos + detalle, Horas, Disciplina, Proyectos con pestaña interna de carga `TabProy = 'PROYECTOS' | 'CARGA'` en `proyectos/index.tsx`, CRM + ficha, Dependencias, Periodos, Tareas semáforo, Métricas, Horario consulta Web-Only y directorio *Más*).
- **Compliance y publicación en tiendas (Fase 12):**
  - Páginas públicas `apps/web/src/app/{privacidad,soporte}/page.tsx` enlazadas desde el pie de `apps/web/src/app/page.tsx` y desde `apps/mobile/app/(app)/cuenta.tsx`.
  - Script manual `apps/web/prisma/seed-store-review.ts`, `GET /api/v1/health` (con telemetría R2 para `ADMIN`), `GET /api/v1/meta/client-policy`, configuración en `apps/mobile/app.json` y guía operativa integrada en **§10.7** *(ver correcciones pre-release obligatorias en §10.6)*.

### 10.6. Remediación Pre-Release de Auditoría Drift + Goldfish *(Fase 12.5 — Implementada en código)*

Los 10 hallazgos detectados en la auditoría (2026-12-28) quedaron implementados en código (checklist en [ROADMAP.md](ROADMAP.md) Fase 12.5; pendiente `pnpm install` + validación local del usuario y `Gate 0`):

1. **`D12.1` [Blocker — Resuelto] Contrato de deep-linking push (`horas` / `staff`):** añadido `PushNotificationDataSchema` en `packages/contracts/src/push.ts`, alineados `apps/web/src/modules/horas/service.ts` (`tipo: 'horas'`) y `apps/web/src/modules/solicitudes-staff/service.ts` (`tipo: 'staff', id: solicitudId`), y añadidos alias retrocompatibles (`registro_horas`, `apoyo_staff`, `solicitudId`) en `apps/mobile/src/lib/deep-links.ts`.
2. **`D12.2` [Blocker — Resuelto] Pipeline EAS Update (OTA):** añadido `expo-updates` (`~29.0.20`, versión SDK 54) en `apps/mobile/package.json` y `channel` (`development`/`preview`/`production`) en `apps/mobile/eas.json`.
3. **`D12.3` [Blocker — Resuelto] `apps/web/prisma/seed-store-review.ts`:** adoptada **Opción A** (rama Neon aislada, login `'admin'` preservando `"Usuario_admin_activo"`, activación automática de `'2026-2'` si no existe periodo activo y fixtures idempotentes `Evento`, `SolicitudStaff`, `RegistroHoras` y `Proyecto`).
1. **`D12.4` [Blocker — Resuelto] Permiso `CAMERA`:** acotados `NSCameraUsageDescription`/`cameraPermission` en `apps/mobile/app.json`, `apps/web/src/app/privacidad/page.tsx` y `docs/PRD.md` exclusivamente al escáner QR de asistencia (`ADMIN`).
5. **`D12.5` [Blocker — Resuelto] Límites serverless Vercel:** ampliado `apps/web/vercel.json` (rutas `eventos/[id]/exportar`, `asistencia/[id]/exportar` con `maxDuration: 15` y `horario/**/*.tsx` con `maxDuration: 60` + `export const maxDuration` en los archivos de ruta), ajustado `serverActions.bodySizeLimit: '4mb'` en `apps/web/next.config.ts` y topes de `4 MB` por solicitud en `apps/web/src/modules/horario/actions.ts`, con partición automática en lotes `<= 3.5 MB` en `PdfUploadPanel.tsx` y validación `<= 4 MB` en `CsvUploadPanel.tsx`. *(Co-ubicación Vercel `cle1` ↔ Neon `us-east-2` confirmada; el cutover `Root Directory = apps/web` permanece en el paso de despliegue del usuario.)*
6. **`D12.6` [Major — Resuelto] Flags operativos (`MOBILE_FORCE_UPDATE`, `MOBILE_MAINTENANCE_MODE`):** `evaluarVersionApp()` en `apps/web/src/lib/api-v1.ts` aplica `503 SERVICE_UNAVAILABLE` en mantenimiento y `426 APP_UPDATE_REQUIRED` contra `latestAppVersion` con `forceUpdate`; `apps/mobile/app/_layout.tsx` consulta `GET /api/v1/meta/client-policy` al arranque y muestra vista de mantenimiento con botón *Reintentar*.
7. **`D12.7` [Major — Resuelto] Desregistro push en teléfonos compartidos:** `apps/mobile/src/lib/push-client.ts` persiste y limpia el token en `SecureStore` (`loadStoredPushToken`/`unregisterCurrentPushDevice`), integrado en `cuenta.tsx` y `cambiar-clave.tsx`.
8. **`D12.8` [Major — Resuelto] Fail-fast `EXPO_PUBLIC_API_URL`:** `apps/mobile/src/lib/api-client.ts` rechaza la ausencia de `EXPO_PUBLIC_API_URL` o esquemas distintos de `https://` cuando `EXPO_PUBLIC_APP_ENV` es `preview` o `production`. *(Nota conocida: `tokenVersion` se valida en Bearer JWT; las cookies Auth.js web siguen revocándose al instante al desactivar la cuenta vía `estado-usuario.ts`.)*
9. **`D12.9` [Major — Resuelto] Cuota `UploadIntentR2`, retención de tablas y timeout R2:** `verificarYLimpiarUploadIntentsUsuario` (`apps/web/src/lib/r2-quota.ts`) limita a `<= 3` intents `PENDIENTE` vigentes por usuario (`429 RATE_LIMITED`) y limpia intents expirados en `disciplina/service.ts` y `proyectos/service.ts`; `limite-intentos.ts` y `mobile-auth.ts` incorporan limpieza oportunista de filas expiradas (`limpiarIntentosExpirados`, `limpiarSesionesMovilesExpiradas`); `uploadToPresignedR2` (`apps/mobile/src/lib/r2-upload.ts`) usa `FileSystem.createUploadTask` con timeout cancelable de `60 s`. *(La verificación CORS/PUT del bucket R2 permanece en `Gate 0` `G0.4`.)*
10. **`D12.10` [Major/Nit — Resuelto] Limpieza de dependencias, telemetría y residuos:** retirados los 8 paquetes sin uso de `apps/web/package.json` (`three`, `@react-three/fiber`, `@react-three/drei`, `gsap`, `@gsap/react`, `lenis`, `motion`, `@types/three`), cableado `captureMobileError` en `api-client.ts` y `r2-upload.ts`, y verificada la ausencia de los 3 archivos residuales (`apps/mobile/npm`, `next-env.d.ts` raíz, `tsconfig.tsbuildinfo` raíz). *(Pendiente migración futura de `expo-file-system/legacy` al API moderno de Expo FileSystem.)*

### 10.7. Operación y Publicación Móvil (EAS, Google Play y Apple App Store)

Manual operativo integrado en la documentación canónica para compilar, probar y publicar `apps/mobile` (`@becatrack/mobile`, Expo SDK 54) con **EAS Build**, **EAS Submit** y **EAS Update**, sincronizado con `apps/web` (Vercel + Neon + Cloudflare R2).

#### Identificadores y perfiles EAS

| Propiedad | Valor |
| :--- | :--- |
| **Nombre de app** | `BecaTrack` |
| **Slug / Owner EAS** | `bektrack` / `jugotoptea-a11ys-team` |
| **Project ID EAS** | `6b8a9076-fff9-4e70-9d21-44dad476ae33` |
| **Android Package / iOS Bundle ID** | `co.edu.cuc.becatrack` |
| **URL Scheme (deep links)** | `becatrack://` |
| **Política `runtimeVersion`** | `appVersion` (`apps/mobile/app.json`) |

Perfiles definidos en `apps/mobile/eas.json` (con `channel` alineado y `expo-updates` instalado en `apps/mobile/package.json`):
- `development` (`channel: "development"`): **EAS Development Build** (`.apk` interno con `expo-dev-client`, permite probar notificaciones push remotas FCM v1 / APNs y cámara QR).
- `preview` (`channel: "preview"`): **APK interno** de pruebas en campo para los 3 roles (`BECARIO`, `DEPENDENCIA`, `ADMIN`).
- `production` (`channel: "production"`): **`.aab` (Google Play)** y **`.ipa` (Apple App Store)** con `autoIncrement: true` en `appVersionSource: "remote"`.

#### Variables de entorno y secretos

- **En Vercel (`apps/web` — backend único):** `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `AUTH_URL`, `MOBILE_JWT_SECRET` (mínimo 32 chars), `QR_SIGNING_SECRET` (mínimo 32 chars), `EXPO_ACCESS_TOKEN`, `MOBILE_MIN_APP_VERSION="1.0.0"`, `MOBILE_LATEST_APP_VERSION="1.0.0"`, `MOBILE_FORCE_UPDATE="false"` *(si es `"true"`, `evaluarVersionApp()` exige `426` cuando `appVersion < MOBILE_LATEST_APP_VERSION`)*, `MOBILE_MAINTENANCE_MODE="false"` *(si es `"true"`, bloquea `/api/v1/*` con `503` dejando accesibles `/health` y `/meta/client-policy`)*, `MOBILE_NOTICE=""`, `MOBILE_STORE_URL_ANDROID`, `MOBILE_STORE_URL_IOS`, `R2_*` *(con regla lifecycle de **24 h únicamente sobre `staging/`** y verificación CORS/PUT)* y `PUSHER_*`.
- **En EAS Environments (`apps/mobile`, por entorno `development`, `preview`, `production`):**
  ```bash
  cd apps/mobile
  eas env:create --scope project --name EXPO_PUBLIC_API_URL --value "https://<TU_DOMINIO_VERCEL>" --environment production --visibility plaintext
  eas env:create --scope project --name EXPO_PUBLIC_PUSHER_KEY --value "<PUSHER_KEY>" --environment production --visibility plaintext
  eas env:create --scope project --name EXPO_PUBLIC_PUSHER_CLUSTER --value "us2" --environment production --visibility plaintext
  # Opcional si se enlaza @sentry/react-native en builds nativos (`captureMobileError` ya está cableado
  # en `api-client.ts` y `r2-upload.ts` sin exponer PII):
  # eas env:create --scope project --name EXPO_PUBLIC_SENTRY_DSN --value "<DSN>" --environment production --visibility plaintext
  ```
  - `apps/mobile/src/lib/api-client.ts` aplica validación **fail-fast**: en `preview` y `production` exige `EXPO_PUBLIC_API_URL` con esquema `https://` (sin fallback a `localhost:3000`).

#### Notificaciones push (FCM v1 y APNs)

1. **Android (FCM v1):** en Firebase Console crea/selecciona el proyecto para `co.edu.cuc.becatrack`, genera la cuenta de servicio JSON de FCM v1 y cárgala en `eas credentials` (o Expo Dashboard → Credentials → Android). *(Nota: para que `getExpoPushTokenAsync` inicialice Firebase en el cliente Android también se requiere `google-services.json` / `android.googleServicesFile` en el build nativo.)*
2. **iOS (APNs):** en Apple Developer Portal habilita *Push Notifications* para `co.edu.cuc.becatrack` y gestiona la clave `.p8` con `eas credentials`.
3. **Verificación real (fuera de Expo Go):** instala el build `development` o `preview` en dispositivo físico, inicia sesión, abre **Mi cuenta** y pulsa **Probar notificación push** (`POST /api/v1/push/prueba`). Cierra sesión y confirma que el dispositivo deja de recibir notificaciones para esa cuenta (`apps/mobile/src/lib/push-client.ts` persiste el token en `SecureStore` para garantizar el desregistro incluso tras reinicios en frío en teléfonos compartidos).

#### Comandos de compilación y envío

```bash
cd apps/mobile
npx eas-cli build --platform android --profile development   # APK dev client (push FCM v1 + cámara)
npx eas-cli build --platform android --profile preview       # APK interno 3 roles
npx eas-cli build --platform android --profile production    # Google Play .aab
npx eas-cli build --platform ios --profile production        # Apple App Store .ipa
npx eas-cli submit --platform android --profile production
npx eas-cli submit --platform ios --profile production
```

#### Cumplimiento de tiendas (Google Play & Apple App Store)

- **Páginas públicas obligatorias (desplegadas en `apps/web`):** `https://<TU_DOMINIO_VERCEL>/privacidad` y `https://<TU_DOMINIO_VERCEL>/soporte` (baja/gestión de cuentas, Apple Guideline 5.1.1(v)).
- **Cuentas demo de revisión (sin autorregistro público — Opción A sobre rama Neon aislada):**
  ```bash
  STORE_REVIEW_PASSWORD="<clave-segura-min-10-chars>" pnpm --filter @becatrack/web exec tsx --env-file=.env prisma/seed-store-review.ts
  ```
  - Crea cuentas con `debeCambiarClave: false`: `admin` (`ADMIN`, preserva `"Usuario_admin_activo"`), `review.becario@becatrack.cuc.edu.co` (`BECARIO`) y `review.dependencia@becatrack.cuc.edu.co` (`DEPENDENCIA`), activa `'2026-2'` si no hay periodo activo y siembra fixtures idempotentes (`Evento`, `SolicitudStaff`, `RegistroHoras`, `Proyecto`).
  - Notas de revisión: *"Cuenta institucional cerrada administrada por Directiva OP-A de la Universidad de la Costa (CUC); no existe autorregistro público"*.
- **Permisos declarados y justificación:**
  - `CAMERA` / `NSCameraUsageDescription`: exclusivamente para escanear códigos QR dinámicos de asistencia en reuniones institucionales (`Directiva OP-A`). Soportes documentales vía `expo-document-picker`.
  - Notificaciones push: avisos de horas sociales registradas y asignaciones Staff.
- **Data Safety / App Privacy:** sin venta de datos, sin tracking publicitario entre apps, transmisión HTTPS/TLS y revocación inmediata de sesiones móviles Bearer/Refresh mediante `tokenVersion` + `SesionMovil` *(en web, las cookies Auth.js de 8 h se bloquean al instante al desactivar la cuenta vía `estado-usuario.ts`, pero aún no validan `tokenVersion` tras cambio de clave)*.

#### Checklist pre-release y validación `426`

1. **Verificación del monorepo:** `pnpm prisma:validate && pnpm typecheck && pnpm lint && pnpm test && pnpm build:web`.
2. **Validación en campo (teléfono `< 768 px` y tablet `>= 768 px`):**
   - `BECARIO`: login, cambio de clave obligatorio, QR rotatorio de 8 tokens, calendario, Staff, horas, excusa 2-step R2, visualizar/firmar acta PDF, proyectos (evidencia/enlace/tarea).
   - `DEPENDENCIA`: inicio KPIs, registro de horas con atajo *Hoy*, solicitud Staff multijornada, valoración 1–5 y calendario de Staff.
   - `ADMIN`: escáner QR en vivo + Pusher (verificar desconexión al salir de foco/background), eventos, Staff (aprobar/cerrar jornada), horas, disciplina (revisar excusa, emitir acta PDF, exportar Excel), proyectos, CRM, dependencias, periodos, tareas semáforo, métricas y disponibilidad horario (aviso Web-Only visible).
3. **Validación `426 APP_UPDATE_REQUIRED`:** subir temporalmente `MOBILE_MIN_APP_VERSION="9.9.9"` en preview, abrir la app (`1.0.0`), confirmar redirección a `/actualizacion-requerida` leyendo `GET /api/v1/meta/client-policy`, y restaurar `"1.0.0"`.
4. **Telemetría de salud:** confirmar `GET /api/v1/health` (`200 ok`, `database: "ok"`, bloque `r2` visible solo para `ADMIN` autenticado).

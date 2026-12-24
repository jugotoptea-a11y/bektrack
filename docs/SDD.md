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
> `src/lib/db.ts` está en `CURRENT_SCHEMA_VERSION = 'v7-bloque-b-periodos-disciplina-r2'`. Ya existen las migraciones SQL versionadas `prisma/migrations/20261224000100_bloque_a/` y `prisma/migrations/20261224000200_bloque_b/` en el working tree (ver §4.4 para el procedimiento en bases existentes).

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
- **Gestión y filtro:** `src/lib/periodo.ts` (`obtenerPeriodoActivo`, `obtenerPeriodosVisibles(rol)`, `resolverPeriodoConsulta`) y módulo `/dashboard/periodos` exclusivo para `Directiva OP-A`.
- **Regla de arranque (diseño cerrado de auditoría, pendiente implementación):** eliminar tanto la auto-creación `'2026-2'` (`src/lib/periodo.ts` líneas 22–31) como la auto-activación silenciosa del último periodo inactivo (líneas 12–20). `obtenerPeriodoActivo()` lanza un error si no hay periodo activo. Exponer `obtenerPeriodoActivoOpcional()` (retorna `null`) para `obtenerPeriodosVisibles()` y `src/app/(dashboard)/dashboard/periodos/page.tsx` para que `Directiva OP-A` siempre pueda crear/activar el primer periodo.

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
- **Unicidad de `Dependencia.email` (diseño cerrado de auditoría, pendiente implementación):** cambiar `Dependencia.email` a `String? @unique` y eliminar `@@index([email])` en `prisma/schema.prisma`, con pre-chequeo SQL de duplicados `LOWER(TRIM(email))`, backfill `LOWER(TRIM(email))`, rollback y bump de `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts`. `guardarDependencia` ya normaliza en minúsculas y captura `P2002` (ajustar para distinguir `nombre` vs. `email` e informar si la dueña está inactiva). En `importar.ts`: detectar colisiones de correo (BD y archivo) en `analizarArchivoDependencias`, y revalidar con Zod + normalizar + capturar `P2002` con rollback total atómico en `confirmarImportacionDependencias`.

### 4.4. Cierre técnico

- Las migraciones `20261224000100_bloque_a` y `20261224000200_bloque_b` completan el historial SQL. La primera conserva los escaneos de reuniones legacy y las asociaciones históricas de tareas. Si existen identificadores duplicados entre `Reunion` y `Evento`, la migración se detiene para que se resuelvan antes de continuar.
- La base previamente sincronizada mediante `db push` requiere comparar su esquema con el historial y establecer la línea base de las migraciones ya aplicadas antes de ejecutar `migrate deploy`. Respaldar la base y verificar la diferencia en un entorno de ensayo. No ejecutar las migraciones de creación sobre tablas ya existentes.
- Las ausencias de Staff se confirman por Directiva en `/dashboard/solicitudes-staff/jornadas/[id]` (`cerrarJornadaStaff` en `src/modules/disciplina/actions.ts`, enlazado desde `CalendarioEventos.tsx`) para jornadas aprobadas y finalizadas. No existe un registro QR de Staff del cual inferir ausencias. Se excluyen excusas aprobadas y se evita duplicar llamados por becario y jornada (`@@unique([becarioId, jornadaStaffId])`).
- **Relación legacy `Tarea`–`Becario`:** `prisma/schema.prisma` añade `becarioId String?` (`onDelete: Restrict`) en `Tarea` y `tareasLegacy Tarea[]` en `Becario`.
- **Ajustes aprobados de auditoría (pendientes de implementación):**
  - Eliminar código muerto `src/modules/staff/actions.ts` y `src/app/(dashboard)/dashboard/staff/FormStaff.tsx` (verificar con `npx tsc --noEmit`).
  - `GET /api/mobile/becario/resumen` (`src/app/api/mobile/becario/resumen/route.ts`): eliminar `eventosStaff` del JSON y quitar la consulta a `db.asignacionStaff.findMany`, dejando `turnosStaff` como fuente única (no existe cliente móvil en producción).
  - `alternarActiva` (`src/modules/dependencias/actions.ts` líneas 79–122): renombrar el parámetro `activa: boolean` a `desactivar: boolean` (mantiene intactos los callers en `FormDependencia.tsx` líneas 408 y 421).
  - `src/modules/horas/queries.ts` (líneas 28, 31, 89 y 92): eliminar `const total = horasRegistro;`, usar `horasRegistro` en `total` y `porcentaje`, y aclarar en comentario que `cantidadStaff` no se suma a las horas.
  - `src/modules/asistencia/queries.ts` (`historialBecarioPorId` líneas 112–117): documentar explícitamente que `estado` refleja asistencia del becario y `estadoEvento` el estado de la reunión.
  - `src/modules/solicitudes-staff/actions.ts`: validar fecha calendario real `YYYY-MM-DD` en `JornadaInputSchema` y bloquear fechas anteriores al día actual en `America/Bogota` **solo cuando `usuario.rol === 'DEPENDENCIA'`** dentro de `crearSolicitudStaff` (permitiendo a `ADMIN` regularizar), reutilizando `fechaYmdBogota`.
  - Cobertura de pruebas en `tests/auditoria-hallazgos.test.ts` (separado de `tests/cierre-tecnico.test.ts` para no chocar con su mock global de `obtenerPeriodoActivo`).

---

## 5. Transversales y Seguridad

- **RBAC backend:** mantener rechazo en Server Actions (`{ ok: false }` / error) cuando `ADMIN` intenta editar la valoración de Staff o Servicio Social de una dependencia no institucional (`!esInstitucional`), permitiendo solo lectura, y validar ámbito en `DEPENDENCIA`.
- **Pusher Sandbox:** priorizar canales privados (`private-*`) y emisión agrupada en operaciones por lote.
- **Migraciones:** actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts` junto con cada migración de Prisma.
- **Sistema visual y micro-interacciones (`87916c9`):** `src/app/globals.css` define estilos de barras de desplazamiento suaves (`::-webkit-scrollbar*`, `scrollbar-width: thin`), utilidades `.scrollbar-sidebar` y `.scrollbar-subtle`, `scroll-behavior: smooth` (respetando `prefers-reduced-motion`), `scrollbar-gutter: stable`, `::selection` y `:focus-visible` institucionales. `Sidebar.tsx`, `SidebarShell.tsx`, `BarraProgreso.tsx`, `src/app/page.tsx`, `src/app/login/page.tsx` y `src/app/(dashboard)/dashboard/page.tsx` incorporan micro-interacciones (`active:scale`, hover lift, `tabular-nums`, `backdrop-blur-[2px]` en drawer móvil y anillos de foco).

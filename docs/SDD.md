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
> Junto con la migración Prisma de Bloque A, actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts` para invalidar el cliente cacheado en desarrollo.

### 3.1. Calendario (`src/app/(dashboard)/dashboard/eventos/CalendarioEventos.tsx`)
- **Esquema Prisma (`Evento` + `EventoConvocado`):**
  - `Evento`: agregar `horaFin String @default("")` (validar formato `HH:mm` y `horaFin > horaInicio` cuando ambos existan), `estado EstadoEvento @default(ACTIVA)` (`ACTIVA | CANCELADA`) y `criterioConvocatoria String?`.
  - `EventoConvocado`: tabla intermedia `(eventoId, becarioId)` con `@@unique([eventoId, becarioId])` para almacenar la lista congelada de convocados.
- **Acciones y queries:**
  - `src/modules/asistencia/actions.ts`: agregar `editarEvento` (protegido con `soloAdmin()`, valida `horaFin` y actualiza lista congelada en transacción), `reactivarEvento(id)` y cambiar `eliminarEvento` para marcar `estado = 'CANCELADA'` si existen `escaneos`. Revalidar `/dashboard/eventos`.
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
> Junto con la migración Prisma de Bloque B, actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts` a `'v7-bloque-b-periodos-disciplina-r2'` y documentar en `.env.example` las variables solo de servidor de Cloudflare R2 (`R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`).

### 4.1. Periodo Académico Global (`PeriodoAcademico`)
- **Modelo:** `PeriodoAcademico(id, codigo @unique, nombre, activo, visibleAdmin, visibleBecario, visibleDependencia, creadoEn, actualizadoEn)`.
- **Alcance transversal:** relación opcional `periodoId` en `Evento`, `RegistroHoras`, `SolicitudStaff`, `Excusa`, `LlamadoAtencion` y `ActaCompromiso`. Al crear registros se etiqueta con el periodo `activo = true`.
- **Gestión y filtro:** `src/lib/periodo.ts` (`obtenerPeriodoActivo`, `obtenerPeriodosVisibles(rol)`, `resolverPeriodoConsulta`) y módulo `/dashboard/periodos` exclusivo para `Directiva OP-A`.

### 4.2. Disciplina (`Excusa`, `LlamadoAtencion`, `ActaCompromiso`) y Cloudflare R2
- **Enums y modelos Prisma:**
  - `EstadoExcusa`: `PENDIENTE | APROBADA | RECHAZADA`.
  - `EstadoLlamado`: `VIGENTE | ANULADO`.
  - `EstadoActa`: `PENDIENTE | FIRMADA | ANULADA`.
  - `Excusa`: `becarioId`, `periodoId`, `eventoId?`, `jornadaStaffId?`, `motivo`, `estado`, `observacionAdmin?`, `soporteNombre`, `soporteMime`, `soporteTamano`, `soporteStorageKey`, `revisadoPorId?`, `revisadoEn?`, `creadoEn`.
  - `LlamadoAtencion`: `becarioId`, `periodoId`, `eventoId?`, `jornadaStaffId?`, `motivo`, `estado`, `excusaId?`, `motivoAnulacion?`, `anuladoPorId?`, `anuladoEn?`, `creadoEn` con `@@unique([becarioId, eventoId])`.
  - `ActaCompromiso`: `becarioId`, `periodoId`, `numeroCiclo @default(1)`, `estado`, `observaciones?`, `motivoAnulacion?`, `anuladaEn?`, `creadoEn`, `actualizadoEn` con `@@unique([becarioId, periodoId, numeroCiclo])`.
- **Almacenamiento privado Cloudflare R2 Free (10 GB):**
  - Cliente liviano `src/lib/r2.ts` con AWS Signature V4 (`node:crypto` + `fetch`, sin SDK pesado).
  - Validación previa en servidor: MIME allowlist (`application/pdf`, `image/jpeg`, `image/png`, `image/webp`), máximo `3 MB` por archivo y cuota acumulada en BD `SUM(Excusa.soporteTamano) + size <= 9.5 GB`. Limpieza en R2 si falla la inserción SQL.
  - Descarga privada por `GET /api/excusas/[id]/soporte` (solo `ADMIN` o `BECARIO` dueño, con `X-Content-Type-Options: nosniff`).
- **Flujo transaccional y permisos:**
  - Al cerrar asistencia de un `Evento` (`/dashboard/eventos/[id]`), `Directiva OP-A` emite `LlamadoAtencion` para convocados ausentes sin excusa aprobada; al llegar a múltiplos de 3 llamados vigentes en el mismo `periodoId`, se crea/activa `ActaCompromiso` dentro de la misma transacción.
  - Solo `Directiva OP-A` aprueba/rechaza excusas o levanta llamados. Si una excusa aprobada o un levantamiento reduce los llamados vigentes por debajo de `3 * numeroCiclo`, el llamado pasa a `ANULADO` y el acta asociada pasa a `ANULADA` con `motivoAnulacion`.
  - El `Becario` radica excusas y consulta sus excusas, llamados y actas en `/dashboard/disciplina` (para periodos con `visibleBecario = true`).

### 4.3. Importador Masivo de Dependencias (CSV / Excel)
- Reutiliza `exceljs` y `csv-parse` ya instalados en `package.json`, restringido a `ADMIN`.
- Límite de `2 MB` / `500` filas y sanitización contra formula injection (`=`, `+`, `-`, `@`).
- **Dos fases (`src/modules/dependencias/importar.ts` + `ImportadorDependencias.tsx`):**
  1. `analizarArchivoDependencias`: clasifica filas en `nuevas`, `duplicadas` (cruce por `Dependencia.nombre`) e `invalidas`.
  2. `confirmarImportacionDependencias`: ejecuta en transacción aplicando la decisión **caso por caso** (`CREAR`, `ACTUALIZAR`, `OMITIR`) elegida por `Directiva OP-A`, creando cuentas `Usuario` (`rol: 'DEPENDENCIA'`, clave inicial `dependencia2026`) para las nuevas.

---

## 5. Transversales y Seguridad

- **RBAC backend:** mantener rechazo en Server Actions (`{ ok: false }` / error) cuando `ADMIN` intenta editar la valoración de Staff o Servicio Social de una dependencia no institucional (`!esInstitucional`), permitiendo solo lectura, y validar ámbito en `DEPENDENCIA`.
- **Pusher Sandbox:** priorizar canales privados (`private-*`) y emisión agrupada en operaciones por lote.
- **Migraciones:** actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts` junto con cada migración de Prisma.

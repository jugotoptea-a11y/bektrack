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

#### Tanda 1: Proyectos MVP
- [ ] **P1.1 — Esquema Prisma y migración de Proyectos:**
  - Archivos: `prisma/schema.prisma`, `prisma/migrations/<timestamp>_proyectos_mvp/migration.sql`, `src/lib/db.ts`.
  - Crear `Proyecto`, `ProyectoMiembro` (`RolProyecto: LIDER | COLIDER | EQUIPO_TRABAJO`, índice único parcial `WHERE activo = true`), `ProyectoEtapa` y `ProyectoArchivo` (+ relaciones inversas en `PeriodoAcademico`, `Becario`, `Usuario`).
  - Actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts`.
- [ ] **P1.2 — Cuota R2 compartida atómica y MIME de proyectos:**
  - Archivos: `src/lib/r2-quota.ts` (nuevo), `src/lib/r2.ts`, `src/modules/disciplina/actions.ts`.
  - Implementar reserva atómica (`pg_advisory_xact_lock` o tabla `StorageQuota`) con **2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`** (9.5 GB totales).
  - Migrar `radicarExcusa` (`disciplina/actions.ts`) al nuevo helper.
  - Añadir `MIMES_PERMITIDOS_PROYECTO` (PDF, imágenes y OOXML estricto sin macros, máx. 3 MB) y logging de errores en `eliminarObjetoR2()` (`r2.ts:168`).
- [ ] **P1.3 — Lógica de servidor y permisos por proyecto:**
  - Archivos: `src/modules/proyectos/actions.ts`, `src/modules/proyectos/queries.ts`, `src/modules/proyectos/auth.ts`.
  - `requireProjectRole(userId, proyectoId, allowedRoles)` (`ADMIN` total, `DEPENDENCIA` 403, exigir `ProyectoMiembro.activo = true`).
  - CRUD + archivado lógico de `Proyecto`, gestión de `ProyectoMiembro` (historial), 4 etapas plantilla iniciales, transiciones de revisión (`PENDIENTE → CARGADO → EN_REVISION → APROBADO | RECHAZADO`), cierre `FINALIZADO` con justificación textual si < 100%, % oficial (`0` si `totalEtapas === 0`) y validación de `urlExterna` (`https:` únicamente).
- [ ] **P1.4 — Descarga privada autenticada de evidencias:**
  - Archivo: `src/app/api/proyectos/archivos/[id]/route.ts` (nuevo).
  - Autenticar con `auth()`, resolver `archivoId → proyectoId`, autorizar `ADMIN` o miembro activo (`LIDER`, `COLIDER`, `EQUIPO_TRABAJO`), cabeceras `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store` y `Content-Disposition: attachment` para tipos no-inline.

#### Tanda 2: Proyectos v1.1 (Backend)
- [ ] **P1.5 — Modelo y acciones de `ProyectoTarea`:**
  - Archivos: `prisma/schema.prisma`, `prisma/migrations/<timestamp>_proyecto_tareas/migration.sql`, `src/modules/proyectos/tareas.ts`.
  - Tabla `ProyectoTarea` independiente de `Tarea` (`/dashboard/tareas`), reutilizando `EstadoTarea` (`PENDIENTE | EN_PROGRESO | COMPLETADA`) y calculando `VENCIDA` dinámicamente (`fechaLimite < hoy_bogota && estado !== 'COMPLETADA'`). Solo `Directiva OP-A` crea/asigna tareas; los integrantes actualizan estado de sus tareas asignadas.

#### Fase 3 — Cierre de BD (ACTOR 1)
- [ ] **P1.6 — Alcance por periodo (si se aprueba):** evaluar/modelar `periodoId` para desactivaciones o bajas de dependencias acotadas por semestre.
- [ ] **P1.7 — Limpieza de esquema legacy:** eliminar tabla `AsignacionStaff` en migración final (confirmado sin referencias en código).

---

### ACTOR 2 — Navegación, UI de Proyectos, Exportación Excel, Calendario Unificado y Pruebas

#### Tanda 1: Proyectos MVP
- [ ] **P2.1 — Permisos y menú lateral:**
  - Archivos: `src/lib/permissions.ts`, `src/components/layout/Sidebar.tsx`.
  - Añadir `'proyectos'` en `MODULOS` y `PERMISOS` (`ADMIN` y `BECARIO`, nunca `DEPENDENCIA`), y su icono en `ICONOS_MODULO`.
- [ ] **P2.2 — Vistas UI de Proyectos (3 pestañas MVP):**
  - Archivos: `src/app/(dashboard)/dashboard/proyectos/page.tsx`, `src/app/(dashboard)/dashboard/proyectos/[id]/page.tsx` y componentes asociados.
  - Listado con % oficial por etapas + indicadores de salud separados (`EN_REVISION`, `RECHAZADO`, vencidos) y filtros por estado/periodo.
  - Ficha con 3 pestañas: *Resumen y Equipo*, *Etapas y Evidencias* (subida R2 ≤ 3 MB o enlace `https:`, revisión de Dirección) y enlace al calendario filtrado por proyecto.
- [ ] **P2.3 — Exportación Excel sanitizada + vista imprimible:**
  - Archivo: `src/app/api/proyectos/exportar/route.ts` (nuevo) + botón de impresión en UI.
  - Usar `exceljs` con sanitización contra *formula injection* (`=`, `+`, `-`, `@`, `\t`, `\r`) y autenticación `auth()` (`ADMIN` o becario limitado a sus proyectos).

#### Tanda 2: Proyectos v1.1 (UI, Calendario y Pruebas)
- [ ] **P2.4 — Kernel de calendario compartido e integración `/dashboard/eventos`:**
  - Archivos: `src/components/calendario/` (extraído desde `CalendarioEventos.tsx`), `src/modules/asistencia/queries.ts`, `src/app/(dashboard)/dashboard/eventos/CalendarioEventos.tsx`.
  - Extender `ItemCalendario` con `tipo: 'EVENTO' | 'STAFF' | 'PROYECTO'`, `proyectoId`, `subtipo` y `href`. Filtro simple por tipo/proyecto (sin vista diaria en v1.1).
  - UI de `ProyectoTarea` y vista de carga de proyectos por becario.
- [ ] **P2.5 — Suite de pruebas de Proyectos:**
  - Archivo: `tests/proyectos.test.ts` (nuevo).
  - Cubrir: cuota R2 compartida (2 GB `Excusa` / 7.5 GB `ProyectoArchivo`), MIME/magic bytes, `urlExterna` solo `https:`, `requireProjectRole` (miembro inactivo y `DEPENDENCIA` 403), `EQUIPO_TRABAJO` descargando evidencias, `FINALIZADO` con justificación textual, progreso con `0` etapas, transiciones de etapa, `VENCIDA` calculada y sanitización Excel.

#### Fase 3 — v2 y Evolución (ACTOR 2)
- [ ] **P2.6 — Lector automático de notas académicas:** carga de PDF/imagen por estudiante con extracción de promedios por cortes.
- [ ] **P2.7 — Tiempo real / Pusher:** migración a canales privados `private-*` y monitoreo de cuota Sandbox (o evaluación de alternativa open-source tipo Soketi).
- [ ] **P2.8 — Métricas, `README.md` y extras v2 de Proyectos:** ampliar `/dashboard/metricas`, actualizar `README.md` y (solo si el uso real lo exige) notificaciones/cron (§7), pesos configurables, carpetas/versionado, `ProyectoHistorial`, vista diaria de calendario y PDF en servidor.

# ROADMAP — Fases y Tareas Divididas (BecaTrack)

Vista macro de lo completado y reparto de trabajo **sin solapamiento** entre **ACTOR 1** y **ACTOR 2**.  
Para el estado diario ver [CONTEXT.md](../CONTEXT.md); para detalle técnico ver [SDD.md](SDD.md).

---

## Completado (Base, Bloques A/B, UI y Cierre Técnico)

- [x] **Fase 0 — Base operativa:** Auth multicapa, RBAC (`Directiva OP-A`, `Becario`, `Dependencia`), CRM Excel, Horario y Disponibilidad, Solicitudes Staff multijornada, Eventos QR, Servicio Social directo, `/dashboard/metricas`, Pusher Sandbox y Expo Push.
- [x] **Fase 1 — Bloque A (`70b8f5f`, `48d88c6`):** Calendario unificado (`Evento.horaFin`, `CANCELADA`, `EventoConvocado`), `RegistroHoras` extendido (`diasSemana`, `responsable`, `calificacion` 1–5, `comentario`, tope 500 h, regla `esInstitucional`), CRM extendido (`municipio` sincronizado a `Student`, `nivelIngles`, `PromedioAcademico`).
- [x] **Fase 2 — Bloque B (`48d88c6`):** `PeriodoAcademico` (`/dashboard/periodos`), módulo disciplinario (`/dashboard/disciplina` con Cloudflare R2 y reversión de `ActaCompromiso`), importador masivo CSV/Excel en dos fases.
- [x] **Fase 2.5 — UI/UX Responsive (`87916c9`):** barras de desplazamiento suaves (`globals.css`), micro-interacciones y vista overview para becarios.
- [x] **Bloque de Cierre Técnico (working tree local, pendiente commit):** migraciones `20261224000100_bloque_a/` y `20261224000200_bloque_b/`, `HoraEventoSchema` (`HH:mm`), `criterioConvocatoria` fallback fix, `cerrarJornadaStaff` + `/dashboard/solicitudes-staff/jornadas/[id]`, `Tarea.becarioId` y `tests/cierre-tecnico.test.ts`.

---

## Trabajo Pendiente — Reparto sin Solapamiento

> Cada archivo y tarea pertenece exclusivamente a un solo actor para permitir trabajo en paralelo sin conflictos de merge.

### ACTOR 1 — Esquema, Migraciones, Dependencias y Periodos

#### Bloque Auditoría (Prioridad inmediata)
- [ ] **A1.1 — Unicidad de `Dependencia.email` y versión de esquema:**
  - Archivos: `prisma/schema.prisma`, `prisma/migrations/<timestamp>_dependencia_email_unique/migration.sql`, `src/lib/db.ts`.
  - Cambiar `Dependencia.email` a `String? @unique` y eliminar `@@index([email])`.
  - Incluir pre-chequeo SQL de duplicados `LOWER(TRIM(email))`, backfill `LOWER(TRIM(email))` y nota de rollback en la migración.
  - Actualizar `CURRENT_SCHEMA_VERSION` en `src/lib/db.ts`.
- [ ] **A1.2 — Acciones de dependencias (`guardarDependencia` y `alternarActiva`):**
  - Archivo: `src/modules/dependencias/actions.ts`.
  - Distinguir conflicto `P2002` por `nombre` vs. `email` e informar si la dependencia dueña está inactiva.
  - Renombrar el parámetro `activa: boolean` a `desactivar: boolean` en `alternarActiva` (sin cambiar los callers `FormDependencia.tsx:408, 421`).
- [ ] **A1.3 — Importador masivo de dependencias:**
  - Archivo: `src/modules/dependencias/importar.ts`.
  - En `analizarArchivoDependencias`: detectar colisiones de `email` en minúsculas contra BD (`emailMatch.id !== match?.id`, indicando si está inactiva) y dentro del archivo.
  - En `confirmarImportacionDependencias`: revalidar `entrada` con Zod, normalizar `trim().toLowerCase()` y capturar `P2002` devolviendo `{ ok: false, mensaje }` con rollback total atómico.
- [ ] **A1.4 — Periodos académicos sin auto-creación ni auto-activación:**
  - Archivos: `src/lib/periodo.ts`, `src/app/(dashboard)/dashboard/periodos/page.tsx`.
  - Eliminar auto-creación `'2026-2'` (líneas 22–31) y auto-activación silenciosa (líneas 12–20) en `obtenerPeriodoActivo()`.
  - Añadir `obtenerPeriodoActivoOpcional()` (retorna `null`) y usarlo en `obtenerPeriodosVisibles()` y `dashboard/periodos/page.tsx` para evitar bloqueo circular cuando no haya periodo activo.

#### Fase 3 — Futuro (ACTOR 1)
- [ ] **A1.5 — Esquema y migración del Módulo de Proyectos:** diseño de tablas/relaciones para proyectos de la beca e integración de fechas con el calendario.
- [ ] **A1.6 — Alcance por periodo (si se aprueba):** evaluar/modelar `periodoId` para desactivaciones o bajas de dependencias acotadas por semestre.
- [ ] **A1.7 — Limpieza de esquema legacy:** eliminar tabla `AsignacionStaff` en migración final de Fase 3 (una vez confirmado que no queden referencias en código).

---

### ACTOR 2 — API, Validaciones, Limpieza Legacy, Pruebas y Observabilidad

#### Bloque Auditoría (Prioridad inmediata)
- [x] **A2.1 — Eliminar código muerto de Staff legacy:**
  - Archivos a eliminar: `src/modules/staff/actions.ts`, `src/app/(dashboard)/dashboard/staff/FormStaff.tsx`.
  - Verificar con `npx tsc --noEmit` y resolver cualquier fallo de compilación que aparezca.
- [x] **A2.2 — Limpiar API móvil `GET /api/mobile/becario/resumen`:**
  - Archivo: `src/app/api/mobile/becario/resumen/route.ts`.
  - Quitar `eventosStaff` del JSON de respuesta y eliminar la consulta a `db.asignacionStaff.findMany` (mantener solo `turnosStaff`).
- [x] **A2.3 — Validación de fecha calendario y fecha pasada en solicitudes de Staff:**
  - Archivo: `src/modules/solicitudes-staff/actions.ts`.
  - Validar fecha calendario real `YYYY-MM-DD` en `JornadaInputSchema` (evitar desplazamiento como `2026-02-31`).
  - En `crearSolicitudStaff`, si `usuario.rol === 'DEPENDENCIA'`, rechazar fechas anteriores al día actual en `America/Bogota` reutilizando `fechaYmdBogota` (permitir a `ADMIN` regularizar fechas pasadas).
- [x] **A2.4 — Limpieza de ambigüedades en queries:**
  - Archivos: `src/modules/horas/queries.ts`, `src/modules/asistencia/queries.ts`.
  - En `horas/queries.ts` (líneas 28, 31, 89 y 92): quitar `const total = horasRegistro;`, usar `horasRegistro` en `total` y `porcentaje`, y añadir comentario breve (`cantidadStaff` no se suma).
  - En `asistencia/queries.ts` (`historialBecarioPorId` líneas 112–117): añadir comentario aclaratorio sobre `estado` (asistencia) vs. `estadoEvento` (reunión).
- [x] **A2.5 — Suite de pruebas de auditoría y verificación:**
  - Archivo nuevo: `tests/auditoria-hallazgos.test.ts` (no mezclar con `tests/cierre-tecnico.test.ts` por su mock global de `obtenerPeriodoActivo`).
  - Cubrir: convocatorias `PROMOCION`/`PROGRAMA`/`MUNICIPIO`, regla OP-A en `guardarEvaluacionesJornada`, `revisarExcusa` (`RECHAZADA`), `emitirLlamadoManual`, `levantarLlamado`, `marcarActaFirmada`, `alternarActiva` (`desactivar`), `cambiarEstadoBecario`, unicidad de `Dependencia.email` (mayúsculas, inactiva, rollback `P2002`), `obtenerPeriodoActivo()` / `obtenerPeriodoActivoOpcional()`, `GET /api/mobile/becario/resumen` sin `eventosStaff`, fecha pasada `DEPENDENCIA` vs. `ADMIN` y borde UTC/COT.
  - Ejecutar `npx prisma validate`, `npx tsc --noEmit` y `npm test` (fuera del sandbox si `esbuild` reporta `EPERM`).

#### Fase 3 — Futuro (ACTOR 2)
- [ ] **A2.6 — Lector automático de notas académicas:** carga de PDF/imagen por estudiante con extracción de promedios por cortes.
- [ ] **A2.7 — Tiempo real / Pusher:** migración a canales privados `private-*` y monitoreo de cuota Sandbox (o evaluación de alternativa open-source tipo Soketi).
- [ ] **A2.8 — Métricas y documentación pública:** ampliar `/dashboard/metricas` con reportes/gráficas institucionales y actualizar `README.md`.

## docs/ROADMAP.md

- **`R2.1` y `R2.2` siguen anotando borrados pendientes en terminal que ya fueron ejecutados:** `public/file.svg`, `public/globe.svg`, `public/vercel.svg` y `src/app/(dashboard)/dashboard/staff/MisSolicitudesStaff.tsx` ya no existen en disco, pero las notas de `R2.1`, `R2.2` y el encabezado del bloque de `ACTOR 2` aún dicen *"pendiente solo `rm` de legacy en terminal"*.
- **`R2.3` desacoplamiento parcial hacia `src/lib/fechas.ts` en vistas de Proyectos:** aunque `src/components/calendario/fechas.ts` y `src/modules/asistencia/queries.ts` ya delegan en `src/lib/fechas.ts`, `src/components/proyectos/CamposProyecto.tsx` (líneas 13–19) mantiene un `toLocaleDateString('en-CA', { timeZone: 'America/Bogota', ... })` local, y `src/app/(dashboard)/dashboard/proyectos/page.tsx` (líneas 11–12), `src/app/(dashboard)/dashboard/proyectos/[id]/page.tsx` (línea 31) y `src/app/(dashboard)/dashboard/proyectos/carga/page.tsx` (líneas 6–7) siguen importando `fechaYmdBogota` desde `@/modules/asistencia/queries` y `hoyBogotaYmd` desde `@/components/calendario/fechas` en lugar de `@/lib/fechas`.
- **`H1.1` rate-limit en memoria sin cambio en `limite-intentos.ts`:** `src/lib/estado-usuario.ts` (línea 16) sí incorpora el bypass `process.env.VERCEL !== '1'`, pero `src/lib/limite-intentos.ts` permanece con `Map` en memoria para un contenedor único (no migrado a BD/store compartido).

## docs/SDD.md

- **§5 línea 170 sigue marcando la refactorización y limpieza como pendiente:** dice *"Refactorización y limpieza técnica (diseño cerrado, pendiente implementación — sin cambios de esquema ni UI)"*, cuando `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `sanitizarNombreArchivo` en `src/lib/r2.ts`, la eliminación de los SVGs de `public/`, la reubicación de `MisSolicitudesStaff.tsx` y la extracción de `ModalDetalleEvento.tsx` ya están implementados.
- **§5 línea 175 referencia un archivo eliminado (`revision_auditoria.md`):** cita `ver revision_auditoria.md`, archivo temporal que ya fue eliminado del repositorio.
- **§5 líneas 163–169 desactualizadas respecto al rediseño UI/UX del 2026-12-26 (`H2.1–H2.3`):**
  - Sigue describiendo `GestionBecario.tsx` con *"panel de gestión fijo centrado"*, cuando ahora usa `<dialog>` nativo (`showModal()`, scroll y `Escape`).
  - Omite `src/components/ui/EstadoMensaje.tsx`, el `<dialog>` validado que reemplazó `window.prompt` en `PanelDisciplinaAdmin.tsx`, la agrupación del Sidebar `ADMIN` en 3 secciones (*Seguimiento*, *Operación*, *Administración*), el renombre `Dashboard` → `Métricas` en `src/lib/permissions.ts`, los tokens `@theme inline` + `.sidebar-dark :focus-visible` en `src/app/globals.css`, y `.sr-only` + `:focus-visible + label` + fix `td.est-promo` en `src/modules/horario/horario.css`.
- **§4.1 línea 101 desactualizada tras `H1.2`:** afirma que `obtenerPeriodoActivoOpcional()` se usa en `obtenerPeriodosVisibles()`, pero esa llamada descartada fue eliminada en `src/lib/periodo.ts` (línea 23).
- **§4.2 línea 116 incompleta tras `R1.3` y `H1.2`:** no refleja que `GET /api/excusas/[id]/soporte` ahora usa `requireApiUser(['ADMIN', 'BECARIO'])` y sirve `Content-Disposition: attachment`, ni que `radicarExcusa` valida `verificarMagicBytes` y exclusión mutua/pertenencia de `eventoId`/`jornadaStaffId`.
- **§1 línea 19 no lista utilidades y componentes nuevos:** faltan `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `src/lib/r2-quota.ts`, `src/lib/proyectos-etiquetas.ts`, `src/components/ui/EstadoMensaje.tsx` y `src/app/(dashboard)/dashboard/eventos/ModalDetalleEvento.tsx`.

## docs/PRD.md

- **§1.1 fila 1 conteo de tarjetas de `ADMIN` desactualizado:** indica `KPIs (4) + 11 tarjetas`, pero `PERMISOS.ADMIN` (`src/lib/permissions.ts`, líneas 29–42) habilita **12 módulos/tarjetas** en `/dashboard`.
- **§1.1 fila 3 etiqueta antigua de `/dashboard/metricas`:** figura como `Dashboard /dashboard/metricas`, mientras que `MODULOS.dashboardMetricas.nombre` (`src/lib/permissions.ts`, línea 10) ahora es **`Métricas`**.
- **§1 y §2.1 etiquetas temporales residuales:** las tablas/viñetas de §1 y §2.1 aún conservan marcadores `*(Fase 3)*` y `*(v1.1)*` como si fueran entregas futuras, pese a estar implementadas en el código actual.

## CONTEXT.md

- **Encabezado "Estado actual" (línea 5) incompleto:** no menciona que los bloques `R1.1–R1.3`, `R2.1–R2.3`, `H1.1–H1.4` y `H2.1–H2.3` ya fueron ejecutados en el working tree, y conserva el conteo previo `106/106 pruebas` (se añadieron aserciones nuevas en `tests/cierre-tecnico.test.ts` y `tests/proyectos.test.ts`, pendientes de re-ejecución con `npm test`).
- **§2 omite las decisiones implementadas el 2026-12-26:** no resume `fechas.ts`, `api-guards.ts`, el bypass de caché en Vercel (`estado-usuario.ts`), el hardening de Disciplina/Staff/Dependencias/CRM/Horario/QR ni el rediseño UI/UX (`EstadoMensaje`, `<dialog>`, Sidebar agrupado y `Métricas`).
- **§4 punto 1 pide borrar archivos que ya no existen:** instruye eliminar los 5 SVGs de `public/` y `src/app/(dashboard)/dashboard/staff/MisSolicitudesStaff.tsx`, ya borrados en disco.

## CHANGELOG.md

- **Línea 11 mantiene el conteo `106/106 pruebas pasando` previo a las aserciones añadidas en `H1/H2`**, pendiente de confirmar el nuevo total tras correr `npm test`.

## README.md

- **§1.3 y §5 Matriz y conteo de módulos RBAC obsoletos (Fase 0):**
  - Afirma `ADMIN (9 módulos)`, `BECARIO (3 módulos)` y `DEPENDENCIA (2 módulos)` citando módulos inexistentes (`asistencia`, `staff`), cuando `src/lib/permissions.ts` define **`ADMIN` (12)**, **`BECARIO` (5)** y **`DEPENDENCIA` (3, incluyendo `eventos` / *Calendario de Staff*)**.
  - La tabla "Matriz de Roles" (§5) solo lista 9 módulos y omite `Métricas`, `Apoyos Staff`, `Excusas y Disciplina`, `Periodos académicos`, `Proyectos` y el acceso de `DEPENDENCIA` al calendario de Staff.
- **§1.3 consulta agregada de horas contradice el código real:** afirma que `resumenHorasListado()` ejecuta `db.asignacionStaff.groupBy({ by: ['becarioId'], _sum: { horas: true } })`, pero `src/modules/horas/queries.ts` (líneas 69–77) consulta `db.solicitudStaffBecario.groupBy(..., _count: { id: true })` y no suma `AsignacionStaff`.
- **§1.1 caché de `estado-usuario.ts` incompleta:** describe la caché de 60 s como incondicional, omitiendo el bypass `process.env.VERCEL !== '1'` (`src/lib/estado-usuario.ts`, línea 16).
- **§1.2 rutas y esquema de Asistencia y Horario desactualizados:**
  - Cita `/dashboard/asistencia`, `@@unique([reunionId, becarioId, tipo])` y `/dashboard/asistencia/[id]/exportar`, cuando el módulo consolidado vive en `/dashboard/eventos` (`eventoId`, `/dashboard/eventos/[id]/exportar`).
  - En Horario, describe solo el límite `10mb` de `next.config.ts` y cruce difuso por nombre, omitiendo los topes de `H1.3` (`5 MB` CSV, `150` PDFs / `5 MB` c/u / `50 MB` total, validación `%PDF-` y prioridad de cruce exacto por `ID_Estudiante`).
- **§5 y §6 árbol de archivos, conteo de modelos/migraciones/tests y ER desactualizados:**
  - Declara **15 modelos y 5 enums**, **6 migraciones SQL** y **5 suites de pruebas**, cuando el proyecto tiene **12 enums**, **11 migraciones SQL** aplicadas en Neon y **14 archivos de prueba**.
  - El árbol de archivos aún lista `src/modules/staff/actions.ts` (eliminado), `/dashboard/registro-horas` con "aprobación admin" (ahora es registro directo), y omite `periodos`, `disciplina`, `proyectos`, `metricas`, `apoyos-staff`, `fechas.ts`, `api-guards.ts`, `r2.ts`, `r2-quota.ts`, `proyectos-etiquetas.ts` y `EstadoMensaje.tsx`.
  - El diagrama ER (§6.1) aún muestra la entidad eliminada `Reunion` y omite `PeriodoAcademico`, `EventoConvocado`, `PromedioAcademico`, `Excusa`, `LlamadoAtencion`, `ActaCompromiso`, `Proyecto`, `ProyectoMiembro`, `ProyectoEtapa`, `ProyectoArchivo` y `ProyectoTarea`.

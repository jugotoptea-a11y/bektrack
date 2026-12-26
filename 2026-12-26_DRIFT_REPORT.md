# Drift Report — 2026-12-26

> **Nota de entorno:** `run_command` no pudo ejecutarse porque el workspace inicial `c:\Users\sebas\Downloads\becatrack` ya no existe en disco; la verificación se realizó leyendo directamente los archivos fuente y de documentación en `C:\Users\sebas\Downloads\crm-op\bektrack` (no se re-ejecutaron `git status`, `git log` ni `npm test` en esta fecha).

## docs/ROADMAP.md

- **`P2.2` describe 2 pestañas en la ficha de Proyectos, pero el código tiene 4:** `src/components/proyectos/ControlesProyecto.tsx` (líneas 115–121) implementa `Resumen y equipo`, `Etapas y evidencias`, `Tareas` y una cuarta pestaña **`Gestión`** visible solo para `ADMIN`.
- **Faltan helpers y operaciones ya existentes en código:** no menciona `src/lib/proyectos-etiquetas.ts` (etiquetas legibles en español y clases semánticas de estado/rol/etapa/tarea) ni `reordenarEtapa` (botones Subir/Bajar en etapas).
- **Cambios de UI/UX del 2026-12-24 no registrados:** no refleja los ajustes en `Sidebar.tsx` (`Cerrar sesión` en una línea con rol en `title`, `proyectos` encima de `tareas`), `permissions.ts` (`proyectos` antes de `tareas`), CRM (`Periodo Lectivo` → `Estado`, estado visual `Desvinculado`), `Disciplina` (etiquetas/badges semánticos), `Tareas` (reutilización de `CLASE_ESTADO_TAREA`/`ETIQUETA_ESTADO_TAREA`) ni responsividad/contraste en `Horario`.
- **`R1.1–R1.3` y `R2.1–R2.3` siguen sin implementar (confirmado):** no existen `src/lib/fechas.ts`, `src/lib/api-guards.ts`, `src/app/(dashboard)/dashboard/apoyos-staff/MisSolicitudesStaff.tsx` ni `src/app/(dashboard)/dashboard/eventos/ModalDetalleEvento.tsx`, y `src/lib/r2.ts` aún no exporta `sanitizarNombreArchivo`.
- **`P2.7` y `P2.8` marcados `[x]` sin desglosar pendientes v2:** `P2.8` mezcla `metricas/page.tsx` y `README.md` con extras v2 no implementados (notificaciones/cron, pesos configurables, carpetas/versionado, `ProyectoHistorial`, vista diaria de calendario y PDF en servidor).

## docs/SDD.md

- **§2 punto 7 contradictorio:** sigue diciendo *"Módulo de Proyectos: diseño cerrado en §4.5; pendiente implementación (Fase 3)"*, contradiciendo §4.5 y el código actual.
- **§3.1 notas obsoletas sobre `DEPENDENCIA` y `disciplina/page.tsx`:**
  - Dice que *"actualmente `DEPENDENCIA` no accede a `/dashboard/eventos`"*, pero `src/app/(dashboard)/dashboard/eventos/page.tsx` (líneas 51–59) ya implementa la rama exhaustiva `ADMIN | BECARIO | DEPENDENCIA`.
  - Lista como *"pendiente menor"* añadir `criterioConvocatoria: null` en `src/app/(dashboard)/dashboard/disciplina/page.tsx`, pero la línea 99 ya lo incluye.
- **§4.2 redactado en tiempo futuro para `P1.2`:** indica que la migración de `radicarExcusa` a `src/lib/r2-quota.ts` se hará *"en Fase 3 `P1.2`"*, aunque ya está implementada.
- **§4.5 con instrucciones imperativas ya ejecutadas y omisiones:**
  - Usa verbos en futuro/imperativo (*"Crear `src/lib/r2-quota.ts`"*, *"Añadir `MIMES_PERMITIDOS_PROYECTO`"*, *"Añadir `'proyectos'` a `MODULOS`"*) para cambios ya hechos en el código.
  - No documenta `src/lib/proyectos-etiquetas.ts`, `reordenarEtapa`, ni la 4.ª pestaña **`Gestión`** en `/dashboard/proyectos/[id]` (`ControlesProyecto.tsx`).
  - No documenta el orden `proyectos` antes de `tareas` en `src/lib/permissions.ts` (`MODULOS` y `PERMISOS.ADMIN`) y `Sidebar.tsx`.
- **§5 sin los ajustes UI/UX del 2026-12-24:** omite `Sidebar.tsx` (`whitespace-nowrap` en `Cerrar sesión`), el renombrado `Estado` / estilo `Desvinculado` en CRM, los badges semánticos de `disciplina` y `tareas`, y los ajustes responsivos/WCAG de `Horario`.

## docs/PRD.md

- **§1.1 Matriz de rutas desalineada:**
  - `Eventos / Calendario` sigue marcando `DEPENDENCIA` como `*(v1.1)* Solo Staff propio` y diciendo *"hoy `DEPENDENCIA` **no** tiene acceso"*, aunque `eventos/page.tsx` ya lo habilita.
  - `Proyectos` sigue etiquetado `*(Fase 3)*` como pendiente y aparece **debajo** de `Tareas admin`; en `permissions.ts` y `Sidebar.tsx`, `Proyectos` ya está implementado y aparece **encima** de `Tareas pendientes`.
- **§2.1 y §2.7 conservan etiquetas `*(v1.1)*` / `*(Diseño cerrado)*`:** el calendario unificado para los 3 roles, `ProyectoTarea` y el módulo de Proyectos MVP + v1.1 ya están implementados en local.
- **§2.4 CRM no refleja `Estado` ni `Desvinculado`:** no documenta el renombrado de la columna `Periodo Lectivo` a **`Estado`** ni el tratamiento visual/bloqueo de selector (`desvinculado`) en `TablaCrmBecarios.tsx` / `CeldaAjustableCrm.tsx`.
- **§2.7 describe 2 pestañas en `/dashboard/proyectos/[id]`:** la ficha actual (`ControlesProyecto.tsx`) tiene **4 pestañas** (*Resumen y equipo*, *Etapas y evidencias*, *Tareas* y *Gestión* solo para `ADMIN`).

## CONTEXT.md

- **Línea 29 se contradice con la línea 5:** sigue diciendo `Proyectos (Fase 3 — diseño cerrado, pendiente implementación)` cuando la línea 5 confirma que `P1.1–P1.5` y `P2.1–P2.5` ya están implementados en local.
- **Línea 34 incluye ítems ya hechos y una referencia rota:** lista `canales privados Pusher, métricas ampliadas` como diferidos (contradice `P2.7`/`P2.8` en `ROADMAP.md` y la línea 5 de `CONTEXT.md`) y cita `(§7)`, sección inexistente en `PRD.md` y `SDD.md`.
- **Conteo de pruebas desactualizado:** reporta **105/105 pruebas** en lugar de **106/106** (verificado en el turno previo tras añadir el test de `reordenarEtapa`).
- **Omite los cambios UI/UX del 2026-12-24:** no menciona `proyectos-etiquetas.ts`, la pestaña `Gestión`, `Estado`/`Desvinculado` en CRM, badges semánticos en `Disciplina`/`Tareas`, responsividad de `Horario` ni el ajuste de `Sidebar.tsx`.

## CHANGELOG.md

- **Conteo de pruebas desactualizado:** reporta **105/105 pruebas** en lugar de **106/106**.
- **Omite los cambios UI/UX del 2026-12-24** en el working tree (`proyectos-etiquetas.ts`, `reordenarEtapa`, 4.ª pestaña `Gestión`, `Estado`/`Desvinculado` en CRM, `GestionBecario` panel fijo y colores de feedback corregidos, badges semánticos en `Disciplina` y `Tareas`, responsividad/WCAG en `Horario`, y `Cerrar sesión` en una línea + `proyectos` antes de `tareas` en `Sidebar.tsx` y `permissions.ts`).

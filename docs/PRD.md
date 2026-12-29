# PRD — Requerimientos, Casos de Uso y Alcance (BecaTrack)

Documento de producto que define **qué** hace BecaTrack, para quién, sus reglas de negocio cerradas y el alcance por fases derivado de `LIBRO_GENERAL.xlsx` y `SERVICIO_SOCIAL.xlsx`.  
Para el diseño técnico ver [SDD.md](SDD.md). Para las fases de entrega ver [ROADMAP.md](ROADMAP.md).

---

## 1. Roles, Matriz de Vistas y Reglas de Permisos

| Rol en BD | Etiqueta en UI | Capacidades principales | Prohibiciones explícitas |
| :--- | :--- | :--- | :--- |
| `ADMIN` | **Directiva OP-A** | Control total: CRM de becarios, reuniones/QR/calendario completo, aprobación y asignación de Staff, cierre de jornadas Staff, Servicio Social institucional (`esInstitucional`), dependencias + importador masivo, periodos, disciplina, tareas admin, métricas y Proyectos. | En valoraciones de Staff y Servicio Social de **otras dependencias** (`!esInstitucional`), solo **lectura**. |
| `BECARIO` | **Becario** | Inicio con barra de avance, Mi QR dinámico e historial de reuniones convocadas, calendario (sus reuniones convocadas, su Staff aprobado y sus Proyectos activos), Apoyos Staff, conteo de horas, disciplina (radicar excusas y ver sus llamados/actas) y Proyectos según `RolProyecto`. | No carga horas de Servicio Social, no crea/edita reuniones ni accede a `/dashboard/eventos/[id]*` (escaneo/reporte QR), CRM, Horario, Dependencias, Periodos, Tareas admin ni Métricas. |
| `DEPENDENCIA` | **Dependencia** | Inicio con sus KPIs, registro directo de Servicio Social (para sus becarios asignados), solicitudes de Staff multijornada, valoración 1–5 de su propio Staff y calendario en **solo lectura** de sus propias jornadas de Staff aprobadas. | **Nunca** ve reuniones de OP-A, `/dashboard/eventos/[id]*` (QR), Proyectos (`403`), Disciplina, Periodos, CRM, Horario, Conteo de horas global, Tareas admin ni Métricas. |

### 1.1. Matriz Maestra de Rutas / Vistas por Rol

| Módulo / Ruta | `ADMIN` (Directiva OP-A) | `BECARIO` | `DEPENDENCIA` | Notas |
| :--- | :---: | :---: | :---: | :--- |
| Inicio `/dashboard` | KPIs (4) + 12 tarjetas | Barra avance + Staff + 5 tarjetas | KPIs (3) + 3 tarjetas | Ver §2.0 |
| Mi cuenta `/dashboard/cuenta` | ✓ | ✓ | ✓ | Enlace fijo en `Sidebar.tsx` |
| Métricas `/dashboard/metricas` | ✓ | — | — | Métricas globales |
| CRM `/dashboard/crm` + `[id]` | ✓ | — | — | Directorio y ficha *(promedios ocultos en §2.9)* |
| Horario `/dashboard/horario` | ✓ | — | — | Carga CSV/PDF y disponibilidad |
| Eventos / Calendario `/dashboard/eventos` | ✓ (CRUD + QR + todo) | ✓ (solo lectura + Mi QR) | Solo Staff propio | `/staff` y `/asistencia` redirigen aquí; rama exhaustiva por rol |
| Eventos QR/Reporte `/dashboard/eventos/[id]*` | ✓ | — | — | Incluye `/escanear` y `/exportar`; solo `ADMIN` |
| Apoyos Staff `/dashboard/apoyos-staff` | — | ✓ | — | Turnos asignados al becario |
| Conteo de horas `/dashboard/conteo-horas` | ✓ (todos) | ✓ (solo las suyas) | — | Progreso de Servicio Social |
| Registro de horas `/dashboard/registro-horas` | ✓ (OP-A / `esInstitucional`) | — | ✓ (sus becarios) | Registro directo, tope 500 h |
| Dependencias `/dashboard/dependencias` | ✓ | — | — | CRUD, asignación e importador |
| Solicitudes Staff `/dashboard/solicitudes-staff` | ✓ (bandeja/aprobación) | — | ✓ (propias + valoración) | Multijornada |
| Cierre jornada `/dashboard/solicitudes-staff/jornadas/[id]` | ✓ | — | — | Confirmar ausencias de Staff finalizado |
| Excusas y Disciplina `/dashboard/disciplina` | ✓ (revisión/llamados/actas) | ✓ (radicar/ver propias) | — | Soportes privados R2 |
| Periodos `/dashboard/periodos` | ✓ | — | — | Sin auto-creación ni auto-activación |
| Proyectos `/dashboard/proyectos` + `[id]` | ✓ (total) | ✓ (solo activos; ver §2.7) | — (`403`) | Sub-roles por proyecto; encima de Tareas |
| Tareas pendientes `/dashboard/tareas` | ✓ | — | — | Tablero semáforo interno de OP-A |
| Páginas legales `/privacidad` y `/soporte` | Público | Público | Público | Enlazadas desde `/` y `apps/mobile` (tiendas) |

### 2.0. Vista de Inicio (`/dashboard`)
- **`ADMIN`:** 4 tarjetas KPI (*Becarios activos*, *Solicitudes Staff pendientes*, *Horas sociales acumuladas*, *Tareas pendientes*) + cuadrícula de módulos permitidos.
- **`BECARIO`:** barra de progreso *Mi avance de Servicio Social* (`total / requeridas h (%)` + *Apoyos Staff: N*) + cuadrícula de módulos permitidos.
- **`DEPENDENCIA`:** 3 tarjetas KPI (*Becarios asignados*, *Registros de horas enviados*, *Solicitudes de Staff*) + cuadrícula de módulos permitidos.

**Requerimiento general de navegación:** la barra lateral puede ocultarse/colapsarse en todas las vistas *(implementado en `SidebarShell.tsx`)*.

---

## 2. Casos de Uso y Alcance por Módulo

### 2.1. Calendario Único (`/dashboard/eventos`) — Reuniones, Apoyos Staff y Proyectos
Un **solo calendario compartido** para los 3 roles, con filtros estrictos en servidor según rol:
- **Vista `Directiva OP-A` (`ADMIN`):**
  - Visualiza **reuniones (`Evento`)**, **todas las jornadas de Staff aprobadas (`SolicitudStaff`)** y **todas las fechas de Proyectos (`PROYECTO`)**.
  - Puede **crear, editar y cancelar** reuniones indicando fecha, `horaInicio`, `horaFin` y lugar. La hora se valida en formato `HH:mm` y el fin debe ser posterior al inicio.
  - **Audiencia configurable (lista congelada):** al crear o editar una reunión, define a quiénes citar (general, por promociones, carreras, municipios o selección manual de becarios). La lista de convocados queda **congelada** al guardar para que cambios futuros en el perfil de un becario no alteren convocatorias pasadas.
  - **Cancelación con historial preservado:** si se elimina una reunión que ya cuenta con asistencias QR escaneadas, no se borran sus registros; pasa a estado `CANCELADA` conservando el historial para auditoría.
- **Vista `Becario` (`BECARIO`):**
  - Visualiza en **solo lectura** únicamente **lo que le corresponde**: reuniones en cuya lista de convocados esté incluido, sus jornadas de **Staff** aprobadas (mostrando la **Dependencia** solicitante/asignada) y las fechas de sus **Proyectos** activos.
- **Vista `Dependencia` (`DEPENDENCIA`):**
  - Visualiza en **solo lectura** únicamente sus propias jornadas de **Staff** aprobadas (`SolicitudStaff` de su dependencia). **No** ve reuniones de OP-A ni fechas de Proyectos.
- **UI/UX del calendario:**
  - Diferenciación por color entre Reunión/Evento, Apoyo Staff y Proyecto (y marca visual si una reunión está `CANCELADA`).
  - Detalle al hacer clic: título, fecha, hora inicio/fin, lugar/salón y, cuando es Staff, la **Dependencia** (y cuando es Proyecto, enlace a su ficha).

### 2.2. Solicitudes de Staff y Disponibilidad *(Base implementada + regla OP-A)*
- Bandeja compacta con tarjetas colapsables por defecto.
- Modal central de asignación de becarios.
- Botón **"Abrir Horario y Disponibilidad"** prefiltrado con día, hora inicio y hora fin de la jornada (`J1`, `J2`, ...).
- Botón **"Guardar Valoraciones"** resaltado cuando existen cambios sin guardar.
- **Regla de valoración:** cada dependencia valora su propio Staff; `Directiva OP-A` valora el Staff asignado a OP-A misma y ve en **solo lectura** las valoraciones realizadas por otras dependencias.
- **Cierre de jornada Staff (`/dashboard/solicitudes-staff/jornadas/[id]`):** exclusivo de `Directiva OP-A` para confirmar ausencias en jornadas aprobadas/finalizadas y emitir llamados de atención (excluyendo excusas aprobadas).
- **Regla de fechas en solicitudes de Staff:** `DEPENDENCIA` solo puede solicitar jornadas desde el día actual en adelante (`America/Bogota`); `Directiva OP-A` (`ADMIN`) puede regularizar fechas pasadas si lo requiere. *(Implementado en `a96d4a9`.)*
- **Métrica de Apoyos Staff:** se contabiliza exclusivamente como **cantidad** de asignaciones de solicitudes Staff aprobadas (no en horas, ni mezclada con reuniones/eventos).

### 2.3. Servicio Social — Registro de Horas *(Bloque A)*
- **Reglas de negocio cerradas:**
  - Las horas **no** las carga el becario; las registra directamente la `Dependencia` (o `Directiva OP-A` para becarios asignados a OP-A) sin paso adicional de aprobación.
  - Tope técnico de **500 horas** por registro (`> 0` y `<= 500`).
- **Campos del registro (`SERVICIO_SOCIAL.xlsx`):**
  - `diasSemana`: días de la semana en que el becario presta el servicio (ej. Lunes, Miércoles, Viernes).
  - `responsable`: nombre del supervisor o encargado directo (permite especificar un encargado puntual o usar el de la dependencia).
  - `calificacion`: evaluación numérica entera de **1 a 5** escrita por la dependencia solicitante (u OP-A en sus asignaciones propias).
  - `comentario`: observaciones cualitativas escritas por la dependencia solicitante (u OP-A en sus asignaciones propias).
- **Vista administrativa filtrable:** `Directiva OP-A` consulta todos los registros de horas del periodo en una tabla filtrable (`TablaRegistroHoras.tsx`) dentro de `/dashboard/registro-horas`.

### 2.4. CRM de Becarios *(Bloque A)*
- **Tabla estilo Excel existente:** autofiltros desplegables y ordenamiento por columna (`FiltroColumnaExcel.tsx`).
- **Lenguaje unificado:** **Becario** es la entidad principal del dominio.
- **Columna `Dependencia` y becarios desvinculados:** en la tabla principal (`TablaCrmBecarios.tsx`), la antigua columna `Estado` (`Periodo Lectivo`) fue reemplazada por **`Dependencia`** (dependencia activa de Servicio Social con `fechaFin: null`). El selector de estado (`En curso`, `Cumplido`, `Pendiente`, `Exonerado`) se mantiene en la ficha individual (`crm/[id]/page.tsx`) y se bloquea cuando el becario está desvinculado (`!b.activo`).
  - `municipio`: municipio de residencia en `Becario` como fuente principal de verdad (sincronizado hacia el módulo de Horario).
  - `nivelIngles`: nivel de inglés reportado/certificado.
  - **Promedios académicos por semestre y cortes:** modelo `PromedioAcademico` creado en BD (Bloque A). *(En Fase 5 — §2.9 — se oculta temporalmente en UI y sus mutaciones quedan bloqueadas en servidor preservando los datos históricos hasta construir el lector automático de notas de §2.8.)*

### 2.5. Periodo Académico Global y Disciplina *(Bloque B — Diseño cerrado)*
Basado en las hojas `LLAMADOS DE ATENCIÓN` y `ASISTENCIA OPCIÓN ATLANTICO`:
- **Periodo Académico Global (`PeriodoAcademico`):** `Directiva OP-A` crea periodos (`2026-1`, `2026-2`, `2027-2`, ...), define el periodo activo del sistema y configura qué periodos son visibles para cada rol (`Directiva OP-A`, `Becario`, `Dependencia`). El conteo de llamados se reinicia cada semestre. **Regla cerrada:** el sistema no auto-crea ni auto-activa periodos silenciosamente; `Directiva OP-A` crea/activa explícitamente cada periodo desde `/dashboard/periodos` (o seed). *(Aislamiento estricto por `periodoId` aplicado transversalmente con migración #15 `20261228000200_periodos_backfill_legacy`: vía `filtroPeriodoPrisma` en `dashboard`, `crm`, `eventos`, `metricas/queries.ts`, `proyectos/carga`, `registro-horas` y `solicitudes-staff`, y vía helpers/filtros directos de `periodoId` en `apoyos-staff`, `conteo-horas`, `disciplina` y `proyectos`. Alcance futuro anotado: desactivaciones de dependencias acotadas por `periodoId`.)*
- **Excusas (`Excusa` — `EX`):** radicadas por el `Becario` desde su portal con **archivo de soporte privado obligatorio** (PDF/imagen en Cloudflare R2 Free con tope de cuota controlado) y revisadas (aprobadas/rechazadas) únicamente por `Directiva OP-A`.
- **Llamados de Atención (`LlamadoAtencion`):** emitidos al cerrar la asistencia de una reunión (`Evento`) para ausentes sin excusa aprobada (o de forma manual por OP-A). **Solo `Directiva OP-A`** puede levantar/anular un llamado.  Directiva también confirma ausencias en jornadas Staff finalizadas.
- **Actas de Compromiso (`ActaCompromiso`):** al acumular **3 llamados vigentes** en el mismo periodo académico se genera el acta borrador. Si una excusa se aprueba retroactivamente y baja el conteo de 3 a 2, el llamado y el acta **borrador** se marcan automáticamente como anulados conservando historial *(si el acta ya fue emitida y no ha sido revocada, aplica el bloqueo de §2.9/§2.10: Directiva debe revocar el acta primero)*.
- **Visibilidad del Becario:** el `Becario` visualiza en su portal sus excusas, llamados de atención y actas de compromiso correspondientes a los periodos visibles para su rol *(en Fase 7 — §2.10 — el becario solo visualiza las actas que Directiva haga explícitamente visibles tras cargar el PDF, y puede firmarlas en plataforma)*.

### 2.6. Importador Masivo de Dependencias *(Bloque B — Diseño cerrado)*
- Carga masiva mediante archivo **CSV/Excel** desde `Directiva OP-A` con previsualización previa (filas nuevas, duplicadas e inválidas).
- Ante duplicados, `Directiva OP-A` decide **caso por caso** si omitir o actualizar cada fila antes de confirmar. *(La importación del archivo definitivo de ~70 dependencias se realizará posteriormente.)*
- **Unicidad de correo (`Dependencia.email`):** dos dependencias no pueden compartir correo electrónico (normalizado en minúsculas) para evitar fallos silenciosos de autenticación. Si el correo pertenece a una dependencia inactiva, el sistema lo informa explícitamente. *(Implementado en `a96d4a9`.)*

### 2.7. Módulo de Gestión y Seguimiento de Proyectos *(Fase 3 — Mergeado en `main` en `b004e16`)*
Requerimientos funcionales y decisiones cerradas para la planificación, seguimiento y control documental de proyectos de Opción Atlántico (reutiliza `PeriodoAcademico`, `Becario`, `Usuario`, Cloudflare R2 y el calendario de `/dashboard/eventos`):
- **Entrega por tandas:**
  - **MVP (implementado):** CRUD + archivado lógico de `Proyecto`, equipo por proyecto (`LIDER`, `COLIDER`, `EQUIPO_TRABAJO`), 4 etapas plantilla editables y reordenables (`reordenarEtapa`), carga de archivos (≤ 3 MB) o enlaces `https:`, revisión de Dirección, % oficial por etapas aprobadas, indicadores de salud separados, descarga privada autenticada y exportación Excel + vista imprimible.
  - **v1.1 (implementado):** integración de fechas de proyectos en el calendario único `/dashboard/eventos`, tabla separada `ProyectoTarea` (reutilizando `EstadoTarea` y calculando `VENCIDA` dinámicamente) y vista de carga de proyectos por becario. Ficha `/dashboard/proyectos/[id]` con **4 pestañas** (`Resumen y equipo`, `Etapas y evidencias`, `Tareas`, y **`Gestión`** solo para `ADMIN`).
  - **v2 (si el uso real lo exige):** notificaciones/cron, ponderación configurable por etapa, carpetas/versionado binario, log genérico `ProyectoHistorial`, vista diaria de calendario y PDF en servidor.
- **Matriz de vistas y acciones dentro de Proyectos:**

| Acción / Vista | `ADMIN` (OP-A) | `LIDER` / `COLIDER` | `EQUIPO_TRABAJO` | `BECARIO` sin proyecto activo | `DEPENDENCIA` |
| :--- | :---: | :---: | :---: | :---: | :---: |
| Sidebar **Proyectos** | ✓ | ✓ | ✓ | ✓ (estado vacío) | — (`403`) |
| Listado `/dashboard/proyectos` | Todos (+ archivados) | Solo activos donde participa | Solo activos donde participa | Estado vacío | `403` |
| Ficha `/dashboard/proyectos/[id]` | ✓ | ✓ (si activo) | ✓ (si activo) | `404`/`403` | `403` |
| Crear/editar/archivar proyecto, equipo y etapas | ✓ | — | — | — | — |
| Cargar evidencia/enlace en etapa (≤ 3 MB / `https:`) | ✓ | ✓ (si no `APROBADO`) | — | — | — |
| Enviar a revisión (`CARGADO → EN_REVISION`) | ✓ | ✓ | — | — | — |
| Aprobar / rechazar etapa (`observacionAdmin` obligatoria al rechazar) | ✓ | — | — | — | — |
| Ver / descargar evidencias (`GET /api/proyectos/archivos/[id]`) | ✓ | ✓ | ✓ | — | `403` |
| Exportar Excel (`GET /api/proyectos/exportar`) | Todos | Solo sus activos | Solo sus activos | Excel vacío o mensaje | `403` |
| Crear/asignar `ProyectoTarea` *(v1.1)* | ✓ | — | — | — | — |
| Actualizar estado de `ProyectoTarea` *(v1.1)* | Todas | Propias asignadas | Propias asignadas | — | — |
| Cerrar proyecto como `FINALIZADO` (< 100% exige campo/modal `justificacionCierre`) | ✓ | — | — | — | — |

  *Nota:* `LIDER` y `COLIDER` comparten permisos operativos en MVP/v1.1; la diferencia entre ambos es organizativa/de responsabilidad en `ProyectoMiembro`. Si un miembro es desvinculado (`activo = false` / `fechaDesvinculacion != null`) o un proyecto es archivado (`archivado = true`), el `BECARIO` pierde acceso de inmediato a edición/descarga y calendario.
- **Progreso oficial y cierre `FINALIZADO`:** el porcentaje solo avanza cuando una etapa tiene entregable cargado y **aprobado** por `Directiva OP-A` (`aprobadas / totalEtapas`; si `totalEtapas === 0`, muestra `0%`). `Directiva OP-A` puede marcar un proyecto como `FINALIZADO` sin el 100% aprobado **únicamente ingresando una justificación textual**. Los indicadores de salud (entregables `EN_REVISION`, `RECHAZADO` y tareas vencidas) se muestran aparte sin mezclarse en el %.
- **Almacenamiento R2 compartido (9.5 GB totales):** se reservan **2 GB exclusivos para `Excusa`** y **7.5 GB para `ProyectoArchivo`**. Máximo **3 MB por archivo** (PDF, imágenes y OOXML sin macros); videos y archivos pesados se registran mediante **enlaces externos `https:`**.

### 2.8. Alcance Futuro *(Resto de Fase 3)*
- **Lector automático de notas académicas:** carga de documento de notas por parte del estudiante y lectura automática de los cortes/promedios por el sistema.

### 2.9. Pulido UI/UX, Reconstrucción de Horario y Rediseño de Disciplina *(Fase 5 — Mergeada en `main` en `f227950`; plantillas/PDF reemplazados en §2.10)*
> [!NOTE]
> El subsistema de `PlantillaActa`, generación server-side con `pdf-lib` y assets en `src/assets/` descrito históricamente en esta sección fue **retirado en Fase 7 (§2.10)** y reemplazado por carga de PDF en Cloudflare R2, visibilidad controlada, firma del becario y exportación Excel.

Requerimientos funcionales consolidados a partir de las observaciones por rol (detalle técnico en [SDD.md](SDD.md) §7; tareas en [ROADMAP.md](ROADMAP.md)):
- **General:** retirar el subtítulo de bienvenida en Inicio (`/dashboard`, ya cubierto por la insignia de rol y el saludo `Hola, {nombre}`); verificar y alinear pesos/tracking tipográficos de **Proyecto** (`src/app/(dashboard)/dashboard/proyectos/{page,[id]/page}.tsx`) con `--font-red-hat`.
- **Dependencias:**
  - *Solicitudes Staff (`/dashboard/solicitudes-staff`):* layout **40% izquierda** (formulario de creación en columna única) y **60% derecha** (bandeja de solicitudes enviadas, filtros y estados, con valoraciones pendientes apiladas arriba).
  - *Registro de horas (`/dashboard/registro-horas`):* tabla principal a ancho completo + botón `"Añadir horas"` que abre un modal (`<dialog>`) limpio (sin doble encabezado ni doble borde) para registrar horas (`!esAdmin`, manteniendo `<details>` en `ADMIN`), con confirmación visible tras cerrar.
- **Becarios:**
  - *Inicio (`/dashboard`):* `MiQr` más grande a la **izquierda** y `"Mi avance de Servicio Social"` debajo como barra compacta, dimensionado para caber sin recorte en `1366×768`.
  - *Conteo de horas (`/dashboard/conteo-horas`):* retirar el botón rojo `Ir a mi QR en Inicio` y su separador vacío.
- **Directiva — CRM (`/dashboard/crm`):**
  - Ocultar `PromedioAcademico` en UI y bloquear sus mutaciones en servidor hasta que exista el módulo futuro de notas (preservando datos históricos en DB).
  - **Ver ficha:** abrir una ventana central (`<dialog>`) con la **ficha completa del becario** (datos académicos, estado de cuenta, progreso de horas, administración de cuenta, valoraciones de Staff, historial de dependencias, registro e historial de seguimientos e hitos cronológicos aislados) y botón secundario `"Abrir ficha completa"` hacia `/dashboard/crm/[id]`. El botón **Gestionar** se conserva sin cambios para acciones rápidas de cuenta.
- **Directiva — Horario y Disponibilidad (`/dashboard/horario` y `/gestion`):** reconstrucción visual completa con Tailwind v4 y tokens CUC (el archivo `horario.css` ya fue eliminado en `Gate 0` `G0.3`), sin estilos inline estáticos *(salvo coordenadas dinámicas de bloques en `WeeklyTimetable.tsx`)*, preservando el 100% de las funcionalidades y accesibilidad de teclado.
- **Directiva y Becarios — Excusas y Disciplina (`/dashboard/disciplina`):**
  - Conservar **únicamente las 3 tarjetas resumen** (`Llamados vigentes`, `Excusas radicadas`, `Actas de compromiso`) en ambos roles, operando como selector de **3 pestañas** por registro relacionadas en base de datos (en `BECARIO`, las 3 tarjetas permanecen clicables incluso en `0`; `Excusas` permite radicar y `Llamados`/`Actas` muestran estados vacíos). En `Actas de compromiso`, el contador refleja actas activas no anuladas (`estado !== 'ANULADA'`).
  - **Sin campo ni filtro `Manual`** en `LlamadoAtencion`: solo `motivo` y vínculos opcionales `eventoId`/`jornadaStaffId`. Mostrar también el nombre de la jornada Staff en consultas admin y becario.
  - **Regla de 3 llamados:** 3 llamados vigentes libres disparan un acta borrador (`PENDIENTE`, sin emisión). Al emitir el acta, Directiva selecciona exactamente 3 llamados vigentes libres y la plantilla; los motivos y fechas combinados se resuelven e inmutan en `llamadosSnapshot` / `{motivos_llamados}`.
  - **Plantillas reutilizables y Acta PDF (`ACTA DE COMPROMISO-3.pdf`):** múltiples plantillas editables (CRUD en UI admin desde `"Plantillas de acta"`) en texto plano con placeholders en lista blanca cerrada (`{nombre}`, `{documento}`, `{promocion}`, `{fecha_acta}`, `{fechas_llamados}`, `{motivos_llamados}`), banner/pie CUC y firma de la directora fijos (solo-servidor), edición opcional del texto resuelto (`cuerpoFinal`), vista previa PDF en 1 página y snapshot inmutable al elegir `fechaGeneracion` y confirmar emisión.
  - **Descarga bajo demanda sin almacenamiento:** los PDFs **no** se guardan en R2 ni en disco, y **no** existe botón permanente `PDF` en la UI admin; el becario genera/descarga su PDF únicamente después de que Directiva emita el acta (`fechaGeneracion != null && revocadaEn == null`).
  - **Bloqueo ante anulación retroactiva:** un llamado vinculado a un acta emitida no revocada no puede anularse (ni por `levantarLlamado` ni por aprobar una excusa) hasta que Directiva revoque explícitamente el acta primero con motivo obligatorio. Las actas revocadas son terminales (no se resucitan).
  - **Activos de referencia:** `C:\Users\sebas\OneDrive\Documents\OP-A\2026\ACTAS Y LLAMADOS\ACTAS\3`. *(Nota: en **Fase 7 — §2.10** se aprueba retirar el subsistema de Plantillas de Acta / generación `pdf-lib` y reemplazarlo por carga manual de PDF en Cloudflare R2, visibilidad controlada, firma del becario y vistas tabulares exportables en Excel.)*

### 2.10. Corrección 3 Llamados = 1 Acta, Retiro de Plantillas, Actas PDF en R2 y Vistas Excel *(Fase 7 — `F7.1–F7.3` implementadas; pendiente `F7.4` en Neon)*
Requerimientos funcionales cerrados tras 2 iteraciones de revisión técnica (detalle técnico en [SDD.md](SDD.md) §9; plan incremental en [ROADMAP.md](ROADMAP.md) Fase 7):
- **Invariante estricta `3 llamados vigentes = 1 acta`:** corregir el reconciliador para contabilizar tanto actas emitidas con `ActaLlamado` como actas `FIRMADA` previas sin vínculos (`cupoLegacy`) y actas `v12`, evitando generar actas de más (ej. 6 llamados = exactamente 2 actas activas, nunca 3) y saneando borradores excedentes existentes.
- **Retiro total de Plantilla de Acta:** eliminar `PlantillaActa`, la generación server-side con `pdf-lib`/`@pdf-lib/fontkit`, el endpoint `/api/disciplina/actas/preview`, los assets en `src/assets/` y `ACTA_FIRMA_R2_KEY`.
- **Vistas tabulares estilo Excel + exportación `.xlsx` para `Directiva OP-A`:**
  - **Actas:** columnas `N° Aparición` (acumulado histórico del becario sobre actas no anuladas ni revocadas: 1.ª, 2.ª, 3.ª...), `Promoción`, `Documento`, `Becario`, `Correo`, `Semestre` (`Becario.semestre`), `Fecha`, `Estado` (`Firmada` / `No firmada`), más columna de acciones en UI. Oculta anuladas/revocadas por defecto con toggle opcional.
  - **Llamados:** columnas `Promoción`, `Documento`, `Becario`, `Correo`, `Semestre`, `Fecha`, `Tipo de evento` (`Reunión` / `Apoyo Staff` / `Institucional / Manual`), `Motivo` (nombre de la reunión/jornada o motivo del llamado), más estado y acción `Levantar` en UI. Oculta anulados por defecto con toggle opcional.
  - Ambas pestañas cuentan con las **mismas funcionalidades de tabla del CRM** para `Directiva OP-A`: buscador global en vivo, contador `Mostrando X de Y`, autofiltros por columna (`FiltroColumnaExcel` con checkboxes y búsqueda interna), multi-orden acumulable con badges numéricos de prioridad (`1`, `2`, ...), chips removibles de **Orden activo** y **Filtros activos**, botón **"Limpiar todo"**, y descarga en Excel (`.xlsx`) con las 8 columnas exactas. *(Regla general para las matrices/tablas con columnas en vistas de `Directiva OP-A`.)*
- **Flujo de emisión con carga de PDF, visibilidad controlada y firma del becario:**
  1. Al acumular 3 llamados vigentes libres se genera el acta borrador (`PENDIENTE`, oculta al becario).
  2. `Directiva OP-A` carga el archivo PDF del acta (máx. 3 MB, guardado en Cloudflare R2 compartiendo la partición de 2 GB de Disciplina con `Excusa`), selecciona exactamente **3 llamados vigentes libres**, define la fecha y decide si hacerla visible al becario (`visibleBecario`). No se puede hacer visible un borrador sin PDF ni editar el PDF/llamados mientras esté visible (debe ocultarse primero).
  3. Cuando el acta está visible, el `Becario` la visualiza en su portal (con los llamados incluidos), puede abrir o descargar el PDF y **firmar el acta** mediante confirmación digital auditada en plataforma (`firmadaEn`, `firmadaPorId`), manteniendo `marcarActaFirmada` de Directiva para firmas físicas.
  4. Se conserva el bloqueo retroactivo de llamados vinculados a un acta activa y la revocación administrativa con motivo obligatorio.

### 2.11. Cliente Móvil Expo por Olas, Frontera Web-Only y Reglas de Acceso Móvil *(Fases 8–12 — Código implementado; pendiente verificación y publicación en tiendas)*
Requerimientos de producto para la app móvil nativa en Expo (`apps/mobile`, evolución **Expo Demo → EAS Development Build → APK Preview → Google Play y Apple App Store**), consolidada en un solo monorepo con `apps/web` y `@becatrack/contracts` (diseño técnico en [SDD.md](SDD.md) §10; plan de 2 actores en [ROADMAP.md](ROADMAP.md) Fases 8–12):
- **Entrega progresiva por olas (paridad responsiva para los 3 roles):**
  - **Ola 1 (Fase 9 — Demo / EAS Dev Build):** `BECARIO` completo (Inicio + Mi QR dinámico + Calendario + Apoyos Staff + Conteo de horas + Disciplina con excusas por selector de documentos `expo-document-picker` y firma digital de actas PDF + Proyectos y tareas propias) y escáner QR en vivo de `ADMIN` (cámara nativa + actualización en tiempo real). *(Nota `Fase 12.5` `D12.4`: la captura de soportes por cámara directa no está implementada hoy en `r2-upload.ts`; alinear copy de tiendas o añadir selector de cámara.)*
  - **Ola 2 (Fase 10 — APK Preview interno):** `DEPENDENCIA` completo (Inicio KPIs + Registro de horas + Solicitudes Staff multijornada + Valoración 1–5 + Calendario de Staff) y operación de Staff/Horas/Dependencias individuales para `ADMIN`.
  - **Ola 3 (Fase 11 — Paridad `ADMIN`):** Disciplina Admin, Proyectos Admin, CRM (listado buscable, ficha y seguimientos), Periodos, Tareas semáforo, Métricas, Horario (consulta de disponibilidad) y exportación `.xlsx`/PDF vía *Share Sheet* nativo.
  - **Fase 12 (Tiendas):** publicación en Google Play y Apple App Store con páginas públicas `/privacidad` y `/soporte` en `apps/web`, cuentas demo para revisión y aviso `"Cuenta institucional administrada por Directiva OP-A CUC"` *(ver bloqueos pre-release `Fase 12.5` en [SDD.md](SDD.md) §10.6 y [ROADMAP.md](ROADMAP.md))*.
- **Frontera explícita Web-Only (excluidos del móvil y de `/api/v1/*`):**
  - Ingesta masiva de horarios CSV (`5 MB`) y 150 PDFs (`50 MB` / transacción 60 s) en `horario/actions.ts` (excede el límite de `4.5 MB` / `15 s` de Vercel Serverless y no es apto para pantalla móvil).
  - Importador masivo de dependencias CSV/Excel en dos fases (`500` filas) en `dependencias/importar.ts`.
  - Las matrices masivas estilo Excel de 10 columnas permanecen en web; en móvil se adaptan a listas filtrables, fichas y descarga/compartir `.xlsx`.
- **Reglas operativas y de sesión móvil:**
  - **PWA instalable complementaria (`apps/web`, Fase 8 — `ACTOR 1` `F8.4b` implementada y ubicada en `apps/web`):** la web se publica también como PWA instalable (pantalla de inicio en Android/iOS/escritorio, `network-only` en rutas privadas y sin caché de datos autenticados) cubriendo el 100% de los flujos web, incluidos los Web-Only.
  - **Solo en línea (sin motor offline):** requiere buena conexión; tolera cortes breves con estados claros de red, reintento idempotente en escaneo QR y lote QR pre-firmado (8 tokens escalonados de 60 s).
  - **Política `debeCambiarClave`:** en móvil aplica **bloqueo duro** (`403 PASSWORD_CHANGE_REQUIRED`) hasta que el usuario cambie su clave inicial (cédula / `dependencia2026`), permitiendo únicamente cerrar sesión o actualizar la contraseña *(el backend incrementa `tokenVersion`, revoca `SesionMovil` y exige nuevo inicio de sesión en el cliente; el contrato mantiene `session?` opcional para una rotación futura)*.
  - **Notificaciones Push (FCM v1 / APNs) y tiempo real acotado:** soporte multi-dispositivo (sin sobrescribir sesiones ni filtrar notificaciones al cambiar de cuenta en teléfonos compartidos); las conexiones en tiempo real de Pusher Sandbox (tope 100 conexiones) se reservan exclusivamente a la pantalla activa de escáner/asistencia en vivo de `ADMIN`.
  - **Compatibilidad entre versiones de tienda:** control de versión mínima (`426` con pantalla de actualización obligatoria y acceso libre a la política de versiones/enlaces de tienda).

---

## 3. Criterios de Aceptación — Bloque A (Estado de Implementación y Pruebas)

> Los criterios cuentan con pruebas automatizadas en `tests/`.

1. `Directiva OP-A` puede crear y editar una reunión con `horaInicio`, `horaFin` y convocatoria filtrada (general, promoción, carrera, municipio o manual), quedando guardada una lista congelada de convocados. 
2. Si `Directiva OP-A` elimina una reunión con escaneos QR registrados, la reunión queda `CANCELADA` y los escaneos no se pierden.
3. Un `Becario` solo ve en su calendario las reuniones donde está convocado y sus apoyos Staff aprobados con el nombre de la **Dependencia**, sin controles de creación/edición/borrado.
4. Un `Becario` no tiene acceso a registrar horas ni a modificar `calificacion`/`comentario` en Servicio Social; el límite aceptado por registro es `0 < horas <= 500`.
5. `Directiva OP-A` no puede editar valoraciones de Staff ni Servicio Social pertenecientes a otras dependencias (solo lectura en UI y rechazo en servidor), pero sí puede valorar asignaciones propias de OP-A (dependencias marcadas como institucionales en `/dashboard/dependencias`).
6. Al editar `municipio` en el CRM de `Becario`, el valor prevalece y se sincroniza con el registro del módulo de Horario; se pueden consultar y registrar `nivelIngles` y promedios por semestre/corte.
7. **Servicio Social vs. Apoyos Staff (Fase 4 — mergeado en `main`):** cada becario puede tener **máximo una dependencia activa de Servicio Social** (`AsignacionDependencia`) con historial temporal de traslados en el mismo periodo (solo fechas pasadas/presentes en `America/Bogota`), mientras que puede prestar **Apoyos Staff** (`SolicitudStaffBecario`) en cualquier otra dependencia sin crear ni alterar su vínculo de Servicio Social. *(Los campos `fechaEfectiva`/`motivoCambio` ya están expuestos en `FormDependencia.tsx`.)*
8. **Ajustes UX por rol (Fase 4 — mergeado en `main`, evolucionados por Fase 5 §2.9):**
   - *Becarios:* QR visible en Inicio (`✓`); estadísticas de Staff fuera de *Conteo de horas* (`✓`); *Mis Excusas y Disciplina* con tarjetas superiores clicables (siempre clicables en Fase 5 §2.9 incluso en `0`), selector guiado de 2 pasos (`tipo → evento/jornada`) y desmontaje condicional de `FormExcusa` (`✓`); historial de asistencia junto al calendario en pestañas en `/dashboard/eventos` (`✓`).
   - *Dependencias:* atajo `"Hoy"` al registrar servicio social (`✓`); etiqueta `"Cantidad de horas realizadas"` sin `"(máx. 500)"` visible (`✓`); *Solicitudes Staff* en layout asimétrico con detección automática `valoracionPendiente`, badge `"Valoración pendiente"` y `<dialog>` ancho `1–5` (`✓`).
   - *Directiva OP-A:* prevención de doble envío en *Registrar seguimiento* (`✓`); columna `Dependencia` reemplazando `Estado` en CRM (`✓`); filtros tipo Excel en *Perfiles de dependencias* (`✓`); orden `Crear → Calendario → Reuniones activas` en `/dashboard/eventos` (`✓`); armonización visual de *Proyectos* y *Horario y Disponibilidad* (sin encabezado `"Becarios CUC"`) (`✓`); títulos `<h1>` alineados con `src/lib/permissions.ts` (`✓`).

---

## 4. Glosario Mínimo

- **OP-A / Directiva OP-A:** coordinación administrativa de la beca Opción Atlántico (`enum Rol.ADMIN`); también opera como dependencia receptora cuando asigna becarios a labores propias de la beca.
- **Becario:** estudiante beneficiario activo en el padrón principal del sistema.
- **Apoyo Staff:** asignación logística puntual de becarios a jornadas solicitadas por una dependencia (`SolicitudStaff` aprobada).
- **Jornada (`J1`, `J2`, ...):** bloque específico de fecha, hora inicio, hora fin y cupos dentro de una solicitud de Staff.
- **EX:** código de excusa justificada ante una inasistencia.

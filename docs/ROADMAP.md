# ROADMAP — Fases y Tareas Grandes (BecaTrack)

Vista macro de hacia dónde va el proyecto. Para el estado diario ver [CONTEXT.md](../CONTEXT.md); para detalle técnico ver [SDD.md](SDD.md).

---

## Fase 0 — Base operativa *(Completado)*
- [x] Auth multicapa, RBAC (`Directiva OP-A`, `Becario`, `Dependencia`) y sidebar colapsable.
- [x] CRM de becarios con filtros estilo Excel y vista detalle.
- [x] Horario y Disponibilidad con cruce de intervalos y prefiltro desde solicitudes de Staff.
- [x] Solicitudes de Staff multijornada con modal central, bandeja compacta y valoración 1–5 para Dependencias.
- [x] Eventos unificados con asistencia QR firmada y conteo de Apoyos Staff por cantidad.
- [x] Registro directo de Servicio Social y `/dashboard/metricas`.
- [x] Pusher Sandbox WebSockets y Expo Push Notifications.

---

## Fase 1 — Bloque A *(Completado — pendiente pruebas y commit)*
- [x] **Calendario de Reuniones y Apoyos Staff** (`CalendarioEventos.tsx` en `/dashboard/eventos`):
  - `Evento.horaFin`, `Evento.estado` (`ACTIVA | CANCELADA` conservando escaneos QR) y `editarEvento`.
  - Lista congelada de convocados (`EventoConvocado`) filtrable por general, promoción, carrera, municipio o selección manual.
  - Vista completa para `Directiva OP-A` (reuniones + jornadas Staff aprobadas) y vista filtrada para `Becario` (reuniones convocadas + Staff asignado con **Dependencia**).
- [x] **Servicio Social extendido** (`RegistroHoras`): `diasSemana`, `responsable`, `calificacion` (1–5), `comentario`, tope **500** h, `estado @default(APROBADO)` y regla OP-A como dependencia propia.
- [x] **CRM extendido** (`Becario`): `municipio` (fuente principal sincronizada hacia `Student`), `nivelIngles` y `PromedioAcademico` por semestre/corte (registro manual).

---

## Fase 2 — Bloque B *(Completado — pendiente pruebas y commit)*
- [x] **Periodo Académico Global (`PeriodoAcademico`):** gestión en `/dashboard/periodos` con periodo activo único y matriz de visibilidad por rol (`ADMIN`, `BECARIO`, `DEPENDENCIA`).
- [x] **Módulo Disciplinario (`/dashboard/disciplina`):** `Excusa` (`EX`) radicada por `Becario` con soporte privado en **Cloudflare R2 Free (10 GB, tope 9.5 GB en código)**, `LlamadoAtencion` al cerrar asistencia, `ActaCompromiso` al acumular 3 llamados por periodo y reversión automática a `ANULADA` ante excusa aprobada; visible para el becario.
- [x] **Importador Masivo de Dependencias:** carga CSV/Excel en dos fases (reutilizando `exceljs` / `csv-parse`) con resolución de duplicados **caso por caso** (omitir vs. actualizar).

---

## Fase 3 — Futuro / Hardening
- [ ] **Módulo de Proyectos:** gestión dedicada de proyectos de la beca con fechas de realización (integrables al calendario).
- [ ] **Lector automático de notas académicas:** carga de PDF/imagen por estudiante con extracción automática de notas por cortes.
- [ ] **Canales privados Pusher** y monitoreo de cuota Sandbox (o migración open-source tipo Soketi si se excede el plan).
- [ ] **Ampliación de `/dashboard/metricas`** con reportes y gráficas institucionales.
- [ ] Limpieza del modelo legacy `AsignacionStaff` y actualización de `README.md`.

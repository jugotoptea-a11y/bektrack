# CONTEXT.md — Bitácora Viva (BecaTrack)

**Última actualización:** 2026-12-18  
**Repositorio:** `C:\Users\sebas\Downloads\crm-op\bektrack` (`jugotoptea-a11y/bektrack`)  
**Estado actual:** **Fase 1 — Bloque A implementado** y verificado con `npx tsc --noEmit` (0 errores). Base de datos Neon sincronizada con `prisma db push`. Pendiente correr pruebas (cuando lo indiques), hacer commit y definir detalles técnicos de **Bloque B**.

---

## 1. Dónde quedamos

1. Se analizaron los Excels institucionales (`LIBRO_GENERAL.xlsx` y `SERVICIO_SOCIAL.xlsx`).
2. Se reorganizó la documentación en `README.md`, `CONTEXT.md`, `CHANGELOG.md`, `docs/PRD.md`, `docs/SDD.md` y `docs/ROADMAP.md`.
3. Se ejecutó `/egm-review` contra el código real (`prisma/schema.prisma`, `package.json`, `src/lib/*`, `src/modules/*`).
4. Se cerraron las **decisiones abiertas de Bloque A** mediante `/egm-brainstorm` y se actualizaron `docs/SDD.md` y `docs/ROADMAP.md`.

---

## 2. Decisiones cerradas en Bloque A

- **Calendario (`/dashboard/eventos`):**
  - `Directiva OP-A` ve reuniones (`Evento`) + jornadas `SolicitudStaff` aprobadas; crea, edita y cancela reuniones.
  - Eliminar reunión con escaneos QR marca `estado = CANCELADA` (preserva historial).
  - Audiencia de reuniones configurable (general, promoción, carrera, municipio o manual) guardada como **lista congelada** (`EventoConvocado`).
  - `Becario` solo lee reuniones donde fue convocado + apoyos Staff aprobados mostrando la **Dependencia**.
- **Servicio Social (`RegistroHoras`):**
  - `BECARIO` **no** carga horas; cargan `DEPENDENCIA` y `Directiva OP-A` (para sus propios becarios).
  - `calificacion` (1–5) y `comentario` los escribe la dependencia solicitante (incluida OP-A si el servicio es para sí misma).
  - Tope técnico por registro: **500** horas; `estado @default(APROBADO)`.
- **Valoraciones Staff (`Directiva OP-A`):** OP-A valora su propio Staff; sobre el Staff de otras dependencias solo visualiza en **solo lectura** (rechazo `403` en servidor).
- **CRM (`Becario`):** `Becario` es el término principal; `Becario.municipio` manda y sincroniza hacia `Student.municipio`; `nivelIngles` y `PromedioAcademico` por semestre/corte (manual).
- **Fuente única de Staff:** `SolicitudStaffBecario` (`estado === 'APROBADA'`); `AsignacionStaff` queda obsoleta.
- **Diferido a Fase 3 (Futuro):** módulo de **Proyectos** y **lector automático de documentos de notas** (PDF/imagen/OCR).

---

## 3. Reglas y restricciones vigentes

- **Aislamiento de trabajo:** todo cambio se hace únicamente en `C:\Users\sebas\Downloads\crm-op\bektrack`.
- **Herramientas:** solo open-source *(excepción activa: Pusher Sandbox SaaS implementado en `src/lib/pusher.ts`)*.
- **Commits:** mensajes en inglés.
- **Pruebas:** ejecutar tests únicamente cuando se solicite o como parte de un plan aprobado.

---

## 4. Próximo paso

1. Validar visualmente Bloque A y, cuando indiques, ejecutar la suite de pruebas y commit en inglés.
2. Definir detalles técnicos y pasar a **Fase 2 — Bloque B** (`Excusa`, `LlamadoAtencion`, `ActaCompromiso` e importador masivo CSV/Excel de dependencias).

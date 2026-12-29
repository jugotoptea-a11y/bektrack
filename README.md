# BECATRACK: Plataforma Web, PWA y Móvil de Gestión de Becarios CUC

![CI](https://github.com/jugotoptea-a11y/bektrack/actions/workflows/ci.yml/badge.svg)

**BECATRACK** es la plataforma de gestión de becarios de la **Universidad de la Costa (CUC)** construida en **Next.js 15 (App Router) + React 19 + TypeScript + Prisma 6 + Auth.js v5** sobre **PostgreSQL 16 (Neon)** y almacenamiento privado en **Cloudflare R2**, desplegada en **Vercel** con tres roles (**ADMIN**, **BECARIO**, **DEPENDENCIA**), diseño inspirado en **Atomic CRM** bajo el **Manual Normativo de Marca CUC**, organizada en un **monorepo `pnpm@9`** (`apps/web` PWA instalable + `apps/mobile` Expo SDK 54 + `packages/contracts` Zod puro).

🌐 **Documentación operativa:**
- **Producción actual:** **Vercel + Neon + Cloudflare R2** *(monorepo `pnpm@9` con `Root Directory = apps/web` en Vercel)*.

## Documentación del proyecto

| Archivo | Propósito |
| :--- | :--- |
| [CONTEXT.md](CONTEXT.md) | Bitácora viva: dónde quedaste, bloqueos y próximo paso |
| [CHANGELOG.md](CHANGELOG.md) | Historial corto de lo que ya se terminó |
| [docs/PRD.md](docs/PRD.md) | Requerimientos, casos de uso, roles y alcance |
| [docs/SDD.md](docs/SDD.md) | Arquitectura y diseño técnico detallado |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Fases y tareas grandes (Bloque A, Bloque B y Fases 8–12) |
| [docs/MOBILE_RELEASE.md](docs/MOBILE_RELEASE.md) | Guía operativa EAS, Google Play, Apple App Store, push y compliance |

---

## Proyectos y calendario de Fase 3

- `/dashboard/proyectos` reúne proyectos, equipo, etapas, evidencias y tareas. Directiva OP-A administra el módulo. Los becarios consultan sus proyectos no archivados según su membresía y rol.
- El progreso oficial se calcula con etapas aprobadas. La ficha muestra por separado revisiones, rechazos y tareas vencidas. El cierre con etapas pendientes requiere justificación.
- La ficha permite imprimir y exportar Excel. Las evidencias privadas se descargan mediante una ruta autenticada. El calendario `/dashboard/eventos` admite `?proyecto=<id>`. Las dependencias solo consultan sus jornadas de Staff aprobadas.
- `/dashboard/proyectos/carga` y `/dashboard/metricas` presentan la carga y los indicadores de proyectos a Directiva OP-A.
- Pusher usa canales privados para los reportes de asistencia. Sin configuración o conexión disponible, el reporte utiliza refresco periódico. Los registros de publicaciones son contadores locales por instancia y día UTC. Consulta el panel de Pusher para el consumo global y las conexiones del plan.
- El lector automático de notas queda fuera de esta entrega. Los extras v2 de proyectos quedan sujetos a necesidades de uso documentadas.

---

## 1. Galería Visual y Arquitectura de Seguridad (`docs/img/`)


### 1.1. Identidad Institucional, Acceso y Panel Principal (`ADMIN`)


#### Portada Institucional (`/`)
Landing page pública renderizada en el servidor (**React Server Components**) bajo el **Manual Normativo de Marca CUC**:
* **Tipografía auto-hospedada (`next/font/local`):** Carga `RedHatDisplay-Variable.woff2` (`400..800`) desde el propio repositorio en `apps/web/src/app/layout.tsx`, eliminando peticiones externas a Google Fonts durante el build en CI/CD y garantizando **CLS (Cumulative Layout Shift) = 0**.
* **Tokens de diseño institucionales (`apps/web/src/app/globals.css`):** Variables CSS nativas sobre **Tailwind CSS v4** (`--cuc-auburn: #a3161a`, `--cuc-satin-gold: #c9a227`, `--cuc-gold: #fcd116`, `--cuc-forest-green: #078930`).

![Landing Page Institucional BECATRACK](docs/img/01-landing.jpg)


#### Autenticación Multicapa y Protección Anti-Fuerza Bruta (`/login`)
El flujo de inicio de sesión implementa defensa en profundidad entre `apps/web/src/auth.ts`, `apps/web/src/lib/acceso.ts` y `apps/web/src/lib/limite-intentos.ts`:
* **Rate Limiting Persistente en PostgreSQL (`MAX_FALLOS = 5`, `BLOQUEO_MS = 15 min`):** Persiste los intentos fallidos en la tabla `IntentoLogin` (`apps/web/src/lib/limite-intentos.ts`, operaciones `async` transaccionales aptas para despliegues serverless multi-instancia en Vercel), bloqueando temporalmente el identificador tras 5 fallos consecutivos y limpiando ventanas expiradas automáticamente.
* **Mitigación de enumeración y ataques de tiempo:** `buscarUsuario()` agrupa los hashes únicos de `bcryptjs` y los evalúa en paralelo antes de filtrar candidatos, manteniendo una sesión **JWT firmada de 8 horas** con `AUTH_SECRET`.
* **Resolución polimórfica de credenciales:** Permite acceso unificado para el administrador único (`login === 'admin'`, garantizado por índice parcial `Usuario_admin_activo` en PostgreSQL), becarios (`Usuario.email`) y las 70 dependencias activas (`Dependencia.email`).


![Inicio de Sesión BECATRACK](docs/img/02-login.jpg)


#### Panel Principal del Administrador y Guardas RBAC (`/dashboard`)
Doble barrera de autorización (**Edge Middleware + Server Guards**):
1. **Capa Edge (`apps/web/src/middleware.ts` + `apps/web/src/auth.config.ts`):** Intercepta toda ruta `/dashboard/:path*`, traduce el `pathname` al módulo mediante `moduloDeRuta()` y verifica `puede(rol, modulo)` antes de renderizar.
2. **Capa Servidor (`apps/web/src/lib/guards.ts` + `apps/web/src/lib/estado-usuario.ts`):** Cada página y Server Action invoca `requireModule(modulo)`, que valida en vivo el estado de la cuenta (`activo`, `debeCambiarClave`, `dependenciaActiva`) con deduplicación de promesas en vuelo (`enVuelo`) y caché local de 60 segundos **solo fuera de Vercel** (`process.env.VERCEL !== '1'`; en serverless consulta BD directamente).


![Panel Principal Administrador](docs/img/03-dashboard-admin.jpg)

---

### 1.2. Módulos Operativos: Motor de Disponibilidad, Asistencia QR Criptográfica y Cruce de Staff


#### Motor de Horario y Disponibilidad (`/dashboard/horario`)
Subsistemas de ingesta documental y consulta de intersección de intervalos en `apps/web/src/modules/horario/actions.ts`:
* **Indexación numérica de intervalos (`hora_inicio_min`, `hora_fin_min`):** Cada bloque académico se normaliza a minutos desde la medianoche (ej. `06:30` → `390`, `08:30` → `510`) y se indexa mediante el índice compuesto B-Tree `@@index([dia, hora_inicio_min, hora_fin_min])` en PostgreSQL (`Schedule`), permitiendo evaluar colisiones de horario $\mathcal{O}(\log N)$ con la condición `hora_inicio_min < finSolicitado AND hora_fin_min > inicioSolicitado`.
* **Ingesta masiva CSV y parsing de PDFs (`csv-parse` + `pdf-parse`):** Soporta cargas con topes explícitos en `apps/web/src/modules/horario/actions.ts` (`5 MB` por CSV, hasta `150` PDFs / `5 MB` c/u / `50 MB` total, validación de cabecera `%PDF-`), *chunking* de 200 en `applyStudentsCsv`, prioridad de cruce exacto por `ID_Estudiante` (rechaza empates ambiguos por nombre), validación `horaFinMin > horaInicioMin` y reemplazo acotado por `(studentId, periodo)`.

![Horario y Disponibilidad de Becarios CUC](docs/img/04-horario-disponibilidad.jpg)

#### Asistencia con Código QR Dinámico Firmado con HMAC-SHA256 (`/dashboard/eventos`)
Implementación de credenciales efímeras anti-suplantación en `apps/web/src/modules/asistencia/token.ts` y `resumen.ts`:
* **Firma criptográfica v2 y ventana de validez (`VIGENCIA_TOKEN_MS = 60 s`):** El código QR del becario no expone el documento; serializa `<becarioId>.<nbfMs>.<expMs>.<hmac>` firmado con `QR_SIGNING_SECRET` (tolerancia de reloj `5 s`, generación en lote de 8 tokens escalonados vía `emitirLoteTokensQr` y verificación de respaldo legacy de 3 partes con `AUTH_SECRET`) y validado con comparación en tiempo constante (`crypto.timingSafeEqual`), rechazando tokens alterados (`motivo: 'firma'`), prematuros (`motivo: 'no_vigente'`) o expirados (`motivo: 'vencido'`).
* **Idempotencia e integridad referencial:** La restricción única compuesta `@@unique([eventoId, becarioId, tipo])` garantiza a nivel de motor PostgreSQL que cada becario registre como máximo un evento `INICIO` y un evento `FIN` por reunión (y `procesarEscaneoQr` rechaza eventos `CANCELADA`), calculando automáticamente el estado (`COMPLETA`, `PARCIAL`, `AUSENTE`), las horas redondeadas a media hora (`horasEntre()`) y el reporte descargable en `.xlsx` vía `ExcelJS` (`/dashboard/eventos/[id]/exportar`).

![Módulo de Asistencia y Escáner QR](docs/img/05-asistencia-qr.png)

#### Solicitudes de Apoyo Staff Multijornada (`/dashboard/solicitudes-staff`)
Flujo transaccional entre las 70 dependencias CUC y la coordinación de becas (`apps/web/src/modules/solicitudes-staff/`):
* **Modelado maestro-detalle por jornadas (`SolicitudStaff` → `SolicitudStaffJornada` → `SolicitudStaffBecario`):** Permite que una dependencia estructure múltiples bloques de fecha y hora en una misma solicitud y que el administrador asigne becarios verificados desde el motor de disponibilidad bajo la restricción `@@unique([solicitudId, jornadaId, becarioId])`.

```mermaid
sequenceDiagram
    autonumber
    participant Dep as Dependencia CUC
    participant SA as Server Actions (Next.js 15)
    participant PG as PostgreSQL 16 (Prisma)
    participant Adm as Coordinación (ADMIN)
    participant Bec as Becario

    Dep->>SA: Crea SolicitudStaff con N jornadas (fecha, horaInicio, horaFin, cupos)
    SA->>PG: INSERT SolicitudStaff + SolicitudStaffJornada (estado: PENDIENTE)
    Adm->>SA: Consulta disponibilidad en /dashboard/horario (día + rango en minutos)
    SA->>PG: SELECT Student WHERE NOT EXISTS Schedule solapado (índice B-Tree)
    Adm->>SA: Aprueba solicitud pegando becarios seleccionados por jornada
    SA->>PG: Transacción: UPDATE EstadoSolicitudStaff=APROBADA + INSERT SolicitudStaffBecario
    Bec->>SA: Consulta /dashboard/apoyos-staff y /dashboard/eventos (QR HMAC-SHA256)
```

![Solicitudes de Apoyo Staff por Dependencias](docs/img/06-solicitudes-staff.jpg)

---

### 1.3. Navegación RBAC, Eliminación de Consultas N+1 y Motor de Semáforo de Tareas

#### Menú Lateral Dinámico Filtrado por Rol (`apps/web/src/components/layout/Sidebar.tsx`)
El componente `Sidebar` y su contenedor cliente `SidebarShell.tsx` proyectan en tiempo de renderizado únicamente las rutas autorizadas en la fuente única de verdad `PERMISOS[rol]` (`apps/web/src/lib/permissions.ts`):
* **`ADMIN` (12 módulos, agrupados en *Seguimiento*, *Operación* y *Administración*):** `dashboardMetricas` (`Métricas`), `crm`, `horario`, `eventos`, `conteoHoras`, `registroHoras`, `dependencias`, `solicitudesStaff`, `disciplina`, `periodos`, `proyectos` y `tareas`.
* **`BECARIO` (5 módulos):** `conteoHoras`, `eventos`, `apoyosStaff`, `disciplina` y `proyectos`.
* **`DEPENDENCIA` (3 módulos):** `registroHoras` (acotado por `AsignacionDependencia`), `solicitudesStaff` y `eventos` (*Calendario de Staff* en solo lectura).
* **Agregación sin N+1 en Conteo de Horas (`apps/web/src/modules/horas/queries.ts`):** En lugar de ejecutar $3 \times N$ consultas por cada becario del padrón, `resumenHorasListado()` ejecuta exactamente **3 consultas en paralelo (`Promise.all`)** usando `db.registroHoras.groupBy({ by: ['becarioId'], _sum: { horas: true } })` y `db.solicitudStaffBecario.groupBy({ by: ['becarioId'], _count: { id: true } })` sobre solicitudes `APROBADA`, cruzando los totales en memoria con mapas Hash $\mathcal{O}(1)$ (sin sumar `AsignacionStaff` legacy).

<p align="center">
  <img src="docs/img/07-sidebar-rbac.png" alt="Sidebar Institucional RBAC" width="280" />
</p>

#### Tablero de Tareas con Algoritmo de Semáforo Determinista (`/dashboard/tareas`)
Función pura y testeada unitariamente en `apps/web/src/modules/tareas/semaforo.ts` (`colorSemaforo(fechaLimite, estado, hoy)`):
* **Regla de evaluación temporal ($\Delta t = \lceil (\text{fechaLimite} - \text{hoy}) / 86\,400\,000 \rceil$):**
  * 🟢 **Verde (`#078930` — Forest Green CUC):** `estado === 'COMPLETADA'` o $\Delta t > 3$ días restantes.
  * 🟡 **Amarillo (`#FCD116` — Gold CUC):** Tarea activa con $0 \le \Delta t \le 3$ días hasta el vencimiento.
  * 🔴 **Rojo (`#A3161A` — Auburn CUC):** Tarea vencida ($\Delta t < 0$) aún no completada.

![Tablero de Tareas Pendientes en Semáforo](docs/img/08-tareas-semaforo.png)

---

## 2. Getting Started

### Requisitos
* **Node.js 20 LTS** o superior (verificado en v22), **Git**, **pnpm 9** (para el monorepo `apps/web` + `apps/mobile` + `packages/contracts`) y una cuenta gratuita en **Neon** ([neon.tech](https://neon.tech)) con PostgreSQL 16.
* Almacenamiento **Cloudflare R2** para soportes privados de `Excusa`, `ActaCompromiso` y `ProyectoArchivo` (cuota compartida de 9.5 GB: 2 GB Disciplina / 7.5 GB Proyectos).

### Instalación paso a paso (Monorepo `pnpm@9`)

```bash
git clone https://github.com/jugotoptea-a11y/bektrack.git
cd bektrack
cp apps/web/.env.example apps/web/.env   # completar DATABASE_URL, DIRECT_URL (Neon) y AUTH_SECRET
pnpm install
pnpm db:migrate
pnpm db:seed
pnpm dev:web
```

### Arquitectura Monorepo (`pnpm@9`, Fases 8–12)

El repositorio está organizado como un monorepo `pnpm@9` (`pnpm-workspace.yaml` + `.npmrc` aislado + `eslint.boundaries.mjs`):
* `apps/web` (`@becatrack/web`): único backend + app web Next.js 15 + **PWA instalable** en Vercel (`Root Directory = apps/web`).
* `apps/mobile` (`@becatrack/mobile`): app móvil nativa **Expo SDK 54** (Expo Router, `StyleSheet` nativo con tokens CUC, `SecureStore`, `@tanstack/react-query`, `expo-notifications`).
* `packages/contracts` (`@becatrack/contracts`): **20 módulos** de esquemas y tipos puros con **`zod@3.24.2`** (`enums`, `errors`, `common`, `permissions`, `auth`, `push`, `meta`, `asistencia`, `horas`, `staff`, `disciplina`, `proyectos`, `archivos`, `dependencias`, `crm`, `periodos`, `tareas`, `semaforo`, `metricas`, `horario`), sin Prisma, Node ni Tailwind.

> **PWA instalable (Fase 8, `ACTOR 1` — en `apps/web/`):** incluye `apps/web/src/app/manifest.ts`, `apps/web/src/app/offline/page.tsx`, `apps/web/src/components/pwa/PwaRegister.tsx`, íconos `apps/web/public/icons/*` y `apps/web/public/sw.js` estrictamente **`network-only`** para `/api/*`, `/dashboard/*` y URLs prefirmadas de R2 (sin cachear datos autenticados ni PII).

### Pruebas móviles por LAN o túnel (Expo)

La API `/api/v1/*` completa de Olas 1–3 y la app móvil Expo para los 3 roles (`BECARIO`, `DEPENDENCIA`, `ADMIN`) están implementadas en `apps/web/src/app/api/v1/**` y `apps/mobile/app/**` *(ver [docs/MOBILE_RELEASE.md](docs/MOBILE_RELEASE.md) para builds EAS y publicación en tiendas)*:
1. Levanta el backend web escuchando en tu red local (`pnpm dev:web` en `http://<TU_IP_LAN>:3000`).
2. Configura `EXPO_PUBLIC_API_URL=http://<TU_IP_LAN>:3000` (o la URL HTTPS de un túnel seguro como `cloudflared` / `ngrok` si pruebas fuera de la misma red Wi-Fi) e inicia con `pnpm dev:mobile`.
3. Para notificaciones push remotas (FCM v1 / APNs), utiliza un **EAS Development Build** (`apps/mobile/eas.json` perfil `development`), ya que Expo Go omite el registro remoto de push en SDK 54.

### Cuentas y carga de datos

Para ejecutar `pnpm db:seed`, configura `DATABASE_URL` con la base de destino, `HORARIO_DATABASE_URL` con la fuente de horario-app y `BECATRACK_ADMIN_PASSWORD` con la clave del administrador. La carga puede repetirse. Informa cuántos becarios necesitan corregir su correo. Sus fichas y horarios se conservan.

| Rol | Usuario | Contraseña |
| --- | --- | --- |
| Administración | admin | Clave configurada |
| Becario | Correo del padrón | Documento completo |
| Dependencia | Correo registrado | Clave inicial asignada o la definida por administración |

---

## 3. Build, Verificación y Despliegue (Vercel + Neon + Cloudflare R2)

```bash
pnpm prisma:validate  # Valida apps/web/prisma/schema.prisma
pnpm typecheck        # TypeScript en contracts, web y mobile
pnpm lint             # ESLint + reglas de frontera monorepo
pnpm test             # Vitest en @becatrack/contracts y @becatrack/web
pnpm build:web        # prisma generate && next build en apps/web
pnpm db:deploy        # Aplica migraciones pendientes usando DIRECT_URL en Neon
```

* **Producción:** **Vercel** ejecuta el build y sirve `Next.js 15` (App Router, Server Actions y Route Handlers). Las migraciones de Prisma se aplican manualmente con `DIRECT_URL` (`pnpm --filter @becatrack/web exec prisma migrate status` y `pnpm db:deploy`) preservando índices parciales (`"AsignacionDependencia_becario_activa_key"`, `"ProyectoMiembro"` y `"Usuario_admin_activo"`).
* **Almacenamiento privado:** **Cloudflare R2** almacena soportes de excusas, actas PDF y evidencias de proyectos (en Fases 8–12 con subidas/descargas prefirmadas SigV4 y `staging/` con lifecycle de 24 h).
* **Variables clave en Vercel:** `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `AUTH_URL`, credenciales `R2_*`, `PUSHER_*` y (Fases 8+) `MOBILE_JWT_SECRET`, `QR_SIGNING_SECRET`, `EXPO_ACCESS_TOKEN`.

---

## 4. Arquitectura de Producción (Vercel + Neon + Cloudflare R2)

```mermaid
flowchart TD
    W["Navegador / PWA (apps/web)"] -->|"HTTPS"| V["Vercel (Next.js 15 App Router + /api/v1/*)"]
    M["App Móvil Expo (apps/mobile)"] -->|"HTTPS Bearer JWT + /api/v1/*"| V
    V -->|"Prisma 6 (pooler / DIRECT_URL)"| N[("Neon PostgreSQL 16")]
    V -->|"SigV4 / SDK"| R2[("Cloudflare R2 (2 GB Disciplina / 7.5 GB Proyectos)")]
    M -->|"PUT/GET prefirmado (0 egress Vercel)"| R2
    V -->|"after() -> Expo Push Service"| P["FCM v1 / APNs"]
    V -->|"private-* (solo escáner ADMIN)"| PU["Pusher Sandbox"]
```

### Servicios de Infraestructura y Justificación

| Componente | Servicio | Función |
| :--- | :--- | :--- |
| **Aplicación web, PWA y API** | **Vercel** | SSR, Server Actions, PWA instalable (`network-only` en rutas autenticadas) y API `/api/v1/*` sin tercer proyecto backend. |
| **Base de datos** | **Neon PostgreSQL 16** | Base de datos serverless con migraciones incrementales aplicadas vía `DIRECT_URL`. |
| **Archivos privados** | **Cloudflare R2** | Excusas, actas PDF y evidencias de proyectos con cuota atómica en BD (`pg_advisory_xact_lock`). |
| **Tiempo real** | **Pusher Sandbox** | Actualizaciones en vivo del escáner/asistencia QR de `ADMIN` sobre canales `private-*`. |
| **Push móvil** | **Expo Push (FCM v1 / APNs)** | Notificaciones multi-dispositivo (`DispositivoPush`) ejecutadas fuera del path crítico vía `after()`. |
| **Cliente móvil** | **Expo SDK 54 (`apps/mobile`)** | App nativa para `BECARIO`, `DEPENDENCIA` y `ADMIN` compartiendo `@becatrack/contracts`. |
| **CI** | **GitHub Actions (`ci.yml`)** | Monorepo `pnpm@9` en `[dev, main]`: jobs `prisma-guard` (anti-`DROP INDEX` + `prisma validate`), `contracts`, `web` y `mobile`. |

---

## 5. Estructura del Proyecto, Matriz de Roles y Flujo (Criterio 8)

```text
bektrack/
├─ .github/
│  ├─ workflows/ci.yml              # CI monorepo pnpm@9 (prisma-guard, contracts, web, mobile)
│  └─ CODEOWNERS
├─ packages/
│  └─ contracts/                    # @becatrack/contracts (Zod puro: 20 módulos de dominio/auth/push/meta/permisos + tests)
├─ apps/
│  ├─ mobile/                       # @becatrack/mobile (Expo SDK 54, Expo Router, tokens CUC, api-client, auth-store, push-client, media-compress, r2-upload, pusher-client, deep-links, crash-reporting, share-export, dates)
│  └─ web/                          # @becatrack/web (Next.js 15 App Router + PWA + API /api/v1/*)
│     ├─ prisma/
│     │  ├─ schema.prisma           # modelo relacional PostgreSQL 16 (31 modelos y 16 enums)
│     │  ├─ migrations/             # 16 migraciones SQL incrementales versionadas (#13–#16 por verificar/aplicar en Neon)
│     │  ├─ seed.ts                 # sincronización idempotente de padrón, horarios y dependencias
│     │  └─ seed-store-review.ts    # cuentas demo para revisión de tiendas (ver Fase 12.5 D12.3)
│     ├─ public/                    # estáticos: logo institucional CUC / Opción Atlántico, sw.js e íconos PWA (public/icons/*)
│     ├─ src/
│     │  ├─ app/
│     │  │  ├─ layout.tsx           # componente raíz (html, body, fuente local Red Hat Display, themeColor y PwaRegister)
│     │  │  ├─ globals.css          # Tailwind v4 y tokens del Manual de Marca CUC (#A3161A)
│     │  │  ├─ manifest.ts          # Web App Manifest (PWA instalable)
│     │  │  ├─ offline/             # página de respaldo sin conexión (/offline)
│     │  │  ├─ privacidad/          # política de privacidad pública (/privacidad)
│     │  │  ├─ soporte/             # soporte institucional y gestión de cuenta (/soporte)
│     │  │  ├─ page.tsx             # landing page pública
│     │  │  ├─ login/               # formulario de acceso + Server Action
│     │  │  ├─ api/                 # NextAuth, API /api/v1/* (78 rutas), soportes R2, actas PDF/Excel, archivos/exportación proyectos y Pusher
│     │  │  └─ (dashboard)/
│     │  │     ├─ layout.tsx        # Sidebar + verificación de sesión en servidor
│     │  │     └─ dashboard/        # paneles por rol (metricas, crm, horario, eventos, apoyos-staff, conteo-horas, registro-horas, dependencias, solicitudes-staff, disciplina, periodos, proyectos, tareas, cuenta)
│     │  ├─ components/             # calendario/, proyectos/, pwa/PwaRegister.tsx, ui/, layout/
│     │  ├─ modules/                # lógica de negocio, consultas, servicios y Server Actions por módulo
│     │  ├─ lib/                    # db.ts (v14-mobile-auth-push), permissions.ts (re-exporta @becatrack/contracts), guards.ts, api-guards.ts, api-v1.ts, archivos-privados.ts, service-result.ts, mobile-auth.ts, acceso.ts, estado-usuario.ts, limite-intentos.ts, logger.ts, post-response.ts, fechas.ts, proyecto-fechas.ts, periodo.ts, excel-seguro.ts, tabla-orden.ts, r2.ts, r2-quota.ts, pusher.ts, pusher-auth.ts, expo-push.ts, push-transport.ts, proyectos-etiquetas.ts
│     │  ├─ auth.config.ts          # configuración Auth.js compatible con Edge
│     │  ├─ auth.ts                 # proveedor Credentials con Prisma y bcrypt
│     │  └─ middleware.ts           # protección Edge en /dashboard/:path*
│     ├─ tests/                     # 21 suites de pruebas unitarias Vitest
│     ├─ .env.example               # plantilla de variables de entorno
│     ├─ next.config.ts             # cabeceras HTTP, transpilePackages, serverExternalPackages y bodySizeLimit 10MB
│     ├─ vercel.json                # regiones (`cle1`) y `maxDuration: 15` en `/api/**`
│     └─ vitest.config.ts           # configuración del runner de pruebas unitarias
├─ docs/                            # PRD.md, SDD.md, ROADMAP.md, MOBILE_RELEASE.md e img/
├─ eslint.boundaries.mjs            # fronteras de importación entre contracts, web y mobile
├─ pnpm-workspace.yaml              # definición de workspaces pnpm@9
├─ .npmrc                           # node-linker=isolated, shamefully-hoist=false
├─ package.json                     # scripts raíz del monorepo
└─ README.md
```

### Matriz de Roles (`src/lib/permissions.ts`)

| Módulo | Admin | Becario | Dependencia | En este proyecto |
| :--- | :---: | :---: | :---: | :--- |
| **Métricas** (`/dashboard/metricas`) | Sí | No | No | Construido |
| **CRM de becarios** (`/dashboard/crm`) | Sí | No | No | Construido |
| **Horario y Disponibilidad** (`/dashboard/horario`) | Sí | No | No | Carga CSV/PDF y disponibilidad |
| **Reuniones, Eventos y QR** (`/dashboard/eventos`) | Sí | Sí (lectura + QR) | Sí (*Calendario de Staff*) | Rama exhaustiva por rol |
| **Apoyos Staff** (`/dashboard/apoyos-staff`) | No | Sí | No | Turnos asignados al becario |
| **Conteo de horas sociales** (`/dashboard/conteo-horas`) | Sí | Sí (solo las suyas) | No | Construido |
| **Registro de horas sociales** (`/dashboard/registro-horas`) | Sí (`esInstitucional`) | No | Sí | Registro directo, tope 500 h |
| **Dependencias activas** (`/dashboard/dependencias`) | Sí | No | No | CRUD + importador CSV/Excel |
| **Solicitudes Staff** (`/dashboard/solicitudes-staff`) | Sí | No | Sí | Multijornada + valoración 1–5 |
| **Excusas y Disciplina** (`/dashboard/disciplina`) | Sí | Sí (propias) | No | Soportes privados R2 |
| **Periodos académicos** (`/dashboard/periodos`) | Sí | No | No | Periodo activo y visibilidad |
| **Proyectos** (`/dashboard/proyectos`) | Sí | Sí (activos) | No | MVP + v1.1 (4 pestañas) |
| **Tareas pendientes** (`/dashboard/tareas`) | Sí | No | No | Tablero semáforo interno |

---

## 6. Modelo Entidad-Relación (PostgreSQL 16 + Prisma 6) y Suite de Calidad

### 6.1. Esquema Relacional (`prisma/schema.prisma`)

El esquema relacional sobre PostgreSQL 16 + Prisma 6 cuenta con **31 modelos**, **16 enumeraciones** y **16 migraciones SQL versionadas** (`#13/#14/#15/#16` por verificar/aplicar en Neon en `Gate 0`) organizados por dominio (`Usuario`, `Becario`, `Dependencia`, `AsignacionDependencia`, `Seguimiento`, `PromedioAcademico`, `PeriodoAcademico`, `RegistroHoras`, `SolicitudStaff`, `SolicitudStaffJornada`, `SolicitudStaffBecario`, `Evento`, `EventoConvocado`, `Escaneo`, `Excusa`, `LlamadoAtencion`, `ActaCompromiso`, `ActaLlamado`, `Tarea`, `Proyecto`, `ProyectoMiembro`, `ProyectoEtapa`, `ProyectoArchivo`, `ProyectoTarea`, `Student`, `Schedule`, `AsignacionStaff` legacy, y los 4 modelos de Fase 8: `SesionMovil`, `DispositivoPush`, `IntentoLogin` y `UploadIntentR2`).

### 6.2. Cobertura de Pruebas Unitarias (`Vitest`) y Cabeceras de Seguridad HTTP

La suite automatizada consta de **21 archivos de prueba** en `apps/web/tests/` (incluyendo `permissions`, `limite-intentos`, `dependencias`, `semaforo`, `asistencia`, `cierre-tecnico`, `auditoria-hallazgos`, `tabla-orden`, `proyectos`, `disciplina-actas`, `api-v1-auth-push`, `api-v1-ola1`, `api-v1-ola2`, `api-v1-ola3` y `contracts-parity`) más `packages/contracts/tests/contracts.test.ts`, ejecutados vía `pnpm test` y en el pipeline `CI` (`.github/workflows/ci.yml`).

Adicionalmente, `apps/web/next.config.ts` inyecta cabeceras de endurecimiento HTTP:
* En `/sw.js`: `Content-Type: application/javascript; charset=utf-8`, `Cache-Control: no-cache, no-store, must-revalidate` y `Service-Worker-Allowed: /`.
* En todas las rutas (`/:path*`):
  * `X-Frame-Options: DENY` (mitigación de Clickjacking)
  * `X-Content-Type-Options: nosniff` (prevención de MIME-sniffing)
  * `Referrer-Policy: strict-origin-when-cross-origin`
  * `Permissions-Policy: camera=(self), microphone=(), geolocation=()` (habilita cámara exclusivamente en el propio origen para el lector QR de asistencia)
  * `poweredByHeader: false` (oculta la huella `X-Powered-By: Next.js`)

---

## 7. Flujo de Contribución (Gitflow y Conventional Commits)

* **Ramas:** `main` (producción), `dev` (integración), `work/<integrante>`, `feature/<modulo>-<descripcion>`, `fix/<descripcion>`.
* **Conventional Commits:** `feat(crm): listar becarios con buscador`, `feat(tareas): calcular color del semaforo por fecha limite`, `test(permisos): cubrir accesos del rol dependencia`.
* **Pull Requests:** Validación de `lint`, `test` y `build` en GitHub Actions y aprobación por otro integrante del equipo.

---

## 8. Equipo de Desarrollo y Distribución Modular

| Integrante | Usuario GitHub | Rol en el Proyecto | Módulos y Subsistemas a Cargo |
| :--- | :--- | :--- | :--- |
| **Sebastián Barrios** | [@jugotoptea-a11y](https://github.com/jugotoptea-a11y) | **Arquitectura, Base de Datos (Prisma) & DevOps (CI/CD)** | Configuración raíz (`next.config.ts`, `package.json`, `vitest.config.ts`), modelo relacional PostgreSQL (`prisma/schema.prisma`, migraciones SQL, `seed.ts`) y pipeline GitHub Actions (`ci.yml`) sobre Vercel + Neon + R2. |
| **Gabriel Arenas** | [@SearchGabx](https://github.com/SearchGabx) | **Seguridad, Autenticación (Auth.js v5) & Layout CUC** | Autenticación JWT (`src/auth*`, `src/middleware.ts`), guardas RBAC (`permissions.ts`, `guards.ts`, `acceso.ts`), rate limiting (`limite-intentos.ts`), `Sidebar`, `/login`, `/dashboard/cuenta` y pruebas de seguridad. |
| **Leandro Mendoza** | [@maruchan38](https://github.com/maruchan38) | **Módulos de CRM de Becarios & Dependencias CUC** | Directorio y ficha individual del becario (`/dashboard/crm`, bitácora de seguimientos), administración de las 70 dependencias CUC (`/dashboard/dependencias`), asignación de becarios y pruebas unitarias de dependencias. |
| **Jesús Estrada** | [@jestradam211](https://github.com/jestradam211) | **Módulos de Horas Sociales, Staff, Solicitudes & Tareas** | Consultas agregadas sin N+1 y flujo de horas (`modules/horas`), solicitudes multijornada (`modules/solicitudes-staff`) y tablero en semáforo (`modules/tareas`). |
| **Laura Truyol** | [@Laura-Truyol](https://github.com/Laura-Truyol) | **Módulos de Horario/Disponibilidad & Asistencia QR** | Motor de disponibilidad e ingesta CSV/PDF (`modules/horario`), tokens QR firmados con HMAC-SHA256 (`modules/asistencia`), escáner en vivo, exportación `.xlsx` con ExcelJS y pruebas unitarias de firma QR.

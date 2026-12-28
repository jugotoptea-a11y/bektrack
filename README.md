# BECATRACK: SaaS de Gestión de Becarios CUC

![CI](https://github.com/jugotoptea-a11y/bektrack/actions/workflows/ci.yml/badge.svg)
![Deploy](https://github.com/jugotoptea-a11y/bektrack/actions/workflows/deploy.yml/badge.svg)

**BECATRACK** es un SaaS de gestión de becarios de la **Universidad de la Costa (CUC)** construido en **Next.js 15 (App Router) + React 19 + TypeScript + Prisma 6 + Auth.js v5** sobre **PostgreSQL 16** (Neon en desarrollo local y Amazon RDS en producción), con tres roles (**ADMIN**, **BECARIO**, **DEPENDENCIA**), diseño inspirado en **Atomic CRM** aplicando el **Manual Normativo de Marca CUC**, y desplegado en **AWS Academy (EC2 + RDS)** con **Node.js 20, PM2, Nginx/Certbot** y **CI/CD en GitHub Actions** .

🌐 **Dominio público:** [https://bktrack.tech](https://bktrack.tech)

## Documentación del proyecto

| Archivo | Propósito |
| :--- | :--- |
| [CONTEXT.md](CONTEXT.md) | Bitácora viva: dónde quedaste, bloqueos y próximo paso |
| [CHANGELOG.md](CHANGELOG.md) | Historial corto de lo que ya se terminó |
| [docs/PRD.md](docs/PRD.md) | Requerimientos, casos de uso, roles y alcance |
| [docs/SDD.md](docs/SDD.md) | Arquitectura y diseño técnico detallado |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Fases y tareas grandes (Bloque A, Bloque B y futuro) |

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
* **Tipografía auto-hospedada (`next/font/local`):** Carga `RedHatDisplay-Variable.woff2` (`400..800`) desde el propio repositorio en `src/app/layout.tsx`, eliminando peticiones externas a Google Fonts durante el build en CI/CD y garantizando **CLS (Cumulative Layout Shift) = 0**.
* **Tokens de diseño institucionales (`src/app/globals.css`):** Variables CSS nativas sobre **Tailwind CSS v4** (`--cuc-auburn: #a3161a`, `--cuc-satin-gold: #c9a227`, `--cuc-gold: #fcd116`, `--cuc-forest-green: #078930`).

![Landing Page Institucional BECATRACK](docs/img/01-landing.jpg)


#### Autenticación Multicapa y Protección Anti-Fuerza Bruta (`/login`)
El flujo de inicio de sesión implementa defensa en profundidad entre `src/auth.ts`, `src/lib/acceso.ts` y `src/lib/limite-intentos.ts`:
* **Rate Limiting en Memoria (`MAX_FALLOS = 5`, `BLOQUEO_MS = 15 min`):** Bloquea temporalmente el identificador tras 5 intentos fallidos consecutivos y purga entradas expiradas al alcanzar `MAX_ENTRADAS = 2000` para prevenir agotamiento de memoria (DoS).
* **Mitigación de enumeración y ataques de tiempo:** `buscarUsuario()` agrupa los hashes únicos de `bcryptjs` y los evalúa en paralelo antes de filtrar candidatos, manteniendo una sesión **JWT firmada de 8 horas** con `AUTH_SECRET`.
* **Resolución polimórfica de credenciales:** Permite acceso unificado para el administrador único (`login === 'admin'`, garantizado por índice parcial `Usuario_admin_activo` en PostgreSQL), becarios (`Usuario.email`) y las 70 dependencias activas (`Dependencia.email`).


![Inicio de Sesión BECATRACK](docs/img/02-login.jpg)


#### Panel Principal del Administrador y Guardas RBAC (`/dashboard`)
Doble barrera de autorización (**Edge Middleware + Server Guards**):
1. **Capa Edge (`src/middleware.ts` + `src/auth.config.ts`):** Intercepta toda ruta `/dashboard/:path*`, traduce el `pathname` al módulo mediante `moduloDeRuta()` y verifica `puede(rol, modulo)` antes de renderizar.
2. **Capa Servidor (`src/lib/guards.ts` + `src/lib/estado-usuario.ts`):** Cada página y Server Action invoca `requireModule(modulo)`, que valida en vivo el estado de la cuenta (`activo`, `debeCambiarClave`, `dependenciaActiva`) con deduplicación de promesas en vuelo (`enVuelo`) y caché local de 60 segundos **solo fuera de Vercel** (`process.env.VERCEL !== '1'`; en serverless consulta BD directamente).


![Panel Principal Administrador](docs/img/03-dashboard-admin.jpg)

---

### 1.2. Módulos Operativos: Motor de Disponibilidad, Asistencia QR Criptográfica y Cruce de Staff


#### Motor de Horario y Disponibilidad (`/dashboard/horario`)
Subsistemas de ingesta documental y consulta de intersección de intervalos en `src/modules/horario/actions.ts`:
* **Indexación numérica de intervalos (`hora_inicio_min`, `hora_fin_min`):** Cada bloque académico se normaliza a minutos desde la medianoche (ej. `06:30` → `390`, `08:30` → `510`) y se indexa mediante el índice compuesto B-Tree `@@index([dia, hora_inicio_min, hora_fin_min])` en PostgreSQL (`Schedule`), permitiendo evaluar colisiones de horario $\mathcal{O}(\log N)$ con la condición `hora_inicio_min < finSolicitado AND hora_fin_min > inicioSolicitado`.
* **Ingesta masiva CSV y parsing de PDFs (`csv-parse` + `pdf-parse`):** Soporta cargas con topes explícitos en `src/modules/horario/actions.ts` (`5 MB` por CSV, hasta `150` PDFs / `5 MB` c/u / `50 MB` total, validación de cabecera `%PDF-`), *chunking* de 200 en `applyStudentsCsv`, prioridad de cruce exacto por `ID_Estudiante` (rechaza empates ambiguos por nombre), validación `horaFinMin > horaInicioMin` y reemplazo acotado por `(studentId, periodo)`.

![Horario y Disponibilidad de Becarios CUC](docs/img/04-horario-disponibilidad.jpg)

#### Asistencia con Código QR Dinámico Firmado con HMAC-SHA256 (`/dashboard/eventos`)
Implementación de credenciales efímeras anti-suplantación en `src/modules/asistencia/token.ts` y `resumen.ts`:
* **Firma criptográfica y ventana de validez (`VIGENCIA_TOKEN_MS`):** El código QR del becario no expone únicamente el documento; serializa `<becarioId>.<timestampMs>.<hmacSha256>` firmado con `AUTH_SECRET` y validado con comparación en tiempo constante (`crypto.timingSafeEqual`), rechazando tokens alterados (`motivo: 'firma'`) o capturas de pantalla expiradas (`motivo: 'vencido'`).
* **Idempotencia e integridad referencial:** La restricción única compuesta `@@unique([eventoId, becarioId, tipo])` garantiza a nivel de motor PostgreSQL que cada becario registre como máximo un evento `INICIO` y un evento `FIN` por reunión (y `procesarEscaneoQr` rechaza eventos `CANCELADA`), calculando automáticamente el estado (`COMPLETA`, `PARCIAL`, `AUSENTE`), las horas redondeadas a media hora (`horasEntre()`) y el reporte descargable en `.xlsx` vía `ExcelJS` (`/dashboard/eventos/[id]/exportar`).

![Módulo de Asistencia y Escáner QR](docs/img/05-asistencia-qr.png)

#### Solicitudes de Apoyo Staff Multijornada (`/dashboard/solicitudes-staff`)
Flujo transaccional entre las 70 dependencias CUC y la coordinación de becas (`src/modules/solicitudes-staff/`):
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

#### Menú Lateral Dinámico Filtrado por Rol (`src/components/layout/Sidebar.tsx`)
El componente `Sidebar` y su contenedor cliente `SidebarShell.tsx` proyectan en tiempo de renderizado únicamente las rutas autorizadas en la fuente única de verdad `PERMISOS[rol]` (`src/lib/permissions.ts`):
* **`ADMIN` (12 módulos, agrupados en *Seguimiento*, *Operación* y *Administración*):** `dashboardMetricas` (`Métricas`), `crm`, `horario`, `eventos`, `conteoHoras`, `registroHoras`, `dependencias`, `solicitudesStaff`, `disciplina`, `periodos`, `proyectos` y `tareas`.
* **`BECARIO` (5 módulos):** `conteoHoras`, `eventos`, `apoyosStaff`, `disciplina` y `proyectos`.
* **`DEPENDENCIA` (3 módulos):** `registroHoras` (acotado por `AsignacionDependencia`), `solicitudesStaff` y `eventos` (*Calendario de Staff* en solo lectura).
* **Agregación sin N+1 en Conteo de Horas (`src/modules/horas/queries.ts`):** En lugar de ejecutar $3 \times N$ consultas por cada becario del padrón, `resumenHorasListado()` ejecuta exactamente **3 consultas en paralelo (`Promise.all`)** usando `db.registroHoras.groupBy({ by: ['becarioId'], _sum: { horas: true } })` y `db.solicitudStaffBecario.groupBy({ by: ['becarioId'], _count: { id: true } })` sobre solicitudes `APROBADA`, cruzando los totales en memoria con mapas Hash $\mathcal{O}(1)$ (sin sumar `AsignacionStaff` legacy).

<p align="center">
  <img src="docs/img/07-sidebar-rbac.png" alt="Sidebar Institucional RBAC" width="280" />
</p>

#### Tablero de Tareas con Algoritmo de Semáforo Determinista (`/dashboard/tareas`)
Función pura y testeada unitariamente en `src/modules/tareas/semaforo.ts` (`colorSemaforo(fechaLimite, estado, hoy)`):
* **Regla de evaluación temporal ($\Delta t = \lceil (\text{fechaLimite} - \text{hoy}) / 86\,400\,000 \rceil$):**
  * 🟢 **Verde (`#078930` — Forest Green CUC):** `estado === 'COMPLETADA'` o $\Delta t > 3$ días restantes.
  * 🟡 **Amarillo (`#FCD116` — Gold CUC):** Tarea activa con $0 \le \Delta t \le 3$ días hasta el vencimiento.
  * 🔴 **Rojo (`#A3161A` — Auburn CUC):** Tarea vencida ($\Delta t < 0$) aún no completada.

![Tablero de Tareas Pendientes en Semáforo](docs/img/08-tareas-semaforo.png)

---

## 2. Getting Started

### Requisitos
* **Node.js 20 LTS** o superior, **Git**, **VS Code** y una cuenta gratuita en **Neon** ([neon.tech](https://neon.tech)) con PostgreSQL 16 (región `AWS US East / N. Virginia`).

### Instalación paso a paso

```bash
git clone https://github.com/jugotoptea-a11y/bektrack.git
cd bektrack
git checkout dev
cp .env.example .env      # completar DATABASE_URL (Neon, ?sslmode=require) y AUTH_SECRET
npm install
npm run db:migrate
npm run db:seed
npm run dev
```

### Cuentas y carga de datos

Para ejecutar `npm run db:seed`, configura `DATABASE_URL` con la base de destino, `HORARIO_DATABASE_URL` con la fuente de horario-app y `BECATRACK_ADMIN_PASSWORD` con la clave del administrador. La carga puede repetirse. Informa cuántos becarios necesitan corregir su correo. Sus fichas y horarios se conservan.

| Rol | Usuario | Contraseña |
| --- | --- | --- |
| Administración | admin | Clave configurada |
| Becario | Correo del padrón | Documento completo |
| Dependencia | Correo registrado | Clave inicial asignada o la definida por administración |

---

## 3. Build y Despliegue con Node.js, PM2 y GitHub Actions

```bash
npm run lint     # ESLint (next/core-web-vitals + next/typescript)
npm test         # Pruebas unitarias Vitest (permisos, semáforo, dependencias, asistencia QR y límite de intentos)
npm run build    # prisma generate && next build
npm start        # Inicia el servidor de producción de Next.js en el puerto 3000
```

* **Ejecución en servidor (Node.js 20 + PM2):** La aplicación corre directamente sobre Node.js 20 LTS en la instancia EC2, gestionada con **PM2** (`pm2 start npm --name "becatrack" -- start`) para garantizar alta disponibilidad y reinicio automático ante fallos o reinicios del sistema.
* **Workflow de Despliegue (`.github/workflows/deploy.yml`):** Se dispara automáticamente cuando el workflow `CI` finaliza con éxito en `main`:
  1. Se conecta por SSH a la instancia EC2 de AWS Academy.
  2. Actualiza el código (`git fetch` + `git reset --hard` al SHA validado), instala dependencias (`npm ci`), aplica migraciones pendientes (`npx prisma migrate deploy`), compila la aplicación (`npm run build`) y recarga el proceso en **PM2** (`pm2 reload becatrack --update-env`).

---

## 4. Arquitectura en AWS Academy (Criterio 9)

```mermaid
flowchart TD
    U["Usuario (Navegador)"] -->|"HTTPS 443"| DNS["Dominio Propio (bktrack.tech) - Registro A a Elastic IP"]
    DNS --> EIP["AWS Elastic IP (52.3.255.28)"]
    subgraph AWS["AWS Academy - VPC us-east-1"]
        subgraph EC2["EC2 t3.micro (Amazon Linux 2023 - sg-web: 80, 443, 22)"]
            NGINX["Nginx + Certbot (Puertos 80 y 443 - SSL Let's Encrypt)"] -->|"proxy_pass 127.0.0.1:3000"| APP["Next.js 15 + Node.js 20 (PM2) - Puerto 3000 local"]
        end
        APP -->|"Puerto 5432 interno"| RDS[("RDS PostgreSQL 16 (db.t3.micro) - sg-db: solo 5432 desde sg-web")]
    end
    GH["GitHub Actions (ci.yml y deploy.yml)"] -->|"SSH :22 (git, build, pm2 reload)"| EC2
```

### Servicios de Infraestructura y Justificación

| Componente | Servicio | Función y justificación (Criterio 9) |
| :--- | :--- | :--- |
| **Dominio y DNS** | `name.com` o `get.tech` (GitHub Student Pack) | Registro `A` (`@` y `www`) del dominio apuntando a la Elastic IP. |
| **IP fija** | Elastic IP | La IP pública no cambia cuando el Learner Lab se apaga y se vuelve a encender. |
| **Firewall de la app** | Security Group `sg-web` | Abre `80` y `443` al público y `22` para el despliegue por SSH desde GitHub Actions. |
| **Servidor** | EC2 `t3.micro`, Amazon Linux 2023, Node.js 20 + PM2 | Ejecuta directamente el servidor de producción de Next.js 15 gestionado por PM2. |
| **Proxy y HTTPS** | Nginx + Certbot (Let's Encrypt) | Recibe el dominio en 80/443, gestiona el certificado SSL y reenvía a `127.0.0.1:3000`; así no se expone el puerto interno. |
| **Aplicación** | Next.js 15 sobre Node.js 20 (puerto `3000` local) | Páginas SSR, autenticación Auth.js v5 y Server Actions administrados por PM2. |
| **Base de datos** | RDS PostgreSQL 16, `db.t3.micro`, sin acceso público | Datos relacionales persistentes con backups administrados dentro de la VPC. |
| **Firewall de la BD** | Security Group `sg-db` | Solo acepta conexiones en el puerto `5432` cuyo origen sea `sg-web`. |
| **CI/CD** | GitHub Actions | `ci.yml` valida cada PR (`lint`, `test`, `build`); `deploy.yml` despliega por SSH en EC2 al hacer merge a `main`. |

---

## 5. Estructura del Proyecto, Matriz de Roles y Flujo (Criterio 8)

```text
bektrack/
├─ .github/
│  ├─ workflows/ci.yml              # lint, pruebas y build en cada PR
│  ├─ workflows/deploy.yml          # despliegue a AWS al hacer merge a main
│  └─ CODEOWNERS
├─ docs/img/                        # capturas de pantalla de la plataforma
├─ prisma/
│  ├─ schema.prisma                 # modelo relacional PostgreSQL 16 (28 modelos y 12 enums)
│  ├─ migrations/                   # 13 migraciones SQL incrementales versionadas (12 aplicadas en Neon)
│  └─ seed.ts                       # sincronización idempotente de padrón, horarios y dependencias
├─ public/                          # estáticos: logo institucional CUC / Opción Atlántico
├─ src/
│  ├─ assets/                       # recursos solo-servidor para actas PDF (banner/pie/firma y TTF Red Hat Display)
│  ├─ app/
│  │  ├─ layout.tsx                 # componente raíz (html, body, fuente local Red Hat Display)
│  │  ├─ globals.css                # Tailwind v4 y tokens del Manual de Marca CUC (#A3161A)
│  │  ├─ page.tsx                   # landing page pública
│  │  ├─ login/                     # formulario de acceso + Server Action
│  │  ├─ api/                       # NextAuth, rutas móviles, soportes R2, actas PDF (preview/descarga), archivos/exportación proyectos y Pusher
│  │  └─ (dashboard)/
│  │     ├─ layout.tsx              # Sidebar + verificación de sesión en servidor
│  │     └─ dashboard/
│  │        ├─ page.tsx             # panel principal filtrado según el rol
│  │        ├─ cuenta/              # cambio seguro de contraseña personal
│  │        ├─ metricas/            # métricas ejecutivas (ADMIN)
│  │        ├─ crm/                 # directorio CRM, ModalHitosBecario.tsx + ficha individual [id]/page.tsx
│  │        ├─ horario/             # motor de disponibilidad + carga CSV/PDF (/gestion)
│  │        ├─ eventos/             # calendario unificado, reuniones, escáner QR y exportación Excel (.xlsx)
│  │        ├─ apoyos-staff/        # turnos Staff asignados al becario
│  │        ├─ conteo-horas/        # progreso acumulado sin consultas N+1
│  │        ├─ registro-horas/      # registro directo de horas sociales (tope 500 h) + ModalRegistroHoras.tsx
│  │        ├─ dependencias/        # administración, importador CSV/Excel y asignación temporal
│  │        ├─ solicitudes-staff/   # solicitudes multijornada, valoración 1–5 y cierre de jornadas
│  │        ├─ disciplina/          # excusas con soporte R2, llamados de atención y actas PDF
│  │        ├─ periodos/            # periodos académicos y matriz de visibilidad por rol
│  │        ├─ proyectos/           # proyectos MVP + v1.1, tareas y vista de carga (/carga)
│  │        ├─ staff/               # redirección legacy a /dashboard/eventos
│  │        ├─ asistencia/          # redirección legacy a /dashboard/eventos
│  │        └─ tareas/              # tablero de compromisos con semáforo automático
│  ├─ components/
│  │  ├─ calendario/                # tipos y utilidades compartidas de calendario
│  │  ├─ proyectos/                 # controles y formularios de proyectos
│  │  ├─ ui/                        # BarraProgreso, CucLogo, EstadoMensaje y selectores
│  │  └─ layout/                    # Sidebar.tsx y SidebarShell.tsx
│  ├─ modules/                      # lógica de negocio, consultas y Server Actions por módulo
│  │  ├─ crm/actions.ts
│  │  ├─ cuenta/actions.ts
│  │  ├─ dependencias/              # actions.ts + importar.ts
│  │  ├─ disciplina/              # actions.ts, acta-config.ts, plantillas.ts y acta-pdf.ts
│  │  ├─ horario/                   # actions.ts, constants.ts y 7 componentes (Tailwind v4)
│  │  ├─ asistencia/                # token.ts (HMAC), resumen.ts, queries.ts, actions.ts y 5 componentes
│  │  ├─ horas/                     # actions.ts + queries.ts (agregación groupBy)
│  │  ├─ periodos/actions.ts
│  │  ├─ proyectos/                 # actions.ts, auth.ts, queries.ts y tareas.ts
│  │  ├─ solicitudes-staff/         # actions.ts, queries.ts, evaluacion.ts y becario.ts
│  │  └─ tareas/                    # actions.ts + semaforo.ts
│  ├─ lib/
│  │  ├─ db.ts                      # singleton PrismaClient
│  │  ├─ permissions.ts             # matriz única de verdad rol -> 13 módulos
│  │  ├─ guards.ts                  # requireModule() con validación de estado
│  │  ├─ api-guards.ts              # requireApiUser() y cabeceras privadas de descarga
│  │  ├─ acceso.ts                  # verificación polimórfica de credenciales
│  │  ├─ estado-usuario.ts          # caché TTL 60s fuera de Vercel con deduplicación en vuelo
│  │  ├─ limite-intentos.ts         # protección anti-fuerza bruta en memoria
│  │  ├─ fechas.ts                  # utilidades puras America/Bogota
│  │  ├─ periodo.ts                 # helpers de periodos académicos
│  │  ├─ r2.ts / r2-quota.ts        # cliente Cloudflare R2 y cuota atómica (2 GB / 7.5 GB)
│  │  ├─ pusher.ts / expo-push.ts   # tiempo real (canales privados) y notificaciones push
│  │  └─ proyectos-etiquetas.ts     # etiquetas y clases semánticas compartidas
│  ├─ auth.config.ts                # configuración Auth.js compatible con Edge
│  ├─ auth.ts                       # proveedor Credentials con Prisma y bcrypt
│  └─ middleware.ts                 # protección Edge en /dashboard/:path*
├─ tests/                           # 15 suites de pruebas unitarias Vitest
├─ .env.example                     # plantilla de variables de entorno
├─ next.config.ts                   # cabeceras HTTP, serverExternalPackages, outputFileTracingIncludes y bodySizeLimit 10MB
├─ vitest.config.ts                 # configuración del runner de pruebas unitarias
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

El esquema relacional sobre PostgreSQL 16 + Prisma 6 cuenta con **28 modelos**, **12 enumeraciones** y **13 migraciones SQL versionadas** (12 aplicadas en Neon; `20261227000100_actas_plantillas` versionada en `dev` y pendiente de aplicar) organizados por dominio (`Usuario`, `Becario`, `Dependencia`, `AsignacionDependencia`, `Seguimiento`, `PromedioAcademico`, `PeriodoAcademico`, `RegistroHoras`, `SolicitudStaff`, `SolicitudStaffJornada`, `SolicitudStaffBecario`, `Evento`, `EventoConvocado`, `Escaneo`, `Excusa`, `LlamadoAtencion`, `ActaCompromiso`, `PlantillaActa`, `ActaLlamado`, `Tarea`, `Proyecto`, `ProyectoMiembro`, `ProyectoEtapa`, `ProyectoArchivo`, `ProyectoTarea`, `Student`, `Schedule`, y `AsignacionStaff` legacy).

### 6.2. Cobertura de Pruebas Unitarias (`Vitest`) y Cabeceras de Seguridad HTTP

La suite automatizada en `tests/` consta de **15 archivos de prueba** (incluyendo `permissions`, `limite-intentos`, `dependencias`, `semaforo`, `asistencia`, `cierre-tecnico`, `auditoria-hallazgos`, `proyectos` y `disciplina-actas`) ejecutados en cada Pull Request dentro del job `CI` (`.github/workflows/ci.yml`).

Adicionalmente, `next.config.ts` inyecta cabeceras de endurecimiento HTTP en todas las rutas (`/:path*`):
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
| **Sebastián Barrios** | [@jugotoptea-a11y](https://github.com/jugotoptea-a11y) | **Arquitectura, Base de Datos (Prisma) & DevOps (CI/CD)** | Configuración raíz (`next.config.ts`, `package.json`, `vitest.config.ts`), modelo relacional PostgreSQL (`prisma/schema.prisma`, 13 migraciones SQL, `seed.ts`) y pipelines GitHub Actions (`ci.yml`, `deploy.yml`). |
| **Gabriel Arenas** | [@SearchGabx](https://github.com/SearchGabx) | **Seguridad, Autenticación (Auth.js v5) & Layout CUC** | Autenticación JWT (`src/auth*`, `src/middleware.ts`), guardas RBAC (`permissions.ts`, `guards.ts`, `acceso.ts`), rate limiting (`limite-intentos.ts`), `Sidebar`, `/login`, `/dashboard/cuenta` y pruebas de seguridad. |
| **Leandro Mendoza** | [@maruchan38](https://github.com/maruchan38) | **Módulos de CRM de Becarios & Dependencias CUC** | Directorio y ficha individual del becario (`/dashboard/crm`, bitácora de seguimientos), administración de las 70 dependencias CUC (`/dashboard/dependencias`), asignación de becarios y pruebas unitarias de dependencias. |
| **Jesús Estrada** | [@jestradam211](https://github.com/jestradam211) | **Módulos de Horas Sociales, Staff, Solicitudes & Tareas** | Consultas agregadas sin N+1 y flujo de horas (`modules/horas`), solicitudes multijornada (`modules/solicitudes-staff`) y tablero en semáforo (`modules/tareas`). |
| **Laura Truyol** | [@Laura-Truyol](https://github.com/Laura-Truyol) | **Módulos de Horario/Disponibilidad & Asistencia QR** | Motor de disponibilidad e ingesta CSV/PDF (`modules/horario`), tokens QR firmados con HMAC-SHA256 (`modules/asistencia`), escáner en vivo, exportación `.xlsx` con ExcelJS y pruebas unitarias de firma QR.

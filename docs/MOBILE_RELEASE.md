# Guía de Publicación Móvil — BecaTrack (EAS, Google Play y Apple App Store)

Manual operativo para compilar, probar y publicar `apps/mobile` (`@becatrack/mobile`, Expo SDK 54) con **EAS Build**, **EAS Submit** y **EAS Update**, sincronizado con el único backend productivo en `apps/web` (Vercel + Neon + Cloudflare R2).

---

## 1. Identificadores y Perfiles EAS

| Propiedad | Valor |
| :--- | :--- |
| **Nombre de app** | `BecaTrack` |
| **Slug / Owner EAS** | `bektrack` / `jugotoptea-a11ys-team` |
| **Project ID EAS** | `6b8a9076-fff9-4e70-9d21-44dad476ae33` |
| **Android Package** | `co.edu.cuc.becatrack` |
| **iOS Bundle ID** | `co.edu.cuc.becatrack` |
| **URL Scheme (deep links)** | `becatrack://` |
| **Política `runtimeVersion`** | `appVersion` (`apps/mobile/app.json`) |

Perfiles definidos en `apps/mobile/eas.json`:
- `development`: **EAS Development Build** (`.apk` interno con `expo-dev-client`, permite probar notificaciones push remotas FCM v1 / APNs y cámara QR).
- `preview`: **APK interno** de pruebas en campo para los 3 roles (`BECARIO`, `DEPENDENCIA`, `ADMIN`).
- `production`: **`.aab` (Google Play)** y **`.ipa` (Apple App Store)** con `autoIncrement: true` en `appVersionSource: "remote"`.

> [!WARNING]
> **Prerrequisito OTA pendiente (`Fase 12.5` `D12.2`):** `apps/mobile/app.json` configura `runtimeVersion: { policy: "appVersion" }` y `updates.url`, pero `expo-updates` aún no está instalado en `apps/mobile/package.json` ni existen propiedades `channel` por perfil en `apps/mobile/eas.json`. Antes de compilar builds de tienda, decide entre instalar `expo-updates` + añadir `channel` en `eas.json` o retirar `updates`/`runtimeVersion` de `app.json`.

---

## 2. Variables de Entorno y Secretos

### 2.1. En Vercel (`apps/web` — backend único)
- `DATABASE_URL`, `DIRECT_URL`, `AUTH_SECRET`, `AUTH_TRUST_HOST=true`, `AUTH_URL`
- `MOBILE_JWT_SECRET` (mínimo 32 caracteres)
- `QR_SIGNING_SECRET` (mínimo 32 caracteres)
- `EXPO_ACCESS_TOKEN` (autenticación de envíos hacia Expo Push Service)
- `MOBILE_MIN_APP_VERSION="1.0.0"`, `MOBILE_LATEST_APP_VERSION="1.0.0"`
- `MOBILE_FORCE_UPDATE="false"`, `MOBILE_MAINTENANCE_MODE="false"`, `MOBILE_NOTICE=""` *(nota `Fase 12.5` `D12.6`: hoy solo `MOBILE_MIN_APP_VERSION` dispara `426` en `evaluarVersionApp()`; `MOBILE_FORCE_UPDATE` y `MOBILE_MAINTENANCE_MODE` se exponen en `GET /api/v1/meta/client-policy` pero aún no tienen enforcement en servidor ni pantalla de mantenimiento en `apps/mobile`)*
- `MOBILE_STORE_URL_ANDROID` y `MOBILE_STORE_URL_IOS` (enlaces oficiales una vez publicados)
- `R2_*` (con regla lifecycle de **24 h únicamente sobre `staging/`** y verificación CORS/PUT habilitada para subidas directas móviles)
- `PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`, `PUSHER_CLUSTER`

### 2.2. En EAS Environments (`apps/mobile`)
Configurar por entorno (`development`, `preview`, `production`):
```bash
cd apps/mobile
eas env:create --scope project --name EXPO_PUBLIC_API_URL --value "https://<TU_DOMINIO_VERCEL>" --environment production --visibility plaintext
eas env:create --scope project --name EXPO_PUBLIC_PUSHER_KEY --value "<PUSHER_KEY>" --environment production --visibility plaintext
eas env:create --scope project --name EXPO_PUBLIC_PUSHER_CLUSTER --value "us2" --environment production --visibility plaintext
# Opcional si se enlaza @sentry/react-native en builds nativos (hoy `apps/mobile/src/lib/crash-reporting.ts`
# solo emite `console.warn` con `initCrashReporting()` y `captureMobileError` aún no tiene llamadores):
# eas env:create --scope project --name EXPO_PUBLIC_SENTRY_DSN --value "<DSN>" --environment production --visibility plaintext
```

> [!WARNING]
> **Fail-fast pendiente (`Fase 12.5` `D12.8`):** `apps/mobile/src/lib/api-client.ts` hace fallback a `http://localhost:3000` si `EXPO_PUBLIC_API_URL` no está definida. Verifica siempre `EXPO_PUBLIC_API_URL` en EAS Environments antes de compilar `preview`/`production` hasta incorporar validación fail-fast en código.

---

## 3. Notificaciones Push (FCM v1 y APNs)

1. **Android (FCM v1):** en Firebase Console crea/selecciona el proyecto para `co.edu.cuc.becatrack`, genera la cuenta de servicio JSON de FCM v1 y cárgala en `eas credentials` (o en Expo Dashboard → Credentials → Android).
2. **iOS (APNs):** en Apple Developer Portal habilita *Push Notifications* para `co.edu.cuc.becatrack` y deja que `eas credentials` gestione la clave `.p8` de APNs.
3. **Verificación real (fuera de Expo Go):**
   - Instala el build `development` o `preview` en dispositivo físico.
   - Inicia sesión, abre **Mi cuenta** y pulsa **Probar notificación push** (`POST /api/v1/push/prueba`).
   - Cierra sesión y confirma que el dispositivo deja de recibir notificaciones para esa cuenta *(nota `Fase 12.5` `D12.7`: hoy `apps/mobile/src/lib/push-client.ts` guarda `lastRegisteredToken` solo en memoria volátil; persistirlo en `SecureStore` o vincular `DispositivoPush` a la sesión antes de producción para garantizar desregistro tras reinicios en frío)*.

---

## 4. Comandos de Compilación y Envío

```bash
# Desde apps/mobile
cd apps/mobile

# 1. EAS Development Build (Android APK para validar push FCM v1 y cámara)
npx eas-cli build --platform android --profile development

# 2. Preview interno (Android APK para validación en campo con los 3 roles)
npx eas-cli build --platform android --profile preview

# 3. Producción (Google Play .aab y Apple App Store .ipa)
npx eas-cli build --platform android --profile production
npx eas-cli build --platform ios --profile production

# 4. Envío a tiendas
npx eas-cli submit --platform android --profile production
npx eas-cli submit --platform ios --profile production
```

---

## 5. Cumplimiento de Tiendas (Google Play & Apple App Store)

- **Páginas públicas obligatorias (desplegadas en `apps/web`):**
  - Política de privacidad: `https://<TU_DOMINIO_VERCEL>/privacidad`
  - Soporte institucional y baja/gestión de cuentas (Apple Guideline 5.1.1(v)): `https://<TU_DOMINIO_VERCEL>/soporte`
- **Cuentas demo de revisión (sin autorregistro público):**
  > [!CAUTION]
  > **Bloqueo técnico pendiente antes de ejecutar `seed-store-review.ts` (`Fase 12.5` `D12.3`):**
  > 1. El índice único parcial `"Usuario_admin_activo"` (`apps/web/prisma/migrations/20261125000100_acceso/migration.sql`) permite **un único `ADMIN` activo** en PostgreSQL (`seed-store-review.ts` falla con `P2002` en una BD que ya tenga admin).
  > 2. `apps/web/src/lib/acceso.ts` solo autentica `rol: 'ADMIN'` con `login === 'admin'` (rechaza `review.admin@becatrack.cuc.edu.co`).
  > 3. `seed-store-review.ts` crea el periodo `'2026-2'` con `activo: false` y sin fixtures (`Evento`, `SolicitudStaff`, `RegistroHoras`, `Proyecto`), lo que dispara `409 CONFLICT` en `obtenerPeriodoActivo()` sobre una BD aislada.
  > **Opción A recomendada:** usar una rama Neon aislada para revisión de tiendas con `login: 'admin'` (preservando `"Usuario_admin_activo"`), activar `'2026-2'` si no hay periodo activo y sembrar registros demo mínimos. **Opción B:** permitir login `ADMIN` por correo y retirar `"Usuario_admin_activo"` (requiere revisión de seguridad RBAC).
  - Comando manual (tras aplicar `D12.3`) contra el entorno/rama Neon de revisión antes de enviar a Google Play / App Review:
    ```bash
    STORE_REVIEW_PASSWORD="<clave-segura-min-10-chars>" pnpm --filter @becatrack/web exec tsx --env-file=.env prisma/seed-store-review.ts
    ```
  - Cuentas previstas (`debeCambiarClave: false`):
    - `admin` *(Opción A recomendada; hoy el script siembra `review.admin@becatrack.cuc.edu.co` — ver alerta superior)* (`ADMIN`)
    - `review.becario@becatrack.cuc.edu.co` (`BECARIO`)
    - `review.dependencia@becatrack.cuc.edu.co` (`DEPENDENCIA`)
  - En las notas de revisión indicar explícitamente: *"Cuenta institucional cerrada administrada por Directiva OP-A de la Universidad de la Costa (CUC); no existe autorregistro público"*.
- **Permisos declarados y justificación:**
  - `CAMERA` / `NSCameraUsageDescription`: escaneo de códigos QR dinámicos de asistencia (`ADMIN`). *(Nota `Fase 12.5` `D12.4`: actualmente `app.json`, `/privacidad` y `PRD.md` también mencionan "captura de soportes documentales", pero `apps/mobile/src/lib/r2-upload.ts` solo usa `expo-document-picker` y `CameraView` solo existe en el escáner QR de `ADMIN`; alinear antes de enviar a App Review.)*
  - Notificaciones push: avisos de horas sociales registradas y asignaciones Staff.
- **Data Safety / App Privacy:** sin venta de datos, sin tracking publicitario entre apps, transmisión cifrada HTTPS/TLS y revocación inmediata de sesiones móviles Bearer/Refresh mediante `tokenVersion` + `SesionMovil` *(en web, las cookies Auth.js de 8 h se bloquean de inmediato al desactivar la cuenta vía `estado-usuario.ts`, pero aún no validan `tokenVersion` tras cambio de clave)*.

---

## 6. Checklist Pre-Release y Validación `426`

1. **Verificación de contrato y compilación monorepo:**
   - `pnpm prisma:validate && pnpm typecheck && pnpm lint && pnpm test && pnpm build:web`
2. **Validación en campo (teléfono `< 768 px` y tablet `>= 768 px`):**
   - `BECARIO`: login, cambio de clave obligatorio, QR rotatorio de 8 tokens, calendario, Staff, horas, excusa 2-step R2, visualizar/firmar acta PDF, proyectos (evidencia/enlace/tarea).
   - `DEPENDENCIA`: inicio KPIs, registro de horas con atajo *Hoy*, solicitud Staff multijornada, valoración 1–5 y calendario de Staff.
   - `ADMIN`: escáner QR en vivo + Pusher (verificar desconexión al salir de foco/background), eventos, Staff (aprobar/cerrar jornada), horas, disciplina (revisar excusa, emitir acta PDF, exportar Excel), proyectos, CRM, dependencias, periodos, tareas semáforo, métricas y disponibilidad horario (aviso Web-Only visible).
3. **Validación `426 APP_UPDATE_REQUIRED`:**
   - Subir temporalmente `MOBILE_MIN_APP_VERSION="9.9.9"` en preview, abrir la app (`1.0.0`) y verificar redirección automática a `/actualizacion-requerida` leyendo `GET /api/v1/meta/client-policy` sin bloqueo.
   - Restaurar `MOBILE_MIN_APP_VERSION="1.0.0"` al finalizar.
4. **Telemetría de salud:**
   - Confirmar `GET /api/v1/health` (`200 ok`, `database: "ok"`, y bloque `r2` visible únicamente para `ADMIN` autenticado).

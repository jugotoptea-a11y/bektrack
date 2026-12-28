-- Migración #16 (`v14-mobile-auth-push`):
-- Sesiones móviles rotatorias, dispositivos push multi-dispositivo,
-- rate limiting persistente de login e intentos de subida prefirmada a Cloudflare R2.
-- Nota Prisma 6: NO altera ni elimina índices parciales manuales
-- ("AsignacionDependencia_becario_activa_key", "ProyectoMiembro", "Usuario_admin_activo").

-- 1. Enums nuevos
CREATE TYPE "ProveedorPush" AS ENUM ('EXPO', 'FCM');
CREATE TYPE "PlataformaMovil" AS ENUM ('ANDROID', 'IOS');
CREATE TYPE "EstadoUploadIntent" AS ENUM ('PENDIENTE', 'CONFIRMADO', 'EXPIRADO', 'CANCELADO');
CREATE TYPE "ParticionCuotaR2" AS ENUM ('DISCIPLINA', 'PROYECTO');

-- 2. Revocación por versión de token en Usuario
ALTER TABLE "Usuario"
ADD COLUMN "tokenVersion" INTEGER NOT NULL DEFAULT 1;

-- 3. Sesiones móviles con refresh token rotatorio (SHA-256) y detección de reuso por familia
CREATE TABLE "SesionMovil" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "familiaId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "dispositivoNombre" TEXT,
    "plataforma" "PlataformaMovil",
    "appVersion" TEXT,
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "rotadoEn" TIMESTAMP(3),
    "revocadoEn" TIMESTAMP(3),
    "reemplazadoPorId" TEXT,
    "ultimoUsoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SesionMovil_pkey" PRIMARY KEY ("id")
);

-- 4. Dispositivos push (plataforma nullable para backfill seguro desde Usuario.expoPushToken)
CREATE TABLE "DispositivoPush" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "proveedor" "ProveedorPush" NOT NULL DEFAULT 'EXPO',
    "plataforma" "PlataformaMovil",
    "deviceId" TEXT,
    "appVersion" TEXT,
    "activo" BOOLEAN NOT NULL DEFAULT true,
    "ultimoUsoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DispositivoPush_pkey" PRIMARY KEY ("id")
);

-- 5. Rate limiting persistente en PostgreSQL/Neon
CREATE TABLE "IntentoLogin" (
    "clave" TEXT NOT NULL,
    "fallos" INTEGER NOT NULL DEFAULT 0,
    "ventanaInicio" TIMESTAMP(3) NOT NULL,
    "bloqueadoHasta" TIMESTAMP(3),
    "actualizadoEn" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntentoLogin_pkey" PRIMARY KEY ("clave")
);

-- 6. Reserva de cuota R2 para subidas directas prefirmadas (staging/ -> destino definitivo)
CREATE TABLE "UploadIntentR2" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "particion" "ParticionCuotaR2" NOT NULL,
    "storageKeyStaging" TEXT NOT NULL,
    "storageKeyFinal" TEXT NOT NULL,
    "mimeEsperado" TEXT NOT NULL,
    "tamanoEsperado" INTEGER NOT NULL,
    "estado" "EstadoUploadIntent" NOT NULL DEFAULT 'PENDIENTE',
    "expiraEn" TIMESTAMP(3) NOT NULL,
    "creadoEn" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadIntentR2_pkey" PRIMARY KEY ("id")
);

-- 7. Índices y unicidad
CREATE UNIQUE INDEX "SesionMovil_tokenHash_key" ON "SesionMovil"("tokenHash");
CREATE INDEX "SesionMovil_usuarioId_revocadoEn_idx" ON "SesionMovil"("usuarioId", "revocadoEn");
CREATE INDEX "SesionMovil_familiaId_idx" ON "SesionMovil"("familiaId");
CREATE INDEX "SesionMovil_expiraEn_idx" ON "SesionMovil"("expiraEn");

CREATE UNIQUE INDEX "DispositivoPush_token_key" ON "DispositivoPush"("token");
CREATE INDEX "DispositivoPush_usuarioId_activo_idx" ON "DispositivoPush"("usuarioId", "activo");

CREATE INDEX "IntentoLogin_bloqueadoHasta_idx" ON "IntentoLogin"("bloqueadoHasta");

CREATE UNIQUE INDEX "UploadIntentR2_storageKeyStaging_key" ON "UploadIntentR2"("storageKeyStaging");
CREATE INDEX "UploadIntentR2_usuarioId_estado_idx" ON "UploadIntentR2"("usuarioId", "estado");
CREATE INDEX "UploadIntentR2_particion_estado_expiraEn_idx" ON "UploadIntentR2"("particion", "estado", "expiraEn");

-- 8. Llaves foráneas con Cascade hacia Usuario (preserva eliminarBecario y eliminarPerfil)
ALTER TABLE "SesionMovil" ADD CONSTRAINT "SesionMovil_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "DispositivoPush" ADD CONSTRAINT "DispositivoPush_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "UploadIntentR2" ADD CONSTRAINT "UploadIntentR2_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 9. Backfill idempotente de tokens Expo existentes en Usuario.expoPushToken
INSERT INTO "DispositivoPush" (
    "id",
    "usuarioId",
    "token",
    "proveedor",
    "plataforma",
    "activo",
    "ultimoUsoEn",
    "creadoEn"
)
SELECT
    'legacy_' || md5("id" || ':' || TRIM("expoPushToken")),
    "id",
    TRIM("expoPushToken"),
    'EXPO'::"ProveedorPush",
    NULL,
    true,
    CURRENT_TIMESTAMP,
    CURRENT_TIMESTAMP
FROM "Usuario"
WHERE "expoPushToken" IS NOT NULL
  AND TRIM("expoPushToken") ~ '^(Exponent|Expo)PushToken\[[^\]]+\]$'
ON CONFLICT ("token") DO NOTHING;

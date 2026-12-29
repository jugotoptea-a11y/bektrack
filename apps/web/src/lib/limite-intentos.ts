import { Prisma, type PrismaClient } from '@prisma/client';
import { db } from './db';

/**
 * Límite de intentos de inicio de sesión persistido en PostgreSQL (`IntentoLogin`).
 * Reemplaza el `Map` en memoria para soportar despliegues serverless multi-instancia (Vercel).
 * `BLOQUEO_MS` (15 min) actúa como ventana de fallos y duración de bloqueo.
 */
export const MAX_FALLOS = 5;
export const BLOQUEO_MS = 15 * 60_000;

const LIMPIEZA_INTENTOS_INTERVALO_MS = 10 * 60_000;
let ultimaLimpiezaIntentosMs = 0;

export type ClienteIntentoLogin = Pick<PrismaClient, 'intentoLogin'> &
  Partial<Pick<PrismaClient, '$transaction'>>;

function normalizarClave(clave: string): string {
  return clave.trim().toLowerCase().slice(0, 200);
}

export async function bloqueado(
  clave: string,
  ahora = Date.now(),
  client: ClienteIntentoLogin = db,
): Promise<boolean> {
  const key = normalizarClave(clave);
  if (!key) return false;

  const registro = await client.intentoLogin.findUnique({
    where: { clave: key },
    select: {
      fallos: true,
      ventanaInicio: true,
      bloqueadoHasta: true,
    },
  });
  if (!registro) return false;

  if (registro.bloqueadoHasta) {
    if (registro.bloqueadoHasta.getTime() > ahora) {
      return true;
    }
    await client.intentoLogin.deleteMany({ where: { clave: key } });
    return false;
  }

  if (ahora - registro.ventanaInicio.getTime() > BLOQUEO_MS) {
    await client.intentoLogin.deleteMany({ where: { clave: key } });
    return false;
  }

  return registro.fallos >= MAX_FALLOS;
}

async function registrarFalloEnTx(
  tx: Pick<PrismaClient, 'intentoLogin'>,
  key: string,
  ahora: number,
): Promise<{ fallos: number; bloqueadoHasta: Date | null }> {
  const ahoraDate = new Date(ahora);
  const actual = await tx.intentoLogin.findUnique({
    where: { clave: key },
    select: { fallos: true, ventanaInicio: true, bloqueadoHasta: true },
  });

  const ventanaExpirada =
    !actual ||
    ahora - actual.ventanaInicio.getTime() > BLOQUEO_MS ||
    (actual.bloqueadoHasta !== null && actual.bloqueadoHasta.getTime() <= ahora);

  if (ventanaExpirada) {
    const fallos = 1;
    const bloqueadoHasta = fallos >= MAX_FALLOS ? new Date(ahora + BLOQUEO_MS) : null;
    await tx.intentoLogin.upsert({
      where: { clave: key },
      create: {
        clave: key,
        fallos,
        ventanaInicio: ahoraDate,
        bloqueadoHasta,
      },
      update: {
        fallos,
        ventanaInicio: ahoraDate,
        bloqueadoHasta,
      },
    });
    return { fallos, bloqueadoHasta };
  }

  const fallos = actual.fallos + 1;
  const bloqueadoHasta =
    fallos >= MAX_FALLOS ? new Date(ahora + BLOQUEO_MS) : null;

  try {
    await tx.intentoLogin.update({
      where: { clave: key },
      data: { fallos, bloqueadoHasta },
    });
    return { fallos, bloqueadoHasta };
  } catch (error) {
    // Si otra petición borró la fila en paralelo (limpiarFallos/bloqueado), reinicia a 1.
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2025') {
      await tx.intentoLogin.upsert({
        where: { clave: key },
        create: { clave: key, fallos: 1, ventanaInicio: ahoraDate, bloqueadoHasta: null },
        update: { fallos: 1, ventanaInicio: ahoraDate, bloqueadoHasta: null },
      });
      return { fallos: 1, bloqueadoHasta: null };
    }
    throw error;
  }
}

export async function registrarFallo(
  clave: string,
  ahora = Date.now(),
  client: ClienteIntentoLogin = db,
): Promise<{ fallos: number; bloqueadoHasta: Date | null }> {
  const key = normalizarClave(clave);
  const resultado =
    typeof client.$transaction === 'function'
      ? await client.$transaction((tx) => registrarFalloEnTx(tx, key, ahora))
      : await registrarFalloEnTx(client, key, ahora);

  if (client === db && ahora - ultimaLimpiezaIntentosMs >= LIMPIEZA_INTENTOS_INTERVALO_MS) {
    ultimaLimpiezaIntentosMs = ahora;
    void limpiarIntentosExpirados(ahora, client).catch(() => {});
  }
  return resultado;
}

export async function limpiarIntentosExpirados(
  ahora = Date.now(),
  client: ClienteIntentoLogin = db,
): Promise<number> {
  const ahoraDate = new Date(ahora);
  const limiteVentana = new Date(ahora - BLOQUEO_MS);
  const res = await client.intentoLogin.deleteMany({
    where: {
      OR: [
        { bloqueadoHasta: { lte: ahoraDate } },
        { bloqueadoHasta: null, ventanaInicio: { lt: limiteVentana } },
      ],
    },
  });
  return res.count;
}

export async function limpiarFallos(
  clave: string,
  client: ClienteIntentoLogin = db,
): Promise<void> {
  const key = normalizarClave(clave);
  if (!key) return;
  await client.intentoLogin.deleteMany({ where: { clave: key } });
}

import type { Prisma } from '@prisma/client';

// Partición lógica del bucket R2 Free (9.5 GB totales):
// 2 GB compartidos para Disciplina (Excusa + ActaCompromiso + UploadIntentR2)
// y 7.5 GB para Proyectos (ProyectoArchivo + UploadIntentR2).
export const MAX_BYTES_EXCUSAS = 2 * 1024 * 1024 * 1024;
export const MAX_BYTES_DISCIPLINA = MAX_BYTES_EXCUSAS;
export const MAX_BYTES_PROYECTOS = Math.floor(7.5 * 1024 * 1024 * 1024);
export const MAX_UPLOAD_INTENTS_PENDIENTES_POR_USUARIO = 3;

const LIMPIEZA_INTENTS_INTERVALO_MS = 5 * 60_000;
const RETENCION_INTENTS_INACTIVOS_MS = 24 * 60 * 60 * 1000;
let ultimaLimpiezaIntentsMs = 0;

export type ParticionCuota = 'EXCUSA' | 'ACTA' | 'PROYECTO';

// Llave del advisory lock transaccional (una por partición) para serializar la reserva.
const ADVISORY_CLASE = 7_001;
const LOCK_ID_DISCIPLINA = 1;
const LOCK_ID_PROYECTOS = 2;

export class CuotaR2ExcedidaError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'CuotaR2ExcedidaError';
  }
}

export class LimiteUploadIntentsError extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'LimiteUploadIntentsError';
  }
}

type ClienteDisciplinaR2 = Pick<Prisma.TransactionClient, 'excusa'> &
  Partial<Pick<Prisma.TransactionClient, 'actaCompromiso' | 'uploadIntentR2'>>;

type ClienteProyectosR2 = Pick<Prisma.TransactionClient, 'proyectoArchivo'> &
  Partial<Pick<Prisma.TransactionClient, 'uploadIntentR2'>>;

function esDisciplina(particion: ParticionCuota): boolean {
  return particion === 'EXCUSA' || particion === 'ACTA';
}

function limiteDe(particion: ParticionCuota): number {
  return esDisciplina(particion) ? MAX_BYTES_DISCIPLINA : MAX_BYTES_PROYECTOS;
}

function lockIdDe(particion: ParticionCuota): number {
  return esDisciplina(particion) ? LOCK_ID_DISCIPLINA : LOCK_ID_PROYECTOS;
}

/**
 * Suma defensiva de bytes almacenados en la partición de Disciplina (2 GB):
 * soportes de `Excusa` + PDFs de `ActaCompromiso` + `UploadIntentR2` `PENDIENTE` vigentes.
 */
export async function obtenerUsoDisciplinaR2(
  client: ClienteDisciplinaR2,
  ahora = new Date(),
): Promise<number> {
  const [excusasAgg, actasAgg, intentsAgg] = await Promise.all([
    client.excusa.aggregate({ _sum: { soporteTamano: true } }),
    client.actaCompromiso?.aggregate({
      _sum: { archivoTamano: true },
      where: { archivoStorageKey: { not: null } },
    }),
    client.uploadIntentR2?.aggregate({
      _sum: { tamanoEsperado: true },
      where: {
        particion: 'DISCIPLINA',
        estado: 'PENDIENTE',
        expiraEn: { gt: ahora },
      },
    }),
  ]);
  return (
    (excusasAgg?._sum?.soporteTamano ?? 0) +
    (actasAgg?._sum?.archivoTamano ?? 0) +
    (intentsAgg?._sum?.tamanoEsperado ?? 0)
  );
}

/**
 * Suma defensiva de bytes almacenados en la partición de Proyectos (7.5 GB):
 * `ProyectoArchivo` binarios + `UploadIntentR2` `PENDIENTE` vigentes.
 */
export async function obtenerUsoProyectosR2(
  client: ClienteProyectosR2,
  ahora = new Date(),
): Promise<number> {
  const [archivosAgg, intentsAgg] = await Promise.all([
    client.proyectoArchivo.aggregate({
      _sum: { tamano: true },
      where: { storageKey: { not: null } },
    }),
    client.uploadIntentR2?.aggregate({
      _sum: { tamanoEsperado: true },
      where: {
        particion: 'PROYECTO',
        estado: 'PENDIENTE',
        expiraEn: { gt: ahora },
      },
    }),
  ]);
  return (
    (archivosAgg?._sum?.tamano ?? 0) +
    (intentsAgg?._sum?.tamanoEsperado ?? 0)
  );
}

async function usoActual(
  tx: Prisma.TransactionClient,
  particion: ParticionCuota,
): Promise<number> {
  if (esDisciplina(particion)) {
    return obtenerUsoDisciplinaR2(tx);
  }
  return obtenerUsoProyectosR2(tx);
}

/**
 * Reserva atómica de cuota dentro de una transacción mediante `pg_advisory_xact_lock`
 * (sin tabla extra). El candado se libera automáticamente al hacer COMMIT/ROLLBACK.
 * Lanza `CuotaR2ExcedidaError` si `usoActual + bytes` supera el límite de la partición.
 */
export async function reservarCuotaR2(
  tx: Prisma.TransactionClient,
  particion: ParticionCuota,
  bytes: number,
): Promise<void> {
  await tx.$queryRaw`SELECT pg_advisory_xact_lock(${ADVISORY_CLASE}, ${lockIdDe(particion)})`;
  const usado = await usoActual(tx, particion);
  if (usado + bytes > limiteDe(particion)) {
    throw new CuotaR2ExcedidaError(
      esDisciplina(particion)
        ? 'Se alcanzó el límite de almacenamiento seguro para archivos de Disciplina (2 GB). Contacta a Directiva OP-A.'
        : 'Se alcanzó el límite de almacenamiento seguro para archivos de proyectos (7.5 GB). Contacta a Directiva OP-A.',
    );
  }
}

/**
 * Limpia intents expirados de forma oportunista y aplica el tope de
 * `MAX_UPLOAD_INTENTS_PENDIENTES_POR_USUARIO` (<= 3) intents vigentes por usuario
 * para impedir bloqueo deliberado o accidental de la cuota R2 (D12.9a).
 */
export async function verificarYLimpiarUploadIntentsUsuario(
  tx: Pick<Prisma.TransactionClient, 'uploadIntentR2'>,
  usuarioId: string,
  ahora = new Date(),
): Promise<void> {
  const ahoraMs = ahora.getTime();
  if (ahoraMs - ultimaLimpiezaIntentsMs >= LIMPIEZA_INTENTS_INTERVALO_MS) {
    ultimaLimpiezaIntentsMs = ahoraMs;
    if (typeof tx.uploadIntentR2?.updateMany === 'function') {
      await tx.uploadIntentR2.updateMany({
        where: { estado: 'PENDIENTE', expiraEn: { lte: ahora } },
        data: { estado: 'EXPIRADO' },
      });
    }
    if (typeof tx.uploadIntentR2?.deleteMany === 'function') {
      const corte = new Date(ahoraMs - RETENCION_INTENTS_INACTIVOS_MS);
      await tx.uploadIntentR2.deleteMany({
        where: {
          estado: { in: ['EXPIRADO', 'CANCELADO'] },
          expiraEn: { lt: corte },
        },
      });
    }
  }

  if (typeof tx.uploadIntentR2?.count === 'function') {
    const pendientes = await tx.uploadIntentR2.count({
      where: {
        usuarioId,
        estado: 'PENDIENTE',
        expiraEn: { gt: ahora },
      },
    });
    if (pendientes >= MAX_UPLOAD_INTENTS_PENDIENTES_POR_USUARIO) {
      throw new LimiteUploadIntentsError(
        'Tienes demasiadas cargas en curso. Completa o espera unos minutos a que expiren las anteriores.',
      );
    }
  }
}

import type { Prisma } from '@prisma/client';

// Partición lógica del bucket R2 Free (9.5 GB totales):
// 2 GB compartidos para Disciplina (Excusa + ActaCompromiso) y 7.5 GB para ProyectoArchivo.
export const MAX_BYTES_EXCUSAS = 2 * 1024 * 1024 * 1024;
export const MAX_BYTES_DISCIPLINA = MAX_BYTES_EXCUSAS;
export const MAX_BYTES_PROYECTOS = Math.floor(7.5 * 1024 * 1024 * 1024);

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

type ClienteDisciplinaR2 = Pick<Prisma.TransactionClient, 'excusa'> &
  Partial<Pick<Prisma.TransactionClient, 'actaCompromiso'>>;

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
 * soportes de `Excusa` + PDFs de `ActaCompromiso`.
 */
export async function obtenerUsoDisciplinaR2(
  client: ClienteDisciplinaR2,
): Promise<number> {
  const [excusasAgg, actasAgg] = await Promise.all([
    client.excusa.aggregate({ _sum: { soporteTamano: true } }),
    client.actaCompromiso?.aggregate({
      _sum: { archivoTamano: true },
      where: { archivoStorageKey: { not: null } },
    }),
  ]);
  return (
    (excusasAgg?._sum?.soporteTamano ?? 0) +
    (actasAgg?._sum?.archivoTamano ?? 0)
  );
}

async function usoActual(
  tx: Prisma.TransactionClient,
  particion: ParticionCuota,
): Promise<number> {
  if (esDisciplina(particion)) {
    return obtenerUsoDisciplinaR2(tx);
  }
  const agg = await tx.proyectoArchivo.aggregate({
    _sum: { tamano: true },
    where: { storageKey: { not: null } },
  });
  return agg?._sum?.tamano ?? 0;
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

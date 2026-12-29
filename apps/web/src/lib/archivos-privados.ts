import type { TipoArchivoPrivado, UrlDescargaResponse } from '@becatrack/contracts';
import { db } from '@/lib/db';
import {
  generarUrlPrefirmadaGetR2,
  r2Configurado,
  sanitizarNombreArchivo,
} from '@/lib/r2';
import { fail, ok, type ActorContext, type ServiceResult } from '@/lib/service-result';
import { asegurarExtensionPdf } from '@/modules/disciplina/reglas';
import { requireProjectRole } from '@/modules/proyectos/auth';

const TTL_DESCARGA_SEGUNDOS = 60;

/**
 * Emite una URL prefirmada SigV4 de 60 s para descarga privada desde R2 (0 egress Vercel).
 * Verifica ownership, estado de cuenta, rol y `visibleBecario` según el tipo de archivo.
 */
export async function generarUrlDescargaPrivadaService(
  actor: ActorContext,
  tipo: TipoArchivoPrivado,
  id: string,
  modo: 'ver' | 'descargar' = 'descargar',
): Promise<ServiceResult<UrlDescargaResponse>> {
  if (!r2Configurado()) {
    return fail('SERVICE_UNAVAILABLE', 'El almacenamiento privado R2 no está configurado.');
  }

  const disposicion = modo === 'ver' ? 'inline' : 'attachment';

  if (tipo === 'excusa') {
    if (actor.rol !== 'ADMIN' && actor.rol !== 'BECARIO') {
      return fail('FORBIDDEN', 'No autorizado para descargar soportes de excusas.');
    }
    const excusa = await db.excusa.findUnique({
      where: { id },
      select: {
        id: true,
        soporteNombre: true,
        soporteMime: true,
        soporteStorageKey: true,
        becario: { select: { usuarioId: true } },
      },
    });
    if (!excusa) return fail('NOT_FOUND', 'Excusa no encontrada.');
    if (actor.rol === 'BECARIO' && excusa.becario.usuarioId !== actor.id) {
      return fail('FORBIDDEN', 'No autorizado para descargar este soporte.');
    }
    const nombre = sanitizarNombreArchivo(excusa.soporteNombre, 120) || 'soporte';
    const url = generarUrlPrefirmadaGetR2(excusa.soporteStorageKey, TTL_DESCARGA_SEGUNDOS, {
      responseContentDisposition: `${disposicion}; filename="${nombre}"`,
    });
    return ok({
      url,
      expiresInSeconds: TTL_DESCARGA_SEGUNDOS,
      nombre,
      mime: excusa.soporteMime,
    });
  }

  if (tipo === 'acta') {
    if (actor.rol !== 'ADMIN' && actor.rol !== 'BECARIO') {
      return fail('FORBIDDEN', 'No autorizado para descargar actas de compromiso.');
    }
    const acta = await db.actaCompromiso.findUnique({
      where: { id },
      select: {
        id: true,
        numeroCiclo: true,
        estado: true,
        emitidaEn: true,
        visibleBecario: true,
        revocadaEn: true,
        archivoNombre: true,
        archivoStorageKey: true,
        becario: { select: { usuarioId: true } },
        periodo: { select: { visibleBecario: true } },
      },
    });
    if (!acta) return fail('NOT_FOUND', 'Acta no encontrada.');

    if (actor.rol === 'BECARIO') {
      if (
        acta.becario.usuarioId !== actor.id ||
        !acta.periodo.visibleBecario ||
        !acta.visibleBecario ||
        acta.revocadaEn !== null ||
        acta.estado === 'ANULADA' ||
        !acta.archivoStorageKey
      ) {
        return fail('FORBIDDEN', 'No tienes acceso al PDF de esta acta.');
      }
    } else if (!acta.archivoStorageKey) {
      return fail('CONFLICT', 'Esta acta todavía no tiene un archivo PDF cargado.');
    }

    const nombre = asegurarExtensionPdf(
      acta.archivoNombre,
      `acta-ciclo-${acta.numeroCiclo}`,
    );
    const url = generarUrlPrefirmadaGetR2(acta.archivoStorageKey, TTL_DESCARGA_SEGUNDOS, {
      responseContentDisposition: `${disposicion}; filename="${nombre}"`,
    });
    return ok({
      url,
      expiresInSeconds: TTL_DESCARGA_SEGUNDOS,
      nombre,
      mime: 'application/pdf',
    });
  }

  // tipo === 'proyecto'
  if (actor.rol !== 'ADMIN' && actor.rol !== 'BECARIO') {
    return fail('FORBIDDEN', 'No autorizado para descargar archivos de proyectos.');
  }
  const archivo = await db.proyectoArchivo.findUnique({
    where: { id },
    select: {
      id: true,
      proyectoId: true,
      nombre: true,
      mime: true,
      storageKey: true,
    },
  });
  if (!archivo) return fail('NOT_FOUND', 'Archivo de proyecto no encontrado.');
  if (!archivo.storageKey) {
    return fail('VALIDATION_ERROR', 'Este registro es un enlace externo, no un archivo privado.');
  }

  const authz = await requireProjectRole(actor.id, archivo.proyectoId, [
    'LIDER',
    'COLIDER',
    'EQUIPO_TRABAJO',
  ]);
  if (!authz.ok) {
    return fail(
      authz.motivo === 'not_found' ? 'NOT_FOUND' : 'FORBIDDEN',
      'No tienes permisos para descargar este archivo.',
    );
  }

  const nombre = sanitizarNombreArchivo(archivo.nombre, 160) || 'evidencia';
  const url = generarUrlPrefirmadaGetR2(archivo.storageKey, TTL_DESCARGA_SEGUNDOS, {
    responseContentDisposition: `${disposicion}; filename="${nombre}"`,
  });
  return ok({
    url,
    expiresInSeconds: TTL_DESCARGA_SEGUNDOS,
    nombre,
    mime: archivo.mime ?? 'application/octet-stream',
  });
}

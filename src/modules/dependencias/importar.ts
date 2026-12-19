'use server';
import bcrypt from 'bcryptjs';
import { parse as parseCsv } from 'csv-parse/sync';
import ExcelJS from 'exceljs';
import { z } from 'zod';
import { revalidatePath } from 'next/cache';
import { db } from '@/lib/db';
import { invalidarEstadoUsuarios } from '@/lib/estado-usuario';
import { requireModule } from '@/lib/guards';

const MAX_BYTES = 2 * 1024 * 1024; // 2 MB
const MAX_FILAS = 500;
const CLAVE_INICIAL = 'dependencia2026';

export type FilaDependenciaNueva = {
  fila: number;
  nombre: string;
  responsable: string;
  email: string;
  esInstitucional: boolean;
};

export type FilaDependenciaDuplicada = {
  fila: number;
  dependenciaId: string;
  nombre: string;
  actual: { responsable: string; email: string | null; esInstitucional: boolean };
  propuesto: { responsable: string; email: string; esInstitucional: boolean };
};

export type FilaDependenciaInvalida = {
  fila: number;
  nombre: string;
  motivo: string;
};

export type ResultadoAnalisisDependencias = {
  ok: boolean;
  error?: string;
  nuevas: FilaDependenciaNueva[];
  duplicadas: FilaDependenciaDuplicada[];
  invalidas: FilaDependenciaInvalida[];
};

function sanitizarCelda(val: unknown): string {
  const s = String(val ?? '').trim();
  // Previene CSV/Excel formula injection
  return /^[=+\-@]/.test(s) ? s.replace(/^[=+\-@]+/, '').trim() : s;
}

function normalizarClave(k: string): string {
  return k
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function parseBool(v: string): boolean {
  const n = normalizarClave(v);
  return ['si', 'true', '1', 'x', 'yes', 'opa', 'op-a'].includes(n);
}

const EmailSchema = z.string().email();

async function extraerFilas(
  file: File,
): Promise<Array<{ fila: number; nombre: string; responsable: string; email: string; esInstitucional: boolean }>> {
  const nombreArchivo = file.name.toLowerCase();
  const buffer = Buffer.from(await file.arrayBuffer());
  const registrosRaw: Array<Record<string, unknown>> = [];

  if (nombreArchivo.endsWith('.csv')) {
    const parsed = parseCsv(buffer.toString('utf-8'), {
      columns: true,
      skip_empty_lines: true,
      bom: true,
      trim: true,
    }) as Array<Record<string, unknown>>;
    registrosRaw.push(...parsed);
  } else if (nombreArchivo.endsWith('.xlsx')) {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(buffer as unknown as Parameters<typeof wb.xlsx.load>[0]);
    const ws = wb.worksheets[0];
    if (!ws) return [];
    const headers: string[] = [];
    ws.getRow(1).eachCell((cell, col) => {
      headers[col] = sanitizarCelda(cell.text ?? cell.value);
    });
    ws.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;
      const obj: Record<string, unknown> = {};
      row.eachCell((cell, col) => {
        const h = headers[col];
        if (h) obj[h] = cell.text ?? cell.value;
      });
      if (Object.keys(obj).length > 0) registrosRaw.push(obj);
    });
  } else {
    throw new Error('Formato no soportado. Sube un archivo .csv o .xlsx.');
  }

  return registrosRaw.slice(0, MAX_FILAS).map((raw, idx) => {
    const mapa = new Map<string, string>();
    for (const [k, v] of Object.entries(raw)) {
      mapa.set(normalizarClave(k), sanitizarCelda(v));
    }
    const nombre =
      mapa.get('nombre') ??
      mapa.get('dependencia') ??
      mapa.get('nombre dependencia') ??
      '';
    const responsable =
      mapa.get('responsable') ??
      mapa.get('encargado') ??
      mapa.get('jefe') ??
      '';
    const email = (
      mapa.get('email') ??
      mapa.get('correo') ??
      mapa.get('correo electronico') ??
      ''
    ).toLowerCase();
    const inst =
      mapa.get('esinstitucional') ??
      mapa.get('institucional') ??
      mapa.get('op-a') ??
      '';
    return {
      fila: idx + 2,
      nombre,
      responsable,
      email,
      esInstitucional: parseBool(inst),
    };
  });
}

export async function analizarArchivoDependencias(
  formData: FormData,
): Promise<ResultadoAnalisisDependencias> {
  const usuario = await requireModule('dependencias');
  if (usuario.rol !== 'ADMIN') {
    return {
      ok: false,
      error: 'Solo Directiva OP-A puede importar dependencias.',
      nuevas: [],
      duplicadas: [],
      invalidas: [],
    };
  }

  const file = formData.get('archivo');
  if (!(file instanceof File) || file.size === 0) {
    return {
      ok: false,
      error: 'Selecciona un archivo CSV o Excel (.xlsx).',
      nuevas: [],
      duplicadas: [],
      invalidas: [],
    };
  }
  if (file.size > MAX_BYTES) {
    return {
      ok: false,
      error: 'El archivo supera el máximo permitido de 2 MB.',
      nuevas: [],
      duplicadas: [],
      invalidas: [],
    };
  }

  let filas;
  try {
    filas = await extraerFilas(file);
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'No se pudo leer el archivo.',
      nuevas: [],
      duplicadas: [],
      invalidas: [],
    };
  }

  const existentes = await db.dependencia.findMany({
    select: {
      id: true,
      nombre: true,
      responsable: true,
      email: true,
      esInstitucional: true,
    },
  });
  const porNombre = new Map(
    existentes.map((d) => [normalizarClave(d.nombre), d]),
  );

  const nuevas: FilaDependenciaNueva[] = [];
  const duplicadas: FilaDependenciaDuplicada[] = [];
  const invalidas: FilaDependenciaInvalida[] = [];
  const vistosEnArchivo = new Set<string>();

  for (const f of filas) {
    if (!f.nombre || !f.responsable || !EmailSchema.safeParse(f.email).success) {
      invalidas.push({
        fila: f.fila,
        nombre: f.nombre || '(sin nombre)',
        motivo: 'Requiere nombre, responsable y correo electrónico válido.',
      });
      continue;
    }
    const key = normalizarClave(f.nombre);
    if (vistosEnArchivo.has(key)) {
      invalidas.push({
        fila: f.fila,
        nombre: f.nombre,
        motivo: 'Duplicado dentro del mismo archivo.',
      });
      continue;
    }
    vistosEnArchivo.add(key);

    const match = porNombre.get(key);
    if (match) {
      duplicadas.push({
        fila: f.fila,
        dependenciaId: match.id,
        nombre: match.nombre,
        actual: {
          responsable: match.responsable,
          email: match.email,
          esInstitucional: match.esInstitucional,
        },
        propuesto: {
          responsable: f.responsable,
          email: f.email,
          esInstitucional: f.esInstitucional,
        },
      });
    } else {
      nuevas.push(f);
    }
  }

  return { ok: true, nuevas, duplicadas, invalidas };
}

export async function confirmarImportacionDependencias(entrada: {
  nuevas: FilaDependenciaNueva[];
  actualizar: Array<{
    dependenciaId: string;
    responsable: string;
    email: string;
    esInstitucional: boolean;
  }>;
}): Promise<{ ok: boolean; mensaje: string }> {
  const usuario = await requireModule('dependencias');
  if (usuario.rol !== 'ADMIN') {
    return { ok: false, mensaje: 'Solo Directiva OP-A puede confirmar la importación.' };
  }

  const hashInicial = await bcrypt.hash(CLAVE_INICIAL, 10);
  let creadas = 0;
  let actualizadas = 0;

  await db.$transaction(async (tx) => {
    for (const n of entrada.nuevas) {
      const user = await tx.usuario.create({
        data: {
          nombre: n.nombre,
          rol: 'DEPENDENCIA',
          passwordHash: hashInicial,
          debeCambiarClave: true,
        },
      });
      await tx.dependencia.create({
        data: {
          nombre: n.nombre,
          responsable: n.responsable,
          email: n.email,
          esInstitucional: n.esInstitucional,
          usuarioId: user.id,
        },
      });
      creadas += 1;
    }

    for (const a of entrada.actualizar) {
      await tx.dependencia.update({
        where: { id: a.dependenciaId },
        data: {
          responsable: a.responsable,
          email: a.email,
          esInstitucional: a.esInstitucional,
        },
      });
      actualizadas += 1;
    }
  });

  invalidarEstadoUsuarios();
  revalidatePath('/dashboard/dependencias');
  return {
    ok: true,
    mensaje: `Importación completada: ${creadas} dependencia(s) creada(s) y ${actualizadas} actualizada(s).`,
  };
}

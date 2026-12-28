import { describe, expect, it } from 'vitest';
import {
  actualizarOrdenMultiple,
  compararTextoONulo,
  contarOpciones,
  obtenerEstadoOrden,
  ordenarPorCriterios,
  quitarOrdenMultiple,
  type CriterioOrden,
} from '@/lib/tabla-orden';

type Col = 'promocion' | 'nombre';

type Fila = {
  promocion: string;
  nombre: string;
};

const comparador = (a: Fila, b: Fila, col: Col, dir: 'asc' | 'desc') => {
  if (col === 'promocion') {
    return compararTextoONulo(a.promocion, b.promocion, true, dir);
  }
  return compararTextoONulo(a.nombre, b.nombre, false, dir);
};

describe('tabla-orden (multi-orden y autofiltros)', () => {
  it('agrega criterios en orden y preserva prioridad al invertir dirección', () => {
    let criterios: CriterioOrden<Col>[] = [];
    criterios = actualizarOrdenMultiple(criterios, 'promocion', 'desc');
    criterios = actualizarOrdenMultiple(criterios, 'nombre', 'desc');

    expect(criterios).toEqual([
      { col: 'promocion', dir: 'desc' },
      { col: 'nombre', dir: 'desc' },
    ]);
    expect(obtenerEstadoOrden(criterios, 'promocion')).toEqual({
      dir: 'desc',
      prioridad: 1,
    });
    expect(obtenerEstadoOrden(criterios, 'nombre')).toEqual({
      dir: 'desc',
      prioridad: 2,
    });

    // Cambiar dirección de promocion conserva prioridad 1
    criterios = actualizarOrdenMultiple(criterios, 'promocion', 'asc');
    expect(criterios).toEqual([
      { col: 'promocion', dir: 'asc' },
      { col: 'nombre', dir: 'desc' },
    ]);
  });

  it('quita un criterio y reindexa prioridades', () => {
    const inicial: CriterioOrden<Col>[] = [
      { col: 'promocion', dir: 'desc' },
      { col: 'nombre', dir: 'asc' },
    ];
    const resultado = quitarOrdenMultiple(inicial, 'promocion');
    expect(resultado).toEqual([{ col: 'nombre', dir: 'asc' }]);
    expect(obtenerEstadoOrden(resultado, 'promocion')).toEqual({
      dir: null,
      prioridad: null,
    });
    expect(obtenerEstadoOrden(resultado, 'nombre')).toEqual({
      dir: 'asc',
      prioridad: 1,
    });
  });

  it('ordena Promoción ↓ + Becario ↓ manteniendo faltantes al final y sin mutar', () => {
    const filas: Fila[] = [
      { promocion: '—', nombre: 'Zoe' },
      { promocion: '2024-1', nombre: 'Ana' },
      { promocion: '2025-1', nombre: 'Carlos' },
      { promocion: '2024-1', nombre: 'Beatriz' },
      { promocion: '', nombre: 'Mario' },
      { promocion: '2025-1', nombre: 'Diana' },
    ];
    const copiaOriginal = [...filas];

    const criterios: CriterioOrden<Col>[] = [
      { col: 'promocion', dir: 'desc' },
      { col: 'nombre', dir: 'desc' },
    ];
    const ordenadas = ordenarPorCriterios(
      filas,
      criterios,
      comparador,
      (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    );

    expect(filas).toEqual(copiaOriginal);
    expect(ordenadas.map((f) => `${f.promocion || '—'}:${f.nombre}`)).toEqual([
      '2025-1:Diana',
      '2025-1:Carlos',
      '2024-1:Beatriz',
      '2024-1:Ana',
      '—:Zoe',
      '—:Mario',
    ]);
  });

  it('envía null/undefined/vacío/guión al final tanto en asc como en desc', () => {
    expect(compararTextoONulo('—', '2024-1', true, 'asc')).toBeGreaterThan(0);
    expect(compararTextoONulo('—', '2024-1', true, 'desc')).toBeGreaterThan(0);
    expect(compararTextoONulo(null, 'Ana', false, 'asc')).toBeGreaterThan(0);
    expect(compararTextoONulo(undefined, 'Ana', false, 'desc')).toBeGreaterThan(0);
    expect(compararTextoONulo('Ana', '', false, 'desc')).toBeLessThan(0);
    expect(compararTextoONulo(null, '—', false, 'asc')).toBe(0);
  });

  it('usa el desempate cuando no hay criterios y maneja listas vacías', () => {
    const filas: Fila[] = [
      { promocion: '2024', nombre: 'Carlos' },
      { promocion: '2025', nombre: 'Ana' },
    ];
    const ordenadas = ordenarPorCriterios(
      filas,
      [],
      comparador,
      (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    );
    expect(ordenadas.map((f) => f.nombre)).toEqual(['Ana', 'Carlos']);
    expect(ordenarPorCriterios([], [], comparador)).toEqual([]);
  });

  it('cuenta y ordena opciones con soporte numérico', () => {
    expect(contarOpciones(['10', '2', '10', '1'], true)).toEqual([
      { value: '1', label: '1', count: 1 },
      { value: '2', label: '2', count: 1 },
      { value: '10', label: '10', count: 2 },
    ]);
    expect(contarOpciones(['Beta', 'Alfa', 'Beta'])).toEqual([
      { value: 'Alfa', label: 'Alfa', count: 1 },
      { value: 'Beta', label: 'Beta', count: 2 },
    ]);
  });
});

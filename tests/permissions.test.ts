import { describe, expect, it } from 'vitest';
import { moduloDeRuta, puede } from '@/lib/permissions';

describe('permisos por rol', () => {
  it('el admin entra a todo incluyendo eventos unificados', () => {
    expect(puede('ADMIN', 'crm')).toBe(true);
    expect(puede('ADMIN', 'eventos')).toBe(true);
    expect(puede('ADMIN', 'tareas')).toBe(true);
  });

  it('el becario solo ve conteo de horas y eventos', () => {
    expect(puede('BECARIO', 'conteoHoras')).toBe(true);
    expect(puede('BECARIO', 'eventos')).toBe(true);
    expect(puede('BECARIO', 'crm')).toBe(false);
    expect(puede('BECARIO', 'tareas')).toBe(false);
  });

  it('la dependencia registra horas y solicita apoyo staff', () => {
    expect(puede('DEPENDENCIA', 'registroHoras')).toBe(true);
    expect(puede('DEPENDENCIA', 'solicitudesStaff')).toBe(true);
    expect(puede('DEPENDENCIA', 'conteoHoras')).toBe(false);
    expect(puede('DEPENDENCIA', 'eventos')).toBe(false);
  });

  it('traduce la URL al módulo incluyendo rutas legacy de staff y asistencia', () => {
    expect(moduloDeRuta('/dashboard/crm/abc')).toBe('crm');
    expect(moduloDeRuta('/dashboard/eventos/ev1/escanear')).toBe('eventos');
    expect(moduloDeRuta('/dashboard/staff')).toBe('eventos');
    expect(moduloDeRuta('/dashboard/asistencia/ev1')).toBe('eventos');
    expect(moduloDeRuta('/dashboard')).toBeNull();
  });
});

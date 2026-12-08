import { describe, expect, it } from 'vitest';
import { ETIQUETA_ROL, moduloDeRuta, puede } from '@/lib/permissions';

describe('permisos por rol', () => {
  it('Directiva OP-A (ADMIN) accede a gestión y Dashboard pero no a vista exclusiva de becario', () => {
    expect(ETIQUETA_ROL.ADMIN).toBe('Directiva OP-A');
    expect(puede('ADMIN', 'dashboardMetricas')).toBe(true);
    expect(puede('ADMIN', 'crm')).toBe(true);
    expect(puede('ADMIN', 'eventos')).toBe(true);
    expect(puede('ADMIN', 'tareas')).toBe(true);
    expect(puede('ADMIN', 'apoyosStaff')).toBe(false);
  });

  it('el becario ve conteo de horas, eventos y su sección Apoyos Staff', () => {
    expect(puede('BECARIO', 'conteoHoras')).toBe(true);
    expect(puede('BECARIO', 'eventos')).toBe(true);
    expect(puede('BECARIO', 'apoyosStaff')).toBe(true);
    expect(puede('BECARIO', 'crm')).toBe(false);
    expect(puede('BECARIO', 'dashboardMetricas')).toBe(false);
    expect(puede('BECARIO', 'tareas')).toBe(false);
  });

  it('la dependencia registra horas y solicita apoyo staff', () => {
    expect(puede('DEPENDENCIA', 'registroHoras')).toBe(true);
    expect(puede('DEPENDENCIA', 'solicitudesStaff')).toBe(true);
    expect(puede('DEPENDENCIA', 'conteoHoras')).toBe(false);
    expect(puede('DEPENDENCIA', 'eventos')).toBe(false);
    expect(puede('DEPENDENCIA', 'apoyosStaff')).toBe(false);
  });

  it('traduce la URL al módulo incluyendo Dashboard, Apoyos Staff y rutas legacy', () => {
    expect(moduloDeRuta('/dashboard/metricas')).toBe('dashboardMetricas');
    expect(moduloDeRuta('/dashboard/apoyos-staff')).toBe('apoyosStaff');
    expect(moduloDeRuta('/dashboard/crm/abc')).toBe('crm');
    expect(moduloDeRuta('/dashboard/eventos/ev1/escanear')).toBe('eventos');
    expect(moduloDeRuta('/dashboard/staff')).toBe('eventos');
    expect(moduloDeRuta('/dashboard/asistencia/ev1')).toBe('eventos');
    expect(moduloDeRuta('/dashboard')).toBeNull();
  });
});

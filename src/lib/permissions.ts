export type Rol = 'ADMIN' | 'BECARIO' | 'DEPENDENCIA';

export const ETIQUETA_ROL: Record<Rol, string> = {
  ADMIN: 'Directiva OP-A',
  BECARIO: 'Becario',
  DEPENDENCIA: 'Dependencia',
};

export const MODULOS = {
  dashboardMetricas: { nombre: 'Dashboard', ruta: '/dashboard/metricas' },
  crm: { nombre: 'CRM', ruta: '/dashboard/crm' },
  horario: { nombre: 'Horario y Disponibilidad', ruta: '/dashboard/horario' },
  eventos: { nombre: 'Reuniones, Eventos y QR', ruta: '/dashboard/eventos' },
  apoyosStaff: { nombre: 'Apoyos Staff', ruta: '/dashboard/apoyos-staff' },
  conteoHoras: { nombre: 'Conteo de horas', ruta: '/dashboard/conteo-horas' },
  registroHoras: { nombre: 'Registro de horas', ruta: '/dashboard/registro-horas' },
  dependencias: { nombre: 'Dependencias activas', ruta: '/dashboard/dependencias' },
  solicitudesStaff: { nombre: 'Solicitudes Staff', ruta: '/dashboard/solicitudes-staff' },
  disciplina: { nombre: 'Excusas y Disciplina', ruta: '/dashboard/disciplina' },
  periodos: { nombre: 'Periodos académicos', ruta: '/dashboard/periodos' },
  tareas: { nombre: 'Tareas pendientes', ruta: '/dashboard/tareas' },
} as const;

export type Modulo = keyof typeof MODULOS;

export const PERMISOS: Record<Rol, Modulo[]> = {
  ADMIN: [
    'dashboardMetricas',
    'crm',
    'horario',
    'eventos',
    'conteoHoras',
    'registroHoras',
    'dependencias',
    'solicitudesStaff',
    'disciplina',
    'periodos',
    'tareas',
  ],
  BECARIO: ['conteoHoras', 'eventos', 'apoyosStaff', 'disciplina'],
  DEPENDENCIA: ['registroHoras', 'solicitudesStaff'],
};

export function puede(rol: Rol | undefined, modulo: Modulo): boolean {
  return !!rol && PERMISOS[rol].includes(modulo);
}

export function moduloDeRuta(pathname: string): Modulo | null {
  if (
    pathname.startsWith('/dashboard/staff') ||
    pathname.startsWith('/dashboard/asistencia')
  ) {
    return 'eventos';
  }
  const entrada = Object.entries(MODULOS).find(([, m]) =>
    pathname.startsWith(m.ruta),
  );
  return entrada ? (entrada[0] as Modulo) : null;
}

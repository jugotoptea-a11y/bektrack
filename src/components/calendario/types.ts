export interface ItemCalendario {
  id: string;
  tipo: 'EVENTO' | 'STAFF' | 'PROYECTO';
  titulo: string;
  fechaIso: string;
  horaInicio: string;
  horaFin: string;
  lugar?: string;
  notas?: string | null;
  estado?: 'ACTIVA' | 'CANCELADA';
  criterioConvocatoria?: string | null;
  convocadosCount?: number;
  escaneosCount?: number;
  dependencia?: { nombre: string; responsable: string; email: string | null };
  jornadaOrden?: number;
  proyectoId?: string;
  subtipo?: 'INICIO' | 'CIERRE' | 'ETAPA' | 'TAREA';
  href?: string;
}

import { z } from 'zod';

export const HoraEventoSchema = z.string().trim().refine(
  (hora) => hora === '' || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(hora),
  'Usa un horario válido en formato HH:mm.',
).optional().default('');

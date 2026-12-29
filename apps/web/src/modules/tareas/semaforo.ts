import {
  colorSemaforo,
  etiquetaTiempoRestante,
  type ColorSemaforo,
} from '@becatrack/contracts';

export { colorSemaforo, etiquetaTiempoRestante, type ColorSemaforo };

export const CLASE_COLOR: Record<ColorSemaforo, string> = {
  verde: 'bg-[#078930]',
  amarillo: 'bg-[#FCD116]',
  rojo: 'bg-[#A3161A]',
};

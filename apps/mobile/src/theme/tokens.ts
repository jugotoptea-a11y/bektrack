/**
 * Tokens oficiales del Manual Normativo de Marca CUC (Universidad de la Costa).
 * Sincronizados con `apps/web/src/app/globals.css`.
 */
export const colors = {
  background: '#f7f7f7',
  surface: '#ffffff',
  foreground: '#262626',
  muted: '#595959',
  subtle: '#737373',
  border: '#cccccc',
  borderLight: '#e5e5e5',
  auburn: '#a3161a',
  auburnDark: '#7a1013',
  auburnSoft: 'rgba(163, 22, 26, 0.1)',
  satinGold: '#c9a227',
  gold: '#fcd116',
  goldSoft: 'rgba(252, 209, 22, 0.18)',
  forestGreen: '#078930',
  forestSoft: 'rgba(7, 137, 48, 0.12)',
  silverDark: '#a5a5a5',
  silver: '#cccccc',
  white: '#ffffff',
  dangerText: '#7a1013',
  successText: '#066824',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  full: 999,
} as const;

export const typography = {
  fontFamily: {
    regular: 'RedHatDisplay_400Regular',
    medium: 'RedHatDisplay_500Medium',
    semiBold: 'RedHatDisplay_600SemiBold',
    bold: 'RedHatDisplay_700Bold',
    extraBold: 'RedHatDisplay_800ExtraBold',
  },
  size: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 22,
    xxl: 28,
  },
} as const;

export const colors = {
  canvasPrimary: '#F6F5EF',
  canvasSecondary: '#ECEFE6',
  surface: '#FFFFFF',
  surfaceMuted: '#EEF3EB',
  field: '#F8FAF6',
  border: '#DDE4DC',
  borderStrong: '#BAC9BE',
  divider: '#E5EAE2',
  overlay: 'rgba(14, 35, 27, 0.56)',

  brandTeal: '#07583E',
  brandTealSoft: '#E7F2E9',
  brandGold: '#765016',
  brandGoldSoft: '#F7EDDA',
  brandGoldBorder: '#DBC49A',
  goldOnDark: '#F2D29A',
  hero: '#123A2C',
  heroMuted: '#C3DBCC',

  success: '#176347',
  successSoft: '#E5F3EA',
  warning: '#82500A',
  warningSoft: '#FAEED8',
  danger: '#A52C27',
  dangerSoft: '#FBECE8',
  info: '#245C77',
  infoSoft: '#E8F2F7',

  textPrimary: '#142D24',
  textSecondary: '#385247',
  textMuted: '#53675D',
  textInverse: '#FFFFFF',
} as const;

export const radius = {
  xs: 8,
  sm: 12,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
} as const;

export const spacing = {
  xxs: 4,
  xs: 8,
  sm: 12,
  md: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

export const layout = {
  gutter: spacing.lg,
  contentWidth: 720,
  touchTarget: 48,
} as const;

export const typography = {
  hero: { fontSize: 30, fontWeight: '700' as const, letterSpacing: -0.7 },
  h1: { fontSize: 24, fontWeight: '700' as const, letterSpacing: -0.4 },
  h2: { fontSize: 19, fontWeight: '700' as const, letterSpacing: -0.2 },
  h3: { fontSize: 16, fontWeight: '700' as const },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 21 },
  bodyMedium: { fontSize: 14, fontWeight: '500' as const, lineHeight: 21 },
  caption: { fontSize: 12, fontWeight: '500' as const, lineHeight: 17 },
  micro: { fontSize: 11, fontWeight: '600' as const, letterSpacing: 0.3 },
} as const;

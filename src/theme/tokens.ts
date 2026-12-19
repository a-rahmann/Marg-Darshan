import { FontSizeScale, InterfacePreferences } from '../types/domain';

export interface AppTheme {
  highContrast: boolean;
  largeButtons: boolean;
  simplifiedInterface: boolean;
  colors: {
    background: string;
    surface: string;
    surfaceMuted: string;
    textPrimary: string;
    textSecondary: string;
    primary: string;
    primaryText: string;
    accent: string;
    accentSurface: string;
    border: string;
    success: string;
    successSurface: string;
    warning: string;
    warningSurface: string;
    danger: string;
    dangerSurface: string;
  };
  typography: {
    title: number;
    heading: number;
    subheading: number;
    body: number;
    caption: number;
    weightRegular: '400' | '600';
    weightMedium: '600' | '700';
    weightBold: '700' | '800';
  };
  spacing: {
    xs: number;
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  radii: {
    sm: number;
    md: number;
    lg: number;
  };
  buttonMinHeight: number;
}

const SCALE_MULTIPLIER: Record<FontSizeScale, number> = {
  STANDARD: 1,
  LARGE: 1.18,
  EXTRA_LARGE: 1.36,
};

export function buildTheme(prefs: InterfacePreferences): AppTheme {
  const mult = SCALE_MULTIPLIER[prefs.fontSizeScale] ?? 1;
  const hc = prefs.highContrast;

  return {
    highContrast: hc,
    largeButtons: prefs.largeButtons,
    simplifiedInterface: prefs.simplifiedInterface,
    colors: hc
      ? {
          background: '#090D16',
          surface: '#111827',
          surfaceMuted: '#1F2937',
          textPrimary: '#FFFFFF',
          textSecondary: '#E5E7EB',
          primary: '#FFD60A',
          primaryText: '#090D16',
          accent: '#38BDF8',
          accentSurface: '#1E293B',
          border: '#FFFFFF',
          success: '#4ADE80',
          successSurface: '#064E3B',
          warning: '#FACC15',
          warningSurface: '#422006',
          danger: '#F87171',
          dangerSurface: '#450A0A',
        }
      : {
          background: '#FFFFFF',
          surface: '#FFFFFF',
          surfaceMuted: '#F3F4F6',
          textPrimary: '#000000',
          textSecondary: '#4B5563',
          primary: '#0284C7',
          primaryText: '#FFFFFF',
          accent: '#0284C7',
          accentSurface: '#E0F2FE',
          border: '#D1D5DB',
          success: '#0284C7',
          successSurface: '#E0F2FE',
          warning: '#374151',
          warningSurface: '#F3F4F6',
          danger: '#DC2626',
          dangerSurface: '#FEE2E2',
        },
    typography: {
      title: Math.round(28 * mult),
      heading: Math.round(22 * mult),
      subheading: Math.round(18 * mult),
      body: Math.round(16 * mult),
      caption: Math.round(14 * mult),
      weightRegular: prefs.fontBoldness ? '600' : '400',
      weightMedium: prefs.fontBoldness ? '700' : '600',
      weightBold: prefs.fontBoldness ? '800' : '700',
    },
    spacing: {
      xs: 6,
      sm: 10,
      md: 16,
      lg: 22,
      xl: 30,
    },
    radii: {
      sm: 10,
      md: 14,
      lg: 18,
    },
    buttonMinHeight: prefs.largeButtons ? 62 : 52,
  };
}

import React, { createContext, useContext, useMemo } from 'react';
import { AppTheme, buildTheme } from './tokens';
import { InterfacePreferences } from '../types/domain';

export const DEFAULT_INTERFACE_PREFS: InterfacePreferences = {
  fontSizeScale: 'STANDARD',
  fontBoldness: false,
  highContrast: false,
  largeButtons: false,
  simplifiedInterface: false,
  screenReaderOptimized: true,
  voiceGuidance: true,
  textGuidance: true,
  visualGuidance: true,
  voiceAssistantEnabled: true,
  wakeWordEnabled: false,
  speechSpeed: 1.0,
  vibrationEnabled: true,
  audioAlerts: true,
  visualAlerts: true,
  missedTurnReminders: true,
  approachingStopReminders: true,
};

const ThemeContext = createContext<AppTheme>(buildTheme(DEFAULT_INTERFACE_PREFS));

interface ThemeProviderProps {
  interfacePrefs: InterfacePreferences;
  children: React.ReactNode;
}

export function ThemeProvider({ interfacePrefs, children }: ThemeProviderProps) {
  const theme = useMemo(() => buildTheme(interfacePrefs), [interfacePrefs]);
  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}

export function useAppTheme(): AppTheme {
  return useContext(ThemeContext);
}

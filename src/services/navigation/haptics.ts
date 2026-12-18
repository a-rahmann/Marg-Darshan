import * as Haptics from 'expo-haptics';

export type NavigationHapticEvent =
  | 'APPROACHING_TURN'
  | 'WRONG_DIRECTION'
  | 'DESTINATION_REACHED'
  | 'SELECTION';

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Triggers distinct, configurable vibration patterns for navigation events.
 * Respects the user's InterfacePreferences.vibrationEnabled setting.
 */
export async function triggerNavigationHaptic(
  event: NavigationHapticEvent,
  enabled: boolean
): Promise<void> {
  if (!enabled) return;

  try {
    switch (event) {
      case 'SELECTION':
        await Haptics.selectionAsync();
        break;
      case 'APPROACHING_TURN':
        // One short pulse
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'WRONG_DIRECTION':
        // Two longer/stronger pulses
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        await delay(260);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
      case 'DESTINATION_REACHED':
        // Three short celebratory pulses
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        await delay(140);
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        await delay(140);
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
    }
  } catch {
    // Haptics may be unsupported on web or certain emulators; fail silently.
  }
}

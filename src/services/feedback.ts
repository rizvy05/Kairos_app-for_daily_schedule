import * as Haptics from 'expo-haptics';

/** All haptic helpers swallow errors: haptics are a nicety and may be unavailable (e.g. web/simulators). */

export function hapticTap(): void {
  void Haptics.selectionAsync().catch(() => {});
}

export function hapticImpact(): void {
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

export function hapticSuccess(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
}

export function hapticWarning(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
}

export function hapticError(): void {
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}

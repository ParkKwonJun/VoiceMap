import * as Haptics from 'expo-haptics';
import { Vibration } from 'react-native';

// 진동 패턴 (시끄러운 환경 대비)
const PATTERNS = {
  light: null,         // 짧은 햅틱
  medium: null,
  success: [0, 100, 50, 100],  // 성공 패턴
  warning: [0, 200, 100, 200], // 경고 패턴
  turn_left: [0, 100, 50, 100, 50, 300],
  turn_right: [0, 300, 50, 100, 50, 100],
  arrive: [0, 100, 50, 100, 50, 100, 50, 500],
};

export const triggerHaptic = async (type = 'light') => {
  try {
    switch (type) {
      case 'light':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'success':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'warning':
        await Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        break;
      case 'turn_left':
        Vibration.vibrate(PATTERNS.turn_left);
        break;
      case 'turn_right':
        Vibration.vibrate(PATTERNS.turn_right);
        break;
      case 'arrive':
        Vibration.vibrate(PATTERNS.arrive);
        break;
      default:
        await Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch (e) {
    // 햅틱 미지원 기기 대비 — 그냥 진동으로 폴백
    Vibration.vibrate(100);
  }
};

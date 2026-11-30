import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Vibration,
  AccessibilityInfo,
} from 'react-native';
import { speak } from '../utils/voiceHelper';
import { triggerHaptic } from '../utils/hapticHelper';

export default function HomeScreen({ navigation }) {
  const tapCount = useRef(0);
  const tapTimer = useRef(null);

  useEffect(() => {
    speak('소리길맵입니다. 화면을 한 번 탭하면 목적지 검색, 두 번 탭하면 즐겨찾기, 세 번 탭하면 긴급 연락입니다.');
  }, []);

  const handleScreenTap = () => {
    tapCount.current += 1;
    triggerHaptic('light');

    if (tapTimer.current) clearTimeout(tapTimer.current);

    tapTimer.current = setTimeout(() => {
      const count = tapCount.current;
      tapCount.current = 0;

      if (count === 1) {
        speak('목적지를 말씀해주세요');
        navigation.navigate('Search');
      } else if (count === 2) {
        speak('즐겨찾기 화면입니다');
        navigation.navigate('Bookmarks');
      } else if (count >= 3) {
        speak('긴급 연락 화면입니다');
        navigation.navigate('Emergency');
      }
    }, 400);
  };

  return (
    <TouchableOpacity
      style={styles.container}
      onPress={handleScreenTap}
      activeOpacity={1}
      accessible={true}
      accessibilityLabel="소리길맵 메인 화면. 탭 횟수로 기능을 선택하세요"
    >
      <View style={styles.logoArea}>
        <Text style={styles.logoText}>🔊</Text>
        <Text style={styles.appName}>소리길맵</Text>
        <Text style={styles.subtitle}>SOUND ROAD MAP</Text>
      </View>

      <View style={styles.guideArea}>
        <GuideItem icon="👆" text="1번 탭 — 목적지 검색" />
        <GuideItem icon="✌️" text="2번 탭 — 즐겨찾기" />
        <GuideItem icon="🤟" text="3번 탭 — 긴급 연락" />
      </View>

      <Text style={styles.hint}>화면 어디든 탭하세요</Text>
    </TouchableOpacity>
  );
}

function GuideItem({ icon, text }) {
  return (
    <View style={styles.guideItem}>
      <Text style={styles.guideIcon}>{icon}</Text>
      <Text style={styles.guideText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d0d1a',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  logoArea: {
    alignItems: 'center',
    marginBottom: 60,
  },
  logoText: {
    fontSize: 72,
    marginBottom: 12,
  },
  appName: {
    fontSize: 36,
    fontWeight: 'bold',
    color: '#ffffff',
    letterSpacing: 2,
  },
  subtitle: {
    fontSize: 14,
    color: '#8888aa',
    letterSpacing: 4,
    marginTop: 4,
  },
  guideArea: {
    width: '100%',
    gap: 16,
    marginBottom: 48,
  },
  guideItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    padding: 20,
    gap: 16,
  },
  guideIcon: {
    fontSize: 28,
  },
  guideText: {
    fontSize: 20,
    color: '#ffffff',
    fontWeight: '600',
  },
  hint: {
    fontSize: 16,
    color: '#555577',
    marginTop: 8,
  },
});

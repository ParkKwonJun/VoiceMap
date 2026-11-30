import { useEffect, useRef } from 'react';
import * as Battery from 'expo-battery';
import * as SMS from 'expo-sms';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { speak } from '../utils/voiceHelper';
import { triggerHaptic } from '../utils/hapticHelper';

export const useBatteryMonitor = () => {
  const lastWarningLevel = useRef(null);
  const intervalRef = useRef(null);

  useEffect(() => {
    startMonitoring();
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const startMonitoring = async () => {
    intervalRef.current = setInterval(async () => {
      const level = await Battery.getBatteryLevelAsync();
      const percent = Math.round(level * 100);

      // 20% 이하 — 경고
      if (percent <= 20 && lastWarningLevel.current !== '20') {
        lastWarningLevel.current = '20';
        speak(`배터리가 ${percent}퍼센트입니다. 충전이 필요합니다`);
        triggerHaptic('warning');
      }

      // 10% 이하 — 강한 경고
      if (percent <= 10 && lastWarningLevel.current !== '10') {
        lastWarningLevel.current = '10';
        speak(`배터리가 ${percent}퍼센트입니다. 매우 위험합니다. 즉시 충전하세요`);
        triggerHaptic('warning');
      }

      // 5% 이하 — 보호자 SMS 준비
      if (percent <= 5 && lastWarningLevel.current !== '5') {
        lastWarningLevel.current = '5';
        speak(`배터리가 ${percent}퍼센트입니다. 보호자에게 현재 위치를 전송합니다`);
        await sendEmergencyLocationSMS();
      }
    }, 60000); // 1분마다 체크
  };

  const sendEmergencyLocationSMS = async () => {
    try {
      const saved = await AsyncStorage.getItem('emergency_contacts');
      const contacts = saved ? JSON.parse(saved) : [];
      if (!contacts.length) return;

      const isAvailable = await SMS.isAvailableAsync();
      if (!isAvailable) return;

      const { status } = await Location.requestForegroundPermissionsAsync();
      let locationText = '위치 정보 없음';
      let mapsUrl = '';

      if (status === 'granted') {
        const loc = await Location.getCurrentPositionAsync({});
        locationText = `위도: ${loc.coords.latitude.toFixed(5)}, 경도: ${loc.coords.longitude.toFixed(5)}`;
        mapsUrl = `https://maps.google.com/?q=${loc.coords.latitude},${loc.coords.longitude}`;
      }

      const message = `[소리길맵 배터리 부족 알림]\n배터리가 거의 소진되었습니다.\n마지막 위치: ${locationText}\n${mapsUrl}`;
      const phones = contacts.map((c) => c.phone);

      await SMS.sendSMSAsync(phones, message);
    } catch (e) {
      // SMS 전송 실패 — 무시
    }
  };
};

import React, { useEffect, useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Vibration,
} from 'react-native';
import MapView, { Marker, Polyline, Circle } from 'react-native-maps';
import * as Location from 'expo-location';
import { speak } from '../utils/voiceHelper';
import { triggerHaptic } from '../utils/hapticHelper';
import { saveBookmark } from '../utils/storageHelper';
import { mockRouteSteps, mockCongestionZones } from '../utils/mockData';

export default function NavigationScreen({ route, navigation }) {
  const { destination, origin } = route.params || {};
  const [currentLocation, setCurrentLocation] = useState(origin);
  const [stepIndex, setStepIndex] = useState(0);
  const [isNavigating, setIsNavigating] = useState(true);
  const [showMap, setShowMap] = useState(true);
  const locationSub = useRef(null);

  const steps = mockRouteSteps;
  const currentStep = steps[stepIndex];

  useEffect(() => {
    startNavigation();
    return () => {
      if (locationSub.current) locationSub.current.remove();
    };
  }, []);

  useEffect(() => {
    if (currentStep) {
      speak(currentStep.instruction);
      triggerHaptic('medium');
    }
  }, [stepIndex]);

  const startNavigation = async () => {
    speak(`${destination?.name || '목적지'}까지 길 안내를 시작합니다. ${steps[0]?.instruction}`);

    locationSub.current = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.High, distanceInterval: 10 },
      (loc) => {
        setCurrentLocation(loc.coords);
        checkStepProgress(loc.coords);
      }
    );
  };

  const checkStepProgress = (coords) => {
    // 실제 구현: 현재 위치와 다음 waypoint 거리 계산
    // MVP에서는 타이머 기반 시뮬레이션
  };

  const nextStep = () => {
    if (stepIndex < steps.length - 1) {
      setStepIndex((prev) => prev + 1);
    } else {
      speak('목적지에 도착했습니다. 수고하셨습니다.');
      triggerHaptic('success');
    }
  };

  const prevStep = () => {
    if (stepIndex > 0) {
      setStepIndex((prev) => prev - 1);
    }
  };

  const handleSaveBookmark = async () => {
    if (destination) {
      await saveBookmark(destination);
      speak('즐겨찾기에 저장했습니다');
      triggerHaptic('light');
    }
  };

  const handleStop = () => {
    speak('길 안내를 종료합니다');
    if (locationSub.current) locationSub.current.remove();
    navigation.navigate('Home');
  };

  return (
    <View style={styles.container}>
      {/* 지도 영역 */}
      {showMap && currentLocation && (
        <MapView
          style={styles.map}
          region={{
            latitude: currentLocation.latitude,
            longitude: currentLocation.longitude,
            latitudeDelta: 0.005,
            longitudeDelta: 0.005,
          }}
          accessibilityLabel="지도"
        >
          <Marker
            coordinate={{
              latitude: currentLocation.latitude,
              longitude: currentLocation.longitude,
            }}
            title="현재 위치"
          />
          {destination?.coordinate && (
            <Marker
              coordinate={destination.coordinate}
              title={destination.name}
              pinColor="blue"
            />
          )}
          {/* 혼잡 구역 표시 */}
          {mockCongestionZones.map((zone) => (
            <Circle
              key={zone.id}
              center={zone.coordinate}
              radius={zone.radius}
              fillColor="rgba(255,80,80,0.25)"
              strokeColor="rgba(255,80,80,0.8)"
            />
          ))}
        </MapView>
      )}

      {/* 안내 패널 */}
      <View style={styles.panel}>
        {/* 현재 지시 */}
        <TouchableOpacity
          style={styles.instructionBox}
          onPress={() => speak(currentStep?.instruction)}
          accessible
          accessibilityLabel={currentStep?.instruction}
        >
          <Text style={styles.stepIcon}>{currentStep?.icon || '🚶'}</Text>
          <Text style={styles.instruction}>
            {currentStep?.instruction || '길 안내 중...'}
          </Text>
          <Text style={styles.distance}>{currentStep?.distance || ''}</Text>
        </TouchableOpacity>

        {/* 혼잡/우회 알림 */}
        <View style={styles.alertBox}>
          <Text style={styles.alertText}>
            🔴 전방 100m 공사 구역 — 우회 경로 적용됨
          </Text>
        </View>

        {/* 버스 정보 */}
        {currentStep?.busInfo && (
          <View style={styles.busBox}>
            <Text style={styles.busText}>
              🚌 저상버스 {currentStep.busInfo.number}번 — {currentStep.busInfo.eta}분 후 도착
            </Text>
          </View>
        )}

        {/* 컨트롤 버튼 */}
        <View style={styles.controls}>
          <TouchableOpacity style={styles.ctrlBtn} onPress={prevStep}>
            <Text style={styles.ctrlIcon}>◀</Text>
            <Text style={styles.ctrlLabel}>이전</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.ctrlBtnMain} onPress={nextStep}>
            <Text style={styles.ctrlIconMain}>▶</Text>
            <Text style={styles.ctrlLabelMain}>다음</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.ctrlBtn} onPress={handleSaveBookmark}>
            <Text style={styles.ctrlIcon}>★</Text>
            <Text style={styles.ctrlLabel}>저장</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.ctrlBtn, { backgroundColor: '#3a1a1a' }]}
            onPress={handleStop}
          >
            <Text style={styles.ctrlIcon}>■</Text>
            <Text style={styles.ctrlLabel}>종료</Text>
          </TouchableOpacity>
        </View>

        {/* 진행 표시 */}
        <Text style={styles.progress}>
          {stepIndex + 1} / {steps.length} 단계
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0d0d1a' },
  map: { flex: 1 },
  panel: {
    backgroundColor: '#0d0d1a',
    padding: 20,
    paddingBottom: 36,
    gap: 12,
  },
  instructionBox: {
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    padding: 20,
    alignItems: 'center',
  },
  stepIcon: { fontSize: 40, marginBottom: 8 },
  instruction: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#ffffff',
    textAlign: 'center',
  },
  distance: {
    fontSize: 18,
    color: '#8888ff',
    marginTop: 6,
  },
  alertBox: {
    backgroundColor: '#2a1a1a',
    borderRadius: 10,
    padding: 12,
  },
  alertText: { color: '#ff8888', fontSize: 15 },
  busBox: {
    backgroundColor: '#1a2a1a',
    borderRadius: 10,
    padding: 12,
  },
  busText: { color: '#88ff88', fontSize: 15 },
  controls: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
  },
  ctrlBtn: {
    backgroundColor: '#1a1a2e',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    flex: 1,
  },
  ctrlBtnMain: {
    backgroundColor: '#2222aa',
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    flex: 1.5,
  },
  ctrlIcon: { fontSize: 20, color: '#ffffff' },
  ctrlIconMain: { fontSize: 24, color: '#ffffff' },
  ctrlLabel: { fontSize: 13, color: '#aaaacc', marginTop: 4 },
  ctrlLabelMain: { fontSize: 15, color: '#ffffff', marginTop: 4, fontWeight: 'bold' },
  progress: {
    textAlign: 'center',
    color: '#555577',
    fontSize: 14,
  },
});

import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import * as SMS from 'expo-sms';
import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { speak } from '../utils/voiceHelper';
import { triggerHaptic } from '../utils/hapticHelper';

export default function EmergencyScreen({ navigation }) {
  const [contacts, setContacts] = useState([]);
  const [newContact, setNewContact] = useState({ name: '', phone: '' });
  const [lastLocation, setLastLocation] = useState(null);

  useEffect(() => {
    loadContacts();
    getCurrentLocation();
    speak('긴급 연락 화면입니다. 보호자 번호를 등록하세요.');
  }, []);

  const loadContacts = async () => {
    const saved = await AsyncStorage.getItem('emergency_contacts');
    if (saved) setContacts(JSON.parse(saved));
  };

  const saveContacts = async (list) => {
    await AsyncStorage.setItem('emergency_contacts', JSON.stringify(list));
  };

  const getCurrentLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status === 'granted') {
      const loc = await Location.getCurrentPositionAsync({});
      setLastLocation(loc.coords);
    }
  };

  const addContact = async () => {
    if (!newContact.name || !newContact.phone) {
      speak('이름과 전화번호를 입력해주세요');
      return;
    }
    const updated = [
      ...contacts,
      { ...newContact, id: Date.now().toString() },
    ];
    setContacts(updated);
    await saveContacts(updated);
    speak(`${newContact.name} 등록 완료`);
    setNewContact({ name: '', phone: '' });
  };

  const sendEmergencySMS = async () => {
    if (contacts.length === 0) {
      speak('등록된 보호자가 없습니다');
      return;
    }

    const isAvailable = await SMS.isAvailableAsync();
    if (!isAvailable) {
      speak('SMS를 보낼 수 없습니다');
      return;
    }

    const locationText = lastLocation
      ? `위도: ${lastLocation.latitude.toFixed(5)}, 경도: ${lastLocation.longitude.toFixed(5)}`
      : '위치 정보 없음';

    const message = `[소리길맵 긴급 알림] 사용자의 마지막 위치입니다.\n${locationText}\nGoogle 지도: https://maps.google.com/?q=${lastLocation?.latitude},${lastLocation?.longitude}`;

    const phones = contacts.map((c) => c.phone);

    await SMS.sendSMSAsync(phones, message);
    speak('보호자에게 위치를 전송했습니다');
    triggerHaptic('success');
  };

  return (
    <View style={styles.container}>
      <TouchableOpacity
        style={styles.backBtn}
        onPress={() => {
          speak('뒤로 갑니다');
          navigation.goBack();
        }}
      >
        <Text style={styles.backText}>← 뒤로</Text>
      </TouchableOpacity>

      <Text style={styles.title}>긴급 연락</Text>

      {/* 긴급 전송 버튼 */}
      <TouchableOpacity
        style={styles.emergencyBtn}
        onPress={sendEmergencySMS}
        accessible
        accessibilityLabel="보호자에게 현재 위치 전송"
      >
        <Text style={styles.emergencyBtnIcon}>🚨</Text>
        <Text style={styles.emergencyBtnText}>보호자에게 위치 전송</Text>
      </TouchableOpacity>

      {/* 보호자 목록 */}
      <Text style={styles.sectionTitle}>등록된 보호자</Text>
      {contacts.map((c) => (
        <View key={c.id} style={styles.contactCard}>
          <Text style={styles.contactName}>{c.name}</Text>
          <Text style={styles.contactPhone}>{c.phone}</Text>
          <TouchableOpacity
            onPress={async () => {
              const updated = contacts.filter((x) => x.id !== c.id);
              setContacts(updated);
              await saveContacts(updated);
              speak(`${c.name} 삭제`);
            }}
          >
            <Text style={styles.deleteText}>삭제</Text>
          </TouchableOpacity>
        </View>
      ))}

      {/* 보호자 추가 */}
      <Text style={styles.sectionTitle}>보호자 추가</Text>
      <TextInput
        style={styles.input}
        placeholder="이름"
        placeholderTextColor="#555577"
        value={newContact.name}
        onChangeText={(t) => setNewContact({ ...newContact, name: t })}
      />
      <TextInput
        style={styles.input}
        placeholder="전화번호"
        placeholderTextColor="#555577"
        keyboardType="phone-pad"
        value={newContact.phone}
        onChangeText={(t) => setNewContact({ ...newContact, phone: t })}
      />
      <TouchableOpacity style={styles.addBtn} onPress={addContact}>
        <Text style={styles.addBtnText}>+ 추가</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0d0d1a',
    padding: 24,
    paddingTop: 60,
  },
  backBtn: { marginBottom: 16 },
  backText: { color: '#8888ff', fontSize: 18 },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 20,
  },
  emergencyBtn: {
    backgroundColor: '#aa2222',
    borderRadius: 20,
    padding: 24,
    alignItems: 'center',
    marginBottom: 28,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  emergencyBtnIcon: { fontSize: 32 },
  emergencyBtnText: { fontSize: 22, fontWeight: 'bold', color: '#ffffff' },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#8888aa',
    marginBottom: 10,
    marginTop: 4,
  },
  contactCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: 12,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
    gap: 12,
  },
  contactName: { fontSize: 18, color: '#ffffff', flex: 1 },
  contactPhone: { fontSize: 16, color: '#8888aa', flex: 1 },
  deleteText: { color: '#ff6666', fontSize: 15 },
  input: {
    backgroundColor: '#1a1a2e',
    borderRadius: 12,
    padding: 16,
    fontSize: 18,
    color: '#ffffff',
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#3333aa',
  },
  addBtn: {
    backgroundColor: '#2222aa',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
  },
  addBtnText: { color: '#ffffff', fontSize: 18, fontWeight: 'bold' },
});

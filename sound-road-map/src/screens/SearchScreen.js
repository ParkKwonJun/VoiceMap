import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
} from 'react-native';
import * as Location from 'expo-location';
import { speak } from '../utils/voiceHelper';
import { triggerHaptic } from '../utils/hapticHelper';
import { mockSearchPlaces } from '../utils/mockData';

export default function SearchScreen({ navigation }) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState([]);
  const [currentLocation, setCurrentLocation] = useState(null);

  useEffect(() => {
    speak('목적지를 입력하거나 말씀해주세요');
    getLocation();
  }, []);

  const getLocation = async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') {
      speak('위치 권한이 필요합니다');
      return;
    }
    const loc = await Location.getCurrentPositionAsync({});
    setCurrentLocation(loc.coords);
  };

  const handleSearch = (text) => {
    setQuery(text);
    if (text.length > 1) {
      // 실제 환경에서는 Google Places API 호출
      const filtered = mockSearchPlaces.filter((p) =>
        p.name.includes(text)
      );
      setResults(filtered);
    } else {
      setResults([]);
    }
  };

  const selectDestination = (place) => {
    triggerHaptic('medium');
    speak(`${place.name}으로 길 안내를 시작합니다`);
    navigation.navigate('Navigation', {
      destination: place,
      origin: currentLocation,
    });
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

      <Text style={styles.title}>목적지 검색</Text>

      <TextInput
        style={styles.input}
        value={query}
        onChangeText={handleSearch}
        placeholder="장소 이름을 입력하세요"
        placeholderTextColor="#555577"
        autoFocus
        accessible
        accessibilityLabel="목적지 입력칸"
      />

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity
            style={styles.resultItem}
            onPress={() => selectDestination(item)}
            accessible
            accessibilityLabel={`${item.name}, ${item.address}`}
          >
            <Text style={styles.placeName}>{item.name}</Text>
            <Text style={styles.placeAddress}>{item.address}</Text>
          </TouchableOpacity>
        )}
        ListEmptyComponent={
          query.length > 0 ? (
            <Text style={styles.emptyText}>검색 결과가 없습니다</Text>
          ) : null
        }
      />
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
  backBtn: {
    marginBottom: 16,
  },
  backText: {
    color: '#8888ff',
    fontSize: 18,
  },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 20,
  },
  input: {
    backgroundColor: '#1a1a2e',
    borderRadius: 14,
    padding: 18,
    fontSize: 20,
    color: '#ffffff',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#3333aa',
  },
  resultItem: {
    backgroundColor: '#1a1a2e',
    borderRadius: 14,
    padding: 20,
    marginBottom: 10,
  },
  placeName: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#ffffff',
  },
  placeAddress: {
    fontSize: 15,
    color: '#8888aa',
    marginTop: 4,
  },
  emptyText: {
    color: '#8888aa',
    fontSize: 18,
    textAlign: 'center',
    marginTop: 40,
  },
});

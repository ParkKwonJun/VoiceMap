import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
} from 'react-native';
import { getBookmarks, removeBookmark } from '../utils/storageHelper';
import { speak } from '../utils/voiceHelper';
import { triggerHaptic } from '../utils/hapticHelper';

export default function BookmarkScreen({ navigation }) {
  const [bookmarks, setBookmarks] = useState([]);

  useEffect(() => {
    loadBookmarks();
  }, []);

  const loadBookmarks = async () => {
    const saved = await getBookmarks();
    setBookmarks(saved);
    if (saved.length === 0) {
      speak('저장된 즐겨찾기가 없습니다');
    } else {
      speak(`즐겨찾기 ${saved.length}개가 있습니다. 항목을 탭하면 길 안내를 시작합니다`);
    }
  };

  const goToBookmark = (place, reverse = false) => {
    triggerHaptic('medium');
    if (reverse) {
      speak(`${place.name}에서 현재 위치로 역방향 길 안내를 시작합니다`);
      navigation.navigate('Navigation', {
        destination: { name: '현재 위치', coordinate: null },
        origin: place.coordinate,
        isReverse: true,
      });
    } else {
      speak(`${place.name}으로 길 안내를 시작합니다`);
      navigation.navigate('Navigation', {
        destination: place,
        origin: null,
      });
    }
  };

  const handleDelete = (place) => {
    Alert.alert(
      '즐겨찾기 삭제',
      `${place.name}을 삭제할까요?`,
      [
        { text: '취소', style: 'cancel' },
        {
          text: '삭제',
          style: 'destructive',
          onPress: async () => {
            await removeBookmark(place.id);
            speak(`${place.name} 삭제했습니다`);
            loadBookmarks();
          },
        },
      ]
    );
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

      <Text style={styles.title}>즐겨찾기</Text>

      <FlatList
        data={bookmarks}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.bookmarkCard}>
            <TouchableOpacity
              style={styles.bookmarkMain}
              onPress={() => goToBookmark(item)}
              accessible
              accessibilityLabel={`${item.name}으로 길 안내`}
            >
              <Text style={styles.bookmarkIcon}>📍</Text>
              <View style={styles.bookmarkInfo}>
                <Text style={styles.bookmarkName}>{item.name}</Text>
                <Text style={styles.bookmarkAddress}>{item.address}</Text>
              </View>
            </TouchableOpacity>

            <View style={styles.bookmarkActions}>
              {/* 역방향 */}
              <TouchableOpacity
                style={styles.reverseBtn}
                onPress={() => goToBookmark(item, true)}
                accessible
                accessibilityLabel={`${item.name}에서 돌아오는 역방향 안내`}
              >
                <Text style={styles.reverseBtnText}>↩ 역방향</Text>
              </TouchableOpacity>

              {/* 삭제 */}
              <TouchableOpacity
                style={styles.deleteBtn}
                onPress={() => handleDelete(item)}
                accessible
                accessibilityLabel={`${item.name} 삭제`}
              >
                <Text style={styles.deleteBtnText}>🗑</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.emptyArea}>
            <Text style={styles.emptyIcon}>📂</Text>
            <Text style={styles.emptyText}>저장된 즐겨찾기가 없습니다</Text>
            <Text style={styles.emptyHint}>
              길 안내 중 ★ 버튼을 눌러 저장하세요
            </Text>
          </View>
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
  backBtn: { marginBottom: 16 },
  backText: { color: '#8888ff', fontSize: 18 },
  title: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#ffffff',
    marginBottom: 20,
  },
  bookmarkCard: {
    backgroundColor: '#1a1a2e',
    borderRadius: 16,
    marginBottom: 12,
    overflow: 'hidden',
  },
  bookmarkMain: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    gap: 14,
  },
  bookmarkIcon: { fontSize: 28 },
  bookmarkInfo: { flex: 1 },
  bookmarkName: { fontSize: 20, fontWeight: 'bold', color: '#ffffff' },
  bookmarkAddress: { fontSize: 14, color: '#8888aa', marginTop: 4 },
  bookmarkActions: {
    flexDirection: 'row',
    borderTopWidth: 1,
    borderTopColor: '#2a2a44',
  },
  reverseBtn: {
    flex: 1,
    padding: 14,
    alignItems: 'center',
    backgroundColor: '#1a1a3e',
  },
  reverseBtnText: { color: '#8888ff', fontSize: 16, fontWeight: '600' },
  deleteBtn: {
    padding: 14,
    paddingHorizontal: 20,
    backgroundColor: '#2a1a1a',
    alignItems: 'center',
  },
  deleteBtnText: { fontSize: 20 },
  emptyArea: { alignItems: 'center', marginTop: 80 },
  emptyIcon: { fontSize: 60, marginBottom: 16 },
  emptyText: { fontSize: 20, color: '#8888aa' },
  emptyHint: { fontSize: 15, color: '#555577', marginTop: 8 },
});

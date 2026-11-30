import AsyncStorage from '@react-native-async-storage/async-storage';

const BOOKMARKS_KEY = 'bookmarks';

export const getBookmarks = async () => {
  const json = await AsyncStorage.getItem(BOOKMARKS_KEY);
  return json ? JSON.parse(json) : [];
};

export const saveBookmark = async (place) => {
  const existing = await getBookmarks();
  const alreadyExists = existing.some((b) => b.id === place.id);
  if (alreadyExists) return;
  const updated = [...existing, { ...place, savedAt: Date.now() }];
  await AsyncStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updated));
};

export const removeBookmark = async (placeId) => {
  const existing = await getBookmarks();
  const updated = existing.filter((b) => b.id !== placeId);
  await AsyncStorage.setItem(BOOKMARKS_KEY, JSON.stringify(updated));
};

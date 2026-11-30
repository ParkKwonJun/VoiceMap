import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import HomeScreen from './src/screens/HomeScreen';
import NavigationScreen from './src/screens/NavigationScreen';
import BookmarkScreen from './src/screens/BookmarkScreen';
import SearchScreen from './src/screens/SearchScreen';
import EmergencyScreen from './src/screens/EmergencyScreen';

import { useBatteryMonitor } from './src/hooks/useBatteryMonitor';
import { speak } from './src/utils/voiceHelper';

const Stack = createNativeStackNavigator();

export default function App() {
  useBatteryMonitor();

  useEffect(() => {
    // 앱 시작 시 음성 안내
    setTimeout(() => {
      speak('소리길맵입니다. 화면을 한 번 탭하면 목적지 검색, 두 번 탭하면 즐겨찾기입니다.');
    }, 1000);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <NavigationContainer>
          <Stack.Navigator
            initialRouteName="Home"
            screenOptions={{ headerShown: false }}
          >
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="Search" component={SearchScreen} />
            <Stack.Screen name="Navigation" component={NavigationScreen} />
            <Stack.Screen name="Bookmarks" component={BookmarkScreen} />
            <Stack.Screen name="Emergency" component={EmergencyScreen} />
          </Stack.Navigator>
        </NavigationContainer>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

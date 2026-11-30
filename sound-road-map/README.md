# 소리길맵 (Sound Road Map)

시각장애인을 위한 AI 음성 길 안내 앱

## 실행 방법

```bash
cd sound-road-map
npm install
npx expo start
```

QR코드를 Expo Go 앱으로 스캔하면 Android/iOS 모두 즉시 실행됩니다.

## Google Maps API 키 설정

`app.json` 에서 `YOUR_GOOGLE_MAPS_API_KEY` 를 실제 키로 교체하세요.

## 화면 구조

| 화면 | 파일 | 기능 |
|------|------|------|
| 홈 | HomeScreen.js | 탭 횟수로 기능 선택 |
| 검색 | SearchScreen.js | 목적지 검색 |
| 길 안내 | NavigationScreen.js | 음성+진동 단계별 안내 |
| 즐겨찾기 | BookmarkScreen.js | 저장 경로 + 역방향 |
| 긴급 연락 | EmergencyScreen.js | 보호자 위치 SMS |

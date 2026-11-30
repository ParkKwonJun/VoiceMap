// MVP용 Mock 데이터 — 실제 환경에선 Google Maps Directions API로 교체

export const mockSearchPlaces = [
  {
    id: '1',
    name: '서울역',
    address: '서울특별시 용산구 한강대로 405',
    coordinate: { latitude: 37.5546, longitude: 126.9707 },
  },
  {
    id: '2',
    name: '강남역',
    address: '서울특별시 강남구 강남대로 396',
    coordinate: { latitude: 37.498, longitude: 127.0276 },
  },
  {
    id: '3',
    name: '홍대입구역',
    address: '서울특별시 마포구 양화로 160',
    coordinate: { latitude: 37.5572, longitude: 126.9247 },
  },
  {
    id: '4',
    name: '잠실역',
    address: '서울특별시 송파구 올림픽로 240',
    coordinate: { latitude: 37.5133, longitude: 127.1002 },
  },
  {
    id: '5',
    name: '신촌역',
    address: '서울특별시 서대문구 신촌로 83',
    coordinate: { latitude: 37.5553, longitude: 126.9369 },
  },
];

export const mockRouteSteps = [
  {
    id: 's1',
    instruction: '직진하여 50미터 이동하세요',
    distance: '50m',
    icon: '⬆️',
  },
  {
    id: 's2',
    instruction: '음성 신호등 교차로에서 왼쪽으로 돌아서 30미터 이동하세요',
    distance: '30m',
    icon: '↰',
  },
  {
    id: 's3',
    instruction: '공사 구역을 우회하여 오른쪽으로 20미터 이동하세요',
    distance: '20m',
    icon: '↱',
  },
  {
    id: 's4',
    instruction: '버스 정류장입니다. 저상버스 472번을 타세요. 3분 후 도착 예정',
    distance: '버스 탑승',
    icon: '🚌',
    busInfo: { number: '472', eta: 3 },
  },
  {
    id: 's5',
    instruction: '다음 정류장에서 내리세요',
    distance: '2정거장',
    icon: '🔔',
  },
  {
    id: 's6',
    instruction: '목적지까지 100미터 직진하세요',
    distance: '100m',
    icon: '⬆️',
  },
  {
    id: 's7',
    instruction: '목적지에 도착했습니다',
    distance: '도착',
    icon: '📍',
  },
];

export const mockCongestionZones = [
  {
    id: 'cz1',
    name: '공사 구역',
    coordinate: { latitude: 37.5553, longitude: 126.9369 },
    radius: 80,
    type: 'construction',
  },
  {
    id: 'cz2',
    name: '축제 통제 구역',
    coordinate: { latitude: 37.5572, longitude: 126.924 },
    radius: 150,
    type: 'event',
  },
];

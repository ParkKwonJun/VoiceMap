import { getStorageItem, setStorageItem } from '../utils/storage.js';

const NEARBY = {
    '편의점': 'convenience store', '카페': 'cafe', '커피': 'cafe', '약국': 'pharmacy',
    '병원': 'hospital', '화장실': 'toilet', '은행': 'bank', '주유소': 'gas station',
    '음식점': 'restaurant', '식당': 'restaurant', '마트': 'supermarket', '슈퍼': 'supermarket',
    '빵집': 'bakery', '베이커리': 'bakery', '공원': 'park', '학교': 'school',
    '도서관': 'library', '우체국': 'post office', '경찰서': 'police', '지하철역': 'subway station',
    '버스정류장': 'bus stop', '정류장': 'bus stop', '주차장': 'parking',
    '횡단보도': 'crossing', '복지관': 'welfare center', '엘리베이터': 'elevator',
    '응급실': 'emergency room', '놀이터': 'playground', '시장': 'market',
  };
  const CORRECTIONS = {
    '여남': '연암', '연남': '연암', '여남공과': '연암공과', '연남공과': '연암공과',
    '부싼': '부산', '해운데': '해운대', '해운떼': '해운대', '편이점': '편의점',
    '편의젬': '편의점', '약쿡': '약국', '야국': '약국', '병웡': '병원',
    '벼원': '병원', '화장시': '화장실', '경찰소': '경찰서',
  };

  function correctSpeech(value) {
    let result = String(value || '').replace(/\s+/g, ' ').trim();
    Object.keys(CORRECTIONS).forEach((wrong) => { result = result.replaceAll(wrong, CORRECTIONS[wrong]); });
    return result;
  }

  function correctEmailSpeech(value) {
    return String(value || '').replace(/\s+/g, '')
      .replace(/앳|골뱅이/g, '@')
      .replace(/닷씨오닷케이알/g, '.co.kr')
      .replace(/닷컴/g, '.com')
      .replace(/닷넷/g, '.net')
      .replace(/닷케이알/g, '.kr')
      .replace(/점/g, '.');
  }

  function distance(lat1, lng1, lat2, lng2) {
    const radians = Math.PI / 180;
    const dLat = (lat2 - lat1) * radians;
    const dLng = (lng2 - lng1) * radians;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * radians) * Math.cos(lat2 * radians) * Math.sin(dLng / 2) ** 2;
    return 6371000 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function formatDistance(meters) {
    return meters < 1000 ? `${Math.round(meters)}m` : `${(meters / 1000).toFixed(1)}km`;
  }

  function formatTime(seconds) {
    const minutes = Math.round(seconds / 60);
    if (minutes < 1) return '1분 미만';
    if (minutes < 60) return `${minutes}분`;
    return `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`;
  }

  function fixWithHistory(query) {
    const corrected = correctSpeech(query);
    try {
      const history = JSON.parse(getStorageItem('voicemap_search_history', '[]'));
      const normalized = corrected.replace(/\s/g, '').toLowerCase();
      const match = history.find((item) => {
        const old = item.replace(/\s/g, '').toLowerCase();
        return (old.includes(normalized) || normalized.includes(old)) && Math.abs(old.length - normalized.length) <= 3;
      });
      return match || corrected;
    } catch {
      return corrected;
    }
  }

  function saveSearch(query) {
    try {
      const previous = JSON.parse(getStorageItem('voicemap_search_history', '[]'));
      const history = [query, ...previous.filter((item) => item !== query)].slice(0, 20);
      setStorageItem('voicemap_search_history', JSON.stringify(history));
    } catch (error) {
      console.error('검색 기록을 저장하지 못했습니다.', error);
    }
  }

  async function searchPlaces(query, location) {
    const normalized = fixWithHistory(query);
    const compact = normalized.replace(/\s+/g, '');
    const nearbyKey = Object.keys(NEARBY).find((key) => compact.includes(key));
    const nearby = /근처|가까운|주변|근방/.test(compact) && nearbyKey;
    const searchTerm = nearby ? NEARBY[nearbyKey] : normalized;
    const params = new URLSearchParams({ format: 'json', q: searchTerm, limit: '10', 'accept-language': 'ko' });
    if (location) {
      const radius = nearby ? 0.02 : 0.5;
      params.set('viewbox', `${location.lng - radius},${location.lat + radius},${location.lng + radius},${location.lat - radius}`);
      params.set('bounded', nearby ? '1' : '0');
    }
    let response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
    if (!response.ok) throw new Error('장소 검색 서비스에 연결할 수 없습니다.');
    let results = await response.json();
    if (nearby && !results.length) {
      const fallback = new URLSearchParams({ format: 'json', q: nearbyKey, limit: '10', 'accept-language': 'ko' });
      response = await fetch(`https://nominatim.openstreetmap.org/search?${fallback}`);
      if (!response.ok) throw new Error('주변 장소 검색에 실패했습니다.');
      results = await response.json();
    }
    const places = (results || []).map((item) => ({
      name: item.display_name.split(',')[0],
      address: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
      distance: location ? distance(location.lat, location.lng, Number(item.lat), Number(item.lon)) : null,
    })).sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity));
    if (places[0]) saveSearch(places[0].name);
    return { query: normalized, category: nearby ? nearbyKey : null, places };
  }

  async function getRoute(from, to, profile = 'foot') {
    const mode = profile || 'foot';
    const url = `https://router.project-osrm.org/route/v1/${mode}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('경로를 계산할 수 없습니다.');
    const data = await response.json();
    // OSRM responses do not identify the profile used; verify server profile configuration or test pedestrian-only segments before trusting walking routes.
    return data.routes?.[0] || null;
  }

  function instructionFor(step) {
    const maneuver = step.maneuver || {};
    const name = step.name ? ` ${step.name}` : '';
    const distanceText = step.distance > 0 ? ` 약 ${formatDistance(step.distance)}` : '';
    if (maneuver.type === 'depart') return `출발합니다.${name}을(를) 따라 이동하세요.${distanceText}`;
    if (maneuver.type === 'arrive') return '목적지에 도착했습니다!';
    if (maneuver.type === 'turn') {
      const direction = maneuver.modifier?.includes('left') ? '왼쪽' : maneuver.modifier?.includes('right') ? '오른쪽' : '';
      return `${direction ? `${direction}으로 돌아서` : ''}${name} 방향으로 가세요.${distanceText}`;
    }
    if (maneuver.type === 'roundabout') return `회전교차로에서${name} 방향으로 나가세요.${distanceText}`;
    return `${name || '앞으로'} 방향으로 직진하세요.${distanceText}`;
  }

export { NEARBY, CORRECTIONS, correctSpeech, correctEmailSpeech, distance, formatDistance, formatTime, fixWithHistory, saveSearch, searchPlaces, getRoute, instructionFor };

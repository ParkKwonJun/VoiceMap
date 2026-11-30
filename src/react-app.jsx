import React, { useCallback, useEffect, useRef, useState } from 'react';
import api from './services/api.js';
import useVoiceSpeech from './hooks/useSpeech.js';
import useAccessibilityScan from './hooks/useAccessibilityScan.js';
import * as mapTools from './services/map.js';
import { calcDist } from './utils/geo.ts';
import { getStorageItem, removeStorageItem, setStorageItem } from './utils/storage.js';
import { interpretYesNo } from './utils/voiceIntent.js';
const SAFETY_NOTICE = '이 앱은 보조 수단이며 지팡이, 안내견, 주변 소리를 대체하지 않습니다.';
const DONATIONS = [
  { date: '2026.11.15', org: '시각장애인 복지관', purpose: '점자블록 보수 지원', amount: 500000 },
  { date: '2026.10.20', org: '안내견 양성 기관', purpose: '안내견 훈련 지원', amount: 400000 },
  { date: '2026.09.05', org: '보행 교육 센터', purpose: '음성 안내 보행 교육 지원', amount: 350000 },
];
const PLANS = [
  { id: 'free', name: '무료', price: 0, features: ['기본 음성 길 안내', '장소 검색', '가족 위치 공유'] },
  { id: 'standard', name: '안심 플랜', price: 3900, features: ['무료 플랜의 모든 기능', '안전 경로 우선 안내', '경로 기록 보관'] },
  { id: 'supporter', name: '후원 플랜', price: 7900, features: ['안심 플랜의 모든 기능', '소리길 프로젝트 후원', '우선 고객 지원'] },
];

function speakFallback(type, context, fallback) {
  return api.speak({ type, context }).then((result) => result.message || fallback).catch(() => fallback);
}

async function listenYesNo(speech) {
  while (true) {
    const answer = await speech.listen();
    if (!answer) return null;
    const choice = interpretYesNo(answer);
    if (choice) return choice;
    await speech.speak('네 또는 아니요로 말씀해주세요.');
  }
}

function usePortalState(initialScreen) {
  const [screen, setScreen] = useState(initialScreen);
  const [history, setHistory] = useState([initialScreen]);
  const historyRef = useRef([initialScreen]);
  const navigate = useCallback((next) => {
    setScreen(next);
    if (historyRef.current[historyRef.current.length - 1] === next) return;
    historyRef.current = [...historyRef.current, next];
    setHistory(historyRef.current);
  }, []);
  const goBack = useCallback(() => {
    if (historyRef.current.length <= 1) return;
    historyRef.current = historyRef.current.slice(0, -1);
    setHistory(historyRef.current);
    setScreen(historyRef.current[historyRef.current.length - 1]);
  }, []);
  const reset = useCallback((next) => {
    historyRef.current = [next];
    setHistory(historyRef.current);
    setScreen(next);
  }, []);
  return { screen, history, navigate, goBack, reset };
}

function useInterval(callback, delay) {
  const callbackRef = useRef(callback);
  useEffect(() => { callbackRef.current = callback; }, [callback]);
  useEffect(() => {
    if (delay == null) return undefined;
    const timer = window.setInterval(() => callbackRef.current(), delay);
    return () => window.clearInterval(timer);
  }, [delay]);
}

function Header({ title, onBack, onScan, scanning }) {
  return (
    <div className="settings-header">
      <button type="button" className="back-btn" onClick={onBack} aria-label="뒤로">‹</button>
      <div className="settings-title">{title}</div>
      <button type="button" className="link-btn" data-scan-ignore onClick={onScan}>{scanning ? '읽기 중지' : '화면 읽기'}</button>
    </div>
  );
}

function Field({ label, ...props }) {
  return <div className="input-group"><label>{label}</label><input {...props} /></div>;
}

function SignupScreen({ identity, onAuthenticated, onGuardian, speech, startupError }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState(identity.name || '');
  const [email, setEmail] = useState(identity.email || '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const prompt = step === 0 ? '먼저 이름을 입력해주세요.' : '이메일은 선택 사항입니다.';

  async function finishSignup(emailValue) {
    setError('');
    const trimmedEmail = emailValue.trim();
    if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) { setError('올바른 이메일 형식을 입력해주세요.'); return; }
    setBusy(true);
    try {
      const guestId = getStorageItem('voicemap_guest_id') || undefined;
      const result = await api.guest({ name: name.trim(), email: trimmedEmail || undefined, guestId });
      await onAuthenticated(result, { name: name.trim(), email: trimmedEmail });
    }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function submit(event) {
    event?.preventDefault();
    setError('');
    if (step === 0) {
      if (name.trim().length < 2) { setError('이름은 2글자 이상 입력해주세요.'); return; }
      setName(name.trim());
      setStep(1);
      speech.speak('이메일은 선택 사항입니다. 입력하지 않고 건너뛰어도 됩니다.');
      return;
    }
    return finishSignup(email);
  }

  async function voiceFill() {
    await speech.speak(step === 0 ? '이름을 말씀해주세요.' : '이메일 주소를 말씀해주세요. 이메일 입력은 선택 사항입니다.');
    const spoken = await speech.listen();
    if (!spoken) return;
    if (step === 0) setName(mapTools.correctSpeech(spoken));
    else setEmail(mapTools.correctEmailSpeech(spoken));
  }

  return (
    <section className="screen active" id="signupScreen">
      <div className="signup-logo" aria-hidden="true">♫</div>
      <h1 className="signup-title">VoiceMap</h1>
      <p className="signup-sub">이름만 입력해도 시작할 수 있어요</p>
      <div className="ai-bubble" role="status" aria-live="polite"><span className="ai-icon">AI</span><span>{error || startupError || prompt}</span></div>
      <form className="signup-form" onSubmit={submit}>
        {step === 0 && <Field label="이름" value={name} onChange={(e) => setName(e.target.value)} placeholder="이름을 입력하세요" autoComplete="name" />}
        {step === 1 && <Field label="이메일 (선택)" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="이메일을 입력하세요" autoComplete="email" />}
        <button className={`signup-mic ${speech.listening ? 'listening' : ''}`} type="button" onClick={voiceFill} aria-label="음성 입력">🎙</button>
        <button className="btn-primary" type="submit" disabled={busy}>{busy ? '처리 중...' : step === 0 ? '다음' : '시작하기'}</button>
      </form>
      {step === 1 && <button type="button" className="link-btn" disabled={busy} onClick={() => { setEmail(''); finishSignup(''); }}>이메일 없이 계속</button>}
      <button type="button" className="guardian-entry" onClick={onGuardian}><span className="guardian-entry-q">가족이나 지인이신가요?</span><span className="guardian-entry-a">가족·지인 로그인 ›</span></button>
      {speech.speechError && <p role="status" aria-live="polite" className="guardian-error">{speech.speechError}</p>}
    </section>
  );
}

function Sidebar({ open, user, unread, onClose, onNavigate, scanRef, scanning, onScan }) {
  const items = [
    ['home', '⌂', '홈'], ['map', '▧', '지도'], ['family', '♧', '가족 연동'],
    ['community', '☏', '커뮤니티'], ['subscribe', '☆', '구독'], ['settings', '⚙', '설정'],
    // ['donate', '♡', '후원하기'],
    ['about', 'ⓘ', '앱 정보'],
  ];
  return (
    <>
      <div className={`sidebar-overlay ${open ? 'open' : ''}`} onClick={onClose} />
      <aside className={`sidebar ${open ? 'open' : ''}`} ref={scanRef}>
        <div className="sidebar-header">
          <div className="sidebar-avatar">{user.name?.charAt(0).toUpperCase() || '?'}</div>
          <div className="sidebar-user"><div className="sidebar-user-name">{user.name || '사용자'}</div><div className="sidebar-user-email">{user.email || '-'}</div></div>
          <button type="button" className="link-btn" aria-label="메뉴 닫기" onClick={onClose}>×</button>
        </div>
        <nav className="sidebar-nav">
          <div className="sidebar-nav-label">메인 메뉴</div>
          {items.map(([id, icon, label]) => (
            <button type="button" key={id} className="sidebar-item" onClick={() => onNavigate(id)}>
              <span aria-hidden="true">{icon}</span>{label}{id === 'family' && unread > 0 && <span className="notif-badge">{unread}</span>}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <button type="button" className="link-btn" data-scan-ignore onClick={onScan}>{scanning ? '화면 읽기 중지' : '화면 읽기 시작'}</button>
          <div className="sidebar-footer-text">VoiceMap v1.0</div>
        </div>
      </aside>
    </>
  );
}

function HomePage({ user, onNavigate, onVoice, onHelp, onSOS, voice, startupError, donationAmount, onDonation, onScan }) {
  return (
    <section className="screen active" id="homeScreen">
      <div className="home-header">
        <button className="menu-btn" onClick={() => onNavigate('menu')} aria-label="메뉴 열기">☰</button>
        <button className="profile-btn" onClick={() => onNavigate('profile')} aria-label="프로필">♙</button>
      </div>
      <div className="home-greeting">{user.name ? `${user.name}님, 안녕하세요!` : '안녕하세요!'}</div>
      <div className="home-sub">어디로 안내해 드릴까요?</div>
      <div className="voice-status" aria-live="polite">{startupError || (voice.listening ? '듣고 있어요...' : voice.speechError || ' ')}</div>
      <div className="voice-btn-wrap">
        <button className={`voice-btn ${voice.listening ? 'listening' : ''}`} onClick={onVoice} aria-label={voice.listening ? '음성 입력 중지' : '음성 대화 시작'}>🎙</button>
        <div className="voice-btn-ring" />
      </div>
      <div className="voice-label">음성 대화</div>
      <div className="quick-actions">
        <button className="quick-btn" onClick={() => onNavigate('map')}>▧ 지도 열기</button>
        <button className="quick-btn" onClick={() => onNavigate('family')}>♧ 가족</button>
        <button className="quick-btn quick-sos" onClick={onSOS}>☎ SOS</button>
      </div>
      <button type="button" className="home-donation" onClick={onDonation} aria-label={`지금까지 ${donationAmount.toLocaleString()}원 후원`}>
        <div className="donation-art" aria-hidden="true">♡　⌁　⌁　♡</div>
        <div className="donation-text"><div className="donation-title">소리길이 이 정도로 후원했어요!</div><div className="donation-amount">₩{donationAmount.toLocaleString()}</div></div>
        <div className="donation-more">후원 내역 보기 ›</div>
      </button>
      <button type="button" className="help-request-btn" onClick={onHelp}>도움 요청</button>
      <button className="link-btn" data-scan-ignore onClick={onScan}>화면 읽기</button>
    </section>
  );
}

function densifyRoutePoints(points) {
  if (points.length < 2) return points;
  const dense = [];
  for (let index = 0; index < points.length - 1; index += 1) {
    const [startLat, startLng] = points[index];
    const [endLat, endLng] = points[index + 1];
    const segmentLength = calcDist(startLat, startLng, endLat, endLng);
    const sections = Math.max(1, Math.ceil(segmentLength / 10));
    for (let section = 0; section < sections; section += 1) {
      const progress = section / sections;
      dense.push([
        startLat + (endLat - startLat) * progress,
        startLng + (endLng - startLng) * progress,
      ]);
    }
  }
  dense.push(points[points.length - 1]);
  return dense;
}

function MapPage({ onBack, onScan, scanning, location, onLocationUpdate, onNavigationState, onNotify, onSaveRoute, onSavePlace, onMessage, onHelp, voice, speech, target, clearTarget, initialQuery, clearPendingSearch }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const locMarkerRef = useRef(null);
  const searchMarkerRef = useRef(null);
  const routeLayersRef = useRef([]);
  const routePointsRef = useRef([]);
  const destRef = useRef(null);
  const navigationWatchRef = useRef(null);
  const guidanceTimerRef = useRef(null);
  const offRouteSinceRef = useRef(null);
  const lastRerouteAtRef = useRef(0);
  const reroutingRef = useRef(false);
  const navigationGenerationRef = useRef(0);
  const lowAccuracyWarnedRef = useRef(false);
  const preannouncedStepRef = useRef(new Set());
  const lastDangerAtRef = useRef(0);
  const stepIndexRef = useRef(0);
  const latestLocationRef = useRef(location);
  const latestNavigationRef = useRef(null);
  const latestSpeechRef = useRef(speech);
  const [query, setQuery] = useState('');
  const [destination, setDestination] = useState(null);
  const [results, setResults] = useState([]);
  const [navigation, setNavigation] = useState(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [mapStatus, setMapStatus] = useState('');
  const [tripleTap, setTripleTap] = useState(false);
  const tripleRef = useRef({ count: 0, timer: null });
  const navigationActive = Boolean(navigation);
  latestLocationRef.current = location;
  latestNavigationRef.current = navigation;
  latestSpeechRef.current = speech;

  const clearLayers = useCallback(() => {
    if (!mapRef.current) return;
    routeLayersRef.current.forEach((layer) => mapRef.current.removeLayer(layer));
    routeLayersRef.current = [];
  }, []);

  function activateNavigation(nextNavigation) {
    if (!navigationActive) {
      navigationGenerationRef.current += 1;
      lowAccuracyWarnedRef.current = false;
      lastRerouteAtRef.current = 0;
    }
    preannouncedStepRef.current.clear();
    offRouteSinceRef.current = null;
    stepIndexRef.current = 0;
    setStepIndex(0);
    setNavigation(nextNavigation);
    onNavigationState(true);
  }

  useEffect(() => {
    if (!containerRef.current || mapRef.current || !window.L) return undefined;
    const map = window.L.map(containerRef.current, { zoomControl: false, attributionControl: false }).setView([37.5665, 126.978], 15);
    mapRef.current = map;
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map);
    const resize = () => map.invalidateSize();
    const resizeTimer = window.setTimeout(resize, 150);
    return () => {
      window.clearTimeout(resizeTimer);
      if (tripleRef.current.timer) window.clearTimeout(tripleRef.current.timer);
      map.remove();
      mapRef.current = null;
      locMarkerRef.current = null;
      searchMarkerRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapRef.current || !location || !window.L) return;
    const point = [location.lat, location.lng];
    if (locMarkerRef.current) locMarkerRef.current.setLatLng(point);
    else locMarkerRef.current = window.L.circleMarker(point, { radius: 9, fillColor: '#6366f1', fillOpacity: 1, color: '#fff', weight: 3 }).addTo(mapRef.current);
    if (!navigation) mapRef.current.setView(point, mapRef.current.getZoom() < 12 ? 15 : mapRef.current.getZoom());
    if (!navigation || !destRef.current) return;
    const remaining = calcDist(location.lat, location.lng, destRef.current.lat, destRef.current.lng);
    if (remaining <= 20) {
      const arrived = destRef.current;
      stopNavigation();
      speech.speak(`${arrived.name} 목적지에 도착했습니다.`);
      if (navigator.vibrate) navigator.vibrate([200, 100, 200, 100, 400]);
      return;
    }

    const points = routePointsRef.current;
    if (points.length) {
      let nearest = Infinity;
      points.forEach(([lat, lng]) => {
        nearest = Math.min(nearest, calcDist(location.lat, location.lng, lat, lng));
      });

      const now = Date.now();
      if (nearest > 40) {
        if (offRouteSinceRef.current === null) offRouteSinceRef.current = now;
        const offRouteLongEnough = now - offRouteSinceRef.current >= 10000;
        const cooldownElapsed = now - lastRerouteAtRef.current >= 60000;
        if (offRouteLongEnough && cooldownElapsed && !reroutingRef.current) {
          const destinationToRetry = destRef.current;
          const generation = navigationGenerationRef.current;
          lastRerouteAtRef.current = now;
          reroutingRef.current = true;
          speech.speak('경로를 이탈했어요. 다시 찾을게요').then(() => {
            if (navigationGenerationRef.current !== generation || destRef.current !== destinationToRetry) return;
            return calculateRoute(destinationToRetry);
          })
            .finally(() => { reroutingRef.current = false; });
        }
      } else {
        offRouteSinceRef.current = null;
      }

      const nextIndex = stepIndexRef.current + 1;
      const nextStep = navigation.steps[nextIndex];
      if (nextStep?.loc) {
        const [lng, lat] = nextStep.loc;
        const distanceToStep = calcDist(location.lat, location.lng, lat, lng);
        if (distanceToStep <= 50 && distanceToStep > 20 && !preannouncedStepRef.current.has(nextIndex)) {
          preannouncedStepRef.current.add(nextIndex);
          speech.speak(`${mapTools.formatDistance(distanceToStep)} 앞에서 ${nextStep.instruction}`);
        } else if (distanceToStep <= 20) {
          stepIndexRef.current = nextIndex;
          setStepIndex(nextIndex);
          speech.speak(nextStep.instruction);
        }
      }
    }

    if (Date.now() - lastDangerAtRef.current > 30000) {
      lastDangerAtRef.current = Date.now();
      const params = new URLSearchParams({ format: 'json', q: 'traffic signal', limit: '3', 'accept-language': 'ko', viewbox: `${location.lng - .002},${location.lat + .002},${location.lng + .002},${location.lat - .002}`, bounded: '1' });
      fetch(`https://nominatim.openstreetmap.org/search?${params}`).then((r) => r.json()).then((items) => {
        if (items.some((item) => mapTools.distance(location.lat, location.lng, Number(item.lat), Number(item.lon)) < 30)) {
          if (navigator.vibrate) navigator.vibrate([100, 50, 100, 50, 100]);
          speech.speak('주의하세요. 가까운 곳에 교차로나 신호등이 있습니다.');
        }
      }).catch(() => {});
    }
  }, [location, navigation]);

  useEffect(() => {
    if (!target || !mapRef.current) return;
    setDestination(target);
    destRef.current = target;
    setQuery(target.name);
    mapRef.current.setView([target.lat, target.lng], 16);
    if (searchMarkerRef.current) mapRef.current.removeLayer(searchMarkerRef.current);
    searchMarkerRef.current = window.L.marker([target.lat, target.lng]).addTo(mapRef.current);
    calculateRoute(target);
    clearTarget();
  }, [target]);

  useEffect(() => {
    if (!initialQuery || !mapRef.current) return;
    setQuery(initialQuery);
    search(initialQuery);
    clearPendingSearch();
  }, [initialQuery]);

  useEffect(() => {
    if (!mapRef.current) return;
    mapRef.current.invalidateSize();
  }, []);

  async function search(value) {
    const searchTerm = String(value || query).trim();
    if (!searchTerm || !mapRef.current) return;
    setBusy(true);
    if (navigation) stopNavigation(false);
    else onNavigationState(false);
    setMapStatus('장소를 검색하고 있습니다...');
    try {
      const response = await mapTools.searchPlaces(searchTerm, location);
      if (!response.places.length) {
        setResults([]);
        setMapStatus(`“${response.query}” 검색 결과가 없습니다.`);
        speech.speak(`${response.query}에 대한 결과를 찾지 못했습니다.`);
        return;
      }
      setResults(response.places.slice(0, 5));
      setMapStatus(`${response.places.length}곳을 찾았습니다. 안내할 장소를 선택하세요.`);
      const first = response.places[0];
      setDestination(first);
      destRef.current = first;
      if (searchMarkerRef.current) mapRef.current.removeLayer(searchMarkerRef.current);
      searchMarkerRef.current = window.L.marker([first.lat, first.lng]).addTo(mapRef.current);
      searchMarkerRef.current.bindPopup(`<strong>${escapeHtml(first.name)}</strong>`).openPopup();
      mapRef.current.setView([first.lat, first.lng], 16);
      onMessage(`${first.name}을(를) 찾았습니다.${first.distance != null ? ` 현재 위치에서 약 ${mapTools.formatDistance(first.distance)}입니다.` : ''}`);
      if (response.category && location) {
        await speech.speak(`${response.category} 중 가장 가까운 ${first.name}을(를) 찾았습니다. 지도 결과에서 안내 시작을 눌러주세요.`);
      }
    } catch (error) {
      setMapStatus(error.message);
      speech.speak(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function calculateRoute(place) {
    const dest = place || destination;
    if (!dest) return;
    if (!location) {
      setMapStatus('현재 위치를 확인할 수 없습니다. 위치 권한을 허용해주세요.');
      speech.speak('현재 위치를 확인할 수 없습니다. 위치 접근을 허용해주세요.');
      return;
    }
    setBusy(true);
    setMapStatus('경로를 계산하고 있습니다...');
    destRef.current = dest;
    try {
      const straightDistance = mapTools.distance(location.lat, location.lng, dest.lat, dest.lng);
      if (straightDistance > 1500) {
        const completedTransit = await calculateTransitRoute(dest, straightDistance);
        if (completedTransit) return;
      }
      let route = null;
      try { route = await mapTools.getRoute(location, dest, 'foot'); } catch { route = null; }
      if (!route) {
        const meters = mapTools.distance(location.lat, location.lng, dest.lat, dest.lng);
        const line = [[location.lat, location.lng], [dest.lat, dest.lng]];
        routePointsRef.current = densifyRoutePoints(line);
        clearLayers();
        const polyline = window.L.polyline(line, { color: '#6366f1', weight: 5, dashArray: '10,10' }).addTo(mapRef.current);
        routeLayersRef.current.push(polyline);
        mapRef.current.fitBounds(polyline.getBounds(), { padding: [50, 80] });
        activateNavigation({ destination: dest, distance: meters, duration: meters / 1.2, steps: [{ instruction: `${dest.name} 방향으로 직진하세요. 약 ${mapTools.formatDistance(meters)} 남았습니다.`, distance: meters, loc: [dest.lng, dest.lat] }] });
        setMapStatus('직선 경로로 안내 중입니다.');
        speech.speak(`도보 경로를 찾지 못해 ${dest.name} 방향으로 직선 안내를 시작합니다. ${mapTools.formatDistance(meters)} 거리입니다.`);
        onNotify('depart', dest.name, location);
        onSaveRoute(dest, meters, meters / 1.2);
        return;
      }
      const steps = route.legs.flatMap((leg) => leg.steps || []).map((step) => ({
        instruction: mapTools.instructionFor(step),
        distance: step.distance || 0,
        loc: step.maneuver?.location,
      })).filter((step) => step.instruction && Array.isArray(step.loc) && step.loc.length === 2);
      const coords = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
      routePointsRef.current = densifyRoutePoints(coords);
      clearLayers();
      const polyline = window.L.polyline(coords, { color: '#6366f1', weight: 5, opacity: .85 }).addTo(mapRef.current);
      routeLayersRef.current.push(polyline);
      mapRef.current.fitBounds(polyline.getBounds(), { padding: [50, 80] });
      activateNavigation({ destination: dest, distance: route.distance, duration: route.duration, steps: steps.length ? steps : [{ instruction: `${dest.name} 방향으로 이동하세요.`, distance: route.distance, loc: [dest.lng, dest.lat] }] });
      setMapStatus(`${dest.name}까지 도보 경로 안내 중입니다.`);
      onNotify('depart', dest.name, location);
      onSaveRoute(dest, route.distance, route.duration);
      await speech.speak(`${dest.name}까지 ${mapTools.formatDistance(route.distance)}, 약 ${mapTools.formatTime(route.duration)} 걸립니다.`);
      if (steps[0]) speech.speak(steps[0].instruction);
    } catch (error) {
      setMapStatus(error.message);
      speech.speak(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function calculateTransitRoute(dest, straightDistance) {
    const findStops = async (point) => {
      const params = new URLSearchParams({
        format: 'json', q: 'bus stop', limit: '5', 'accept-language': 'ko',
        viewbox: `${point.lng - .01},${point.lat + .01},${point.lng + .01},${point.lat - .01}`, bounded: '1',
      });
      const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
      if (!response.ok) return [];
      return response.json();
    };
    try {
      setMapStatus('대중교통 경로를 찾고 있습니다...');
      await speech.speak(`${dest.name}까지 약 ${mapTools.formatDistance(straightDistance)}입니다. 대중교통 경로를 찾고 있습니다.`);
      const [originStops, destinationStops] = await Promise.all([findStops(location), findStops(dest)]);
      if (!originStops.length || !destinationStops.length) return false;
      const nearest = (stops, point) => stops.sort((a, b) => mapTools.distance(point.lat, point.lng, Number(a.lat), Number(a.lon)) - mapTools.distance(point.lat, point.lng, Number(b.lat), Number(b.lon)))[0];
      const fromStop = nearest(originStops, location);
      const toStop = nearest(destinationStops, dest);
      const start = { lat: Number(fromStop.lat), lng: Number(fromStop.lon) };
      const end = { lat: Number(toStop.lat), lng: Number(toStop.lon) };
      const legs = await Promise.all([
        mapTools.getRoute(location, start, 'foot').catch(() => null),
        mapTools.getRoute(start, end, 'driving').catch(() => null),
        mapTools.getRoute(end, dest, 'foot').catch(() => null),
      ]);
      if (!legs[0] || !legs[1] || !legs[2]) return false;
      const steps = [
        { instruction: `${fromStop.display_name.split(',')[0]} 정류장까지 ${mapTools.formatDistance(legs[0].distance)} 걸어가세요.`, distance: legs[0].distance, loc: [Number(fromStop.lon), Number(fromStop.lat)] },
        { instruction: `${fromStop.display_name.split(',')[0]}에서 버스를 타고 ${toStop.display_name.split(',')[0]} 정류장에서 내리세요.`, distance: legs[1].distance, loc: [Number(toStop.lon), Number(toStop.lat)] },
        { instruction: `${toStop.display_name.split(',')[0]}에서 ${dest.name}까지 ${mapTools.formatDistance(legs[2].distance)} 걸어가세요.`, distance: legs[2].distance, loc: [dest.lng, dest.lat] },
      ];
      const coords = legs.flatMap((leg) => leg.geometry.coordinates.map(([lng, lat]) => [lat, lng]));
      routePointsRef.current = densifyRoutePoints(coords);
      clearLayers();
      const polyline = window.L.polyline(coords, { color: '#3b82f6', weight: 5, opacity: .85 }).addTo(mapRef.current);
      routeLayersRef.current.push(polyline);
      [fromStop, toStop].forEach((stop) => routeLayersRef.current.push(window.L.marker([Number(stop.lat), Number(stop.lon)]).addTo(mapRef.current)));
      mapRef.current.fitBounds(polyline.getBounds(), { padding: [50, 80] });
      const totalDistance = legs.reduce((sum, leg) => sum + leg.distance, 0);
      const totalDuration = legs.reduce((sum, leg) => sum + leg.duration, 0);
      activateNavigation({ destination: dest, distance: totalDistance, duration: totalDuration, steps });
      setMapStatus('도보와 버스를 포함한 대중교통 경로 안내 중입니다.');
      onNotify('depart', dest.name, location);
      onSaveRoute(dest, totalDistance, totalDuration);
      await speech.speak(steps[0].instruction);
      return true;
    } catch (error) {
      console.warn('대중교통 경로를 찾지 못했습니다. 도보 경로로 전환합니다.', error);
      return false;
    }
  }

  useEffect(() => {
    if (!navigationActive) return undefined;
    if (!navigator.geolocation) {
      speech.speak('위치 정보를 사용할 수 없어 길 안내를 종료합니다.');
      stopNavigation(false);
      return undefined;
    }

    let watchId;
    try {
      watchId = navigator.geolocation.watchPosition(
        (position) => {
          if (position.coords.accuracy > 50 && !lowAccuracyWarnedRef.current) {
            lowAccuracyWarnedRef.current = true;
            speech.speak('위치 정확도가 낮아요');
          }
          onLocationUpdate({
            lat: position.coords.latitude,
            lng: position.coords.longitude,
          });
        },
        (error) => {
          if (navigationWatchRef.current !== watchId) return;
          const message = error.code === 1
            ? '위치 권한이 거부됐어요. 권한을 허용한 뒤 다시 안내를 시작해주세요.'
            : '현재 위치를 가져오지 못했습니다. 길 안내를 종료합니다.';
          speech.speak(message);
          stopNavigation(false);
        },
        { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
      );
    } catch (error) {
      console.error('위치 추적을 시작하지 못했습니다.', error);
      speech.speak('현재 위치를 가져오지 못했습니다. 길 안내를 종료합니다.');
      stopNavigation(false);
      return undefined;
    }
    navigationWatchRef.current = watchId;
    return () => {
      if (navigationWatchRef.current === watchId) {
        navigator.geolocation.clearWatch(watchId);
        navigationWatchRef.current = null;
      }
    };
  }, [navigationActive, onLocationUpdate, speech.speak]);

  useEffect(() => {
    if (!navigationActive) return undefined;
    guidanceTimerRef.current = window.setInterval(() => {
      const activeNavigation = latestNavigationRef.current;
      const currentLocation = latestLocationRef.current;
      if (!activeNavigation || latestSpeechRef.current.speaking || latestSpeechRef.current.listening) return;
      const currentStep = activeNavigation.steps[stepIndexRef.current];
      const remaining = currentLocation
        ? calcDist(currentLocation.lat, currentLocation.lng, activeNavigation.destination.lat, activeNavigation.destination.lng)
        : activeNavigation.distance;
      speech.speak(`${currentStep?.instruction || '경로를 따라 이동하세요.'} 목적지까지 ${mapTools.formatDistance(remaining)} 남았습니다.`);
    }, 30000);
    return () => {
      if (guidanceTimerRef.current !== null) {
        window.clearInterval(guidanceTimerRef.current);
        guidanceTimerRef.current = null;
      }
    };
  }, [navigationActive, speech.speak]);

  useEffect(() => () => {
    navigationGenerationRef.current += 1;
    reroutingRef.current = false;
    if (navigationWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(navigationWatchRef.current);
      navigationWatchRef.current = null;
    }
    if (guidanceTimerRef.current !== null) {
      window.clearInterval(guidanceTimerRef.current);
      guidanceTimerRef.current = null;
    }
    onNavigationState(false);
  }, [onNavigationState]);

  function stopNavigation(notifyArrival = true) {
    const previous = destRef.current;
    navigationGenerationRef.current += 1;
    reroutingRef.current = false;
    if (navigationWatchRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(navigationWatchRef.current);
      navigationWatchRef.current = null;
    }
    if (guidanceTimerRef.current !== null) {
      window.clearInterval(guidanceTimerRef.current);
      guidanceTimerRef.current = null;
    }
    onNavigationState(false);
    setNavigation(null);
    destRef.current = null;
    routePointsRef.current = [];
    offRouteSinceRef.current = null;
    preannouncedStepRef.current.clear();
    clearLayers();
    setMapStatus('길 안내가 종료되었습니다.');
    if (notifyArrival && previous) onNotify('arrive', previous.name, location);
  }

  function handleBack() {
    if (navigation) {
      stopNavigation();
      speech.speak('길 안내를 종료했습니다.');
      return;
    }
    onBack();
  }

  async function voiceSearch() {
    if (speech.listening) { speech.cancel(); return; }
    await speech.speak('어디로 안내해 드릴까요?');
    const heard = await speech.listen();
    if (heard) {
      setQuery(mapTools.correctSpeech(heard));
      await search(mapTools.correctSpeech(heard));
    }
  }

  function handleTripleTap() {
    const state = tripleRef.current;
    state.count += 1;
    if (state.count === 1) state.timer = window.setTimeout(() => { state.count = 0; }, 600);
    if (state.count === 3) {
      window.clearTimeout(state.timer);
      state.count = 0;
      setTripleTap(true);
      speech.speak('무엇을 도와드릴까요?').then(async () => {
        const heard = await speech.listen();
        setTripleTap(false);
        if (heard) {
          const fixed = mapTools.correctSpeech(heard);
          if (/취소|종료|그만/.test(fixed) && navigation) stopNavigation();
          else { setQuery(fixed); search(fixed); }
        }
      });
    }
  }

  function locate() {
    if (location && mapRef.current) mapRef.current.setView([location.lat, location.lng], 16);
    else setMapStatus('현재 위치를 확인할 수 없습니다.');
  }

  const step = navigation?.steps[Math.min(stepIndex, navigation.steps.length - 1)];
  return (
    <section className="screen active" id="mapScreen">
      <div className="map-header">
        <button className="back-btn" onClick={handleBack} aria-label="뒤로">‹</button>
        <form className="map-search-bar" onSubmit={(event) => { event.preventDefault(); search(); }}>
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="장소 검색..." aria-label="장소 검색" />
          <button type="submit" className="map-search-btn" disabled={busy} aria-label="검색">⌕</button>
        </form>
        <button className="link-btn" data-scan-ignore onClick={onScan}>{scanning ? '중지' : '읽기'}</button>
      </div>
      <div id="mapContainer" onTouchEnd={handleTripleTap} onClick={(event) => { if (!('ontouchstart' in window) && event.detail === 3) handleTripleTap(); }}>
        <div id="leafletMap" ref={containerRef} />
        <div className="map-voice-status visible" aria-live="polite">{mapStatus || (voice.listening ? '듣고 있어요...' : '')}</div>
        {tripleTap && <div className="triple-tap-overlay visible"><div className="triple-tap-text">무엇을 도와드릴까요?</div></div>}
        <button className={`map-voice-fab ${voice.listening ? 'listening' : ''}`} onClick={voiceSearch} aria-label="음성 대화">🎙</button>
        <div className="map-float-controls">
          <button className="map-fab" onClick={locate} aria-label="내 위치">◎</button>
          <button className="map-fab" onClick={() => mapRef.current?.zoomIn()} aria-label="확대">＋</button>
          <button className="map-fab" onClick={() => mapRef.current?.zoomOut()} aria-label="축소">−</button>
        </div>
        {results.length > 0 && !navigation && (
          <div className="map-results" aria-label="검색 결과">
            {results.map((item, index) => <div key={`${item.name}-${index}`} className="map-result">
              <button type="button" className="map-result-select" onClick={() => {
                setDestination(item);
                destRef.current = item;
                mapRef.current?.setView([item.lat, item.lng], 16);
                if (searchMarkerRef.current) mapRef.current?.removeLayer(searchMarkerRef.current);
                searchMarkerRef.current = window.L.marker([item.lat, item.lng]).addTo(mapRef.current);
                searchMarkerRef.current.bindPopup(`<strong>${escapeHtml(item.name)}</strong>`).openPopup();
              }}>
                <strong>{item.name}</strong><span>{item.distance == null ? item.address : `약 ${mapTools.formatDistance(item.distance)}`}</span>
              </button>
              <button type="button" className="map-result-action" onClick={() => { setDestination(item); calculateRoute(item); }}>안내 시작</button>
            </div>)}
          </div>
        )}
        {navigation && (
          <div className="nav-panel visible">
            <div className="nav-panel-header"><div className="nav-dest">{navigation.destination.name}</div><button className="nav-close" onClick={stopNavigation} aria-label="안내 종료">×</button></div>
            <div className="nav-stats"><div className="nav-stat"><div className="nav-stat-label">남은 거리</div><div className="nav-stat-value">{mapTools.formatDistance(location ? mapTools.distance(location.lat, location.lng, navigation.destination.lat, navigation.destination.lng) : navigation.distance)}</div></div><div className="nav-stat"><div className="nav-stat-label">예상 시간</div><div className="nav-stat-value">{mapTools.formatTime(navigation.duration)}</div></div></div>
            <div className="nav-instruction"><span aria-hidden="true">↗</span><div className="nav-step-text" aria-live="polite">{step?.instruction || '경로를 따라 이동하세요.'}</div><button type="button" className="link-btn" onClick={() => speech.speak(step?.instruction || '경로를 따라 이동하세요.')}>다시 듣기</button></div>
            <div className="nav-bottom-row"><div className="nav-safety">점자블록 경로 우선 안내 중</div><button className="nav-save-btn" onClick={() => onSavePlace(navigation.destination)}>☆ 즐겨찾기</button></div>
            <div className="nav-hint">화면을 세 번 터치하면 AI 도우미를 호출합니다</div>
            {navigation.steps.length > 1 && <div className="nav-bottom-row"><button className="link-btn" onClick={() => { const previous = Math.max(0, stepIndexRef.current - 1); stepIndexRef.current = previous; setStepIndex(previous); }}>이전 안내</button><button className="link-btn" onClick={() => { const next = Math.min(stepIndexRef.current + 1, navigation.steps.length - 1); stepIndexRef.current = next; setStepIndex(next); speech.speak(navigation.steps[next].instruction); }}>다음 안내</button></div>}
          </div>
        )}
      </div>
      <button type="button" className="help-request-btn map-help-request" onClick={onHelp}>도움 요청</button>
    </section>
  );
}

function FamilyPage({ user, location, battery, notifications, onNotifications, onShareLocation, onSOS, onBack, onScan, scanning, speech }) {
  const [groups, setGroups] = useState([]);
  const [locations, setLocations] = useState([]);
  const [inviteCode, setInviteCode] = useState('');
  const [groupName, setGroupName] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const holdRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [family, familyLocations] = await Promise.all([api.family(), api.familyLocations()]);
      setGroups(family.groups || []);
      setLocations(familyLocations.locations || []);
    } catch (error) { setMessage(error.message); }
  }, []);
  useEffect(() => { load(); onNotifications(); }, [load]);

  async function create() {
    setBusy(true);
    try {
      const result = await api.createFamily(groupName);
      setMessage(`가족 그룹을 만들었습니다. 초대 코드: ${result.inviteCode}`);
      setGroupName('');
      await load();
      speech.speak(`가족 그룹이 생성되었습니다. 초대 코드는 ${result.inviteCode.split('').join(' ')}입니다.`);
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function join() {
    if (!inviteCode.trim()) { setMessage('초대 코드를 입력해주세요.'); return; }
    setBusy(true);
    try {
      const result = await api.joinFamily(inviteCode.trim());
      setInviteCode('');
      setMessage(`${result.name} 가족 그룹에 참여했습니다.`);
      await load();
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }
  async function groupAction(group, action) {
    const message = action === 'delete' ? '이 가족 그룹을 삭제할까요?' : '가족 그룹에서 탈퇴할까요?';
    if (!window.confirm(message)) return;
    try {
      await (action === 'delete' ? api.deleteFamily(group.id) : api.leaveFamily(group.id));
      setMessage(action === 'delete' ? '가족 그룹을 삭제했습니다.' : '가족 그룹에서 탈퇴했습니다.');
      await load();
    } catch (error) { setMessage(error.message); }
  }
  async function refresh() {
    await load();
    await onNotifications();
    speech.speak('가족 위치와 알림을 새로고침했습니다.');
  }
  const beginHold = () => { holdRef.current = window.setTimeout(onSOS, 2000); };
  const cancelHold = () => { if (holdRef.current) window.clearTimeout(holdRef.current); holdRef.current = null; };

  return (
    <section className="screen active" id="familyScreen">
      <Header title="가족 연동" onBack={onBack} onScan={onScan} scanning={scanning} />
      <div className="family-body">
        {message && <div className="ai-bubble" role="status">{message}</div>}
        <div className="family-section">
          <div className="family-section-title">내 상태</div>
          <div className="family-status-card">
            <div className="family-status-row"><span>배터리</span><span className="family-status-val">{battery == null ? '-' : `${battery}%`}</span></div>
            <div className="family-status-row"><span>현재 위치</span><span>{location ? `${location.lat.toFixed(4)}, ${location.lng.toFixed(4)}` : '확인 중'}</span></div>
            <div className="family-status-row"><span>사용자</span><span>{user.name}</span></div>
          </div>
        </div>
        <div className="family-section">
          <div className="family-section-title">SOS 긴급 호출</div>
          <button className="sos-btn" onPointerDown={beginHold} onPointerUp={cancelHold} onPointerLeave={cancelHold} onContextMenu={(event) => event.preventDefault()} aria-label="2초간 눌러 긴급 호출">☎　2초간 꾹 누르면 긴급 호출</button>
          <div className="sos-hint">가족 모두에게 현재 위치와 함께 긴급 알림이 전송됩니다</div>
        </div>
        <div className="family-section">
          <div className="family-section-title">가족 그룹</div>
          <div id="familyGroupList">
            {groups.length ? groups.map((group) => (
              <div className="family-group-card" key={group.id}>
                <div className="family-group-info"><div className="family-group-name">{group.name}</div><div className="family-group-meta">{group.member_count}명 참여</div></div>
                <div className="family-group-code">{group.invite_code}</div>
                <button className={group.owner_id === user.id ? 'family-group-del' : 'family-group-leave'} onClick={() => groupAction(group, group.owner_id === user.id ? 'delete' : 'leave')} aria-label={group.owner_id === user.id ? '그룹 삭제' : '그룹 탈퇴'}>{group.owner_id === user.id ? '삭제' : '탈퇴'}</button>
              </div>
            )) : <div className="family-empty">아직 가족 그룹이 없습니다</div>}
          </div>
          <div className="family-actions">
            <input className="family-join-input" value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder="그룹 이름 (선택)" aria-label="그룹 이름" />
            <button className="btn-primary family-btn" onClick={create} disabled={busy}>새 가족 그룹 만들기</button>
            <div className="family-join-row"><input className="family-join-input" value={inviteCode} onChange={(e) => setInviteCode(e.target.value.toUpperCase())} placeholder="초대 코드 입력" aria-label="초대 코드" /><button className="family-join-btn" onClick={join} disabled={busy}>참여</button></div>
          </div>
        </div>
        <div className="family-section">
          <div className="family-section-title-row"><span>가족 위치</span><button className="family-refresh" onClick={refresh} aria-label="새로고침">⟳</button></div>
          <div id="familyLocationList">
            {locations.length ? locations.map((item) => {
              const batteryClass = item.battery <= 15 ? ' battery-danger' : item.battery <= 30 ? ' battery-warn' : '';
              return <div className="family-loc-card" key={item.id}><div className="family-loc-name">{item.name}</div><div className="family-loc-info"><span>{item.updated_at ? new Date(`${item.updated_at}Z`).toLocaleString('ko-KR') : '알 수 없음'}</span>{item.battery != null && <span className={`family-loc-battery${batteryClass}`}>{item.battery}%</span>}</div></div>;
            }) : <div className="family-empty">가족 위치 정보가 없습니다</div>}
          </div>
        </div>
        <div className="family-section">
          <div className="family-section-title">알림</div>
          <button className="family-join-btn" onClick={async () => { await api.readNotifications(); await onNotifications(); }}>모두 읽음 처리</button>
          {notifications.length ? notifications.slice(0, 10).map((item) => <div className="family-status-card" key={item.id}><strong>{item.title}</strong><span>{item.body}</span></div>) : <div className="family-empty">새 알림이 없습니다</div>}
        </div>
      </div>
    </section>
  );
}

function ProfilePage({ user, onUpdate, onBack, speech, onNavigate, onSetTarget, onScan, scanning }) {
  const [name, setName] = useState(user.name || '');
  const [email, setEmail] = useState(user.email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [places, setPlaces] = useState([]);
  const [routes, setRoutes] = useState([]);
  const [message, setMessage] = useState('');
  useEffect(() => {
    setName(user.name || '');
    setEmail(user.email || '');
    api.places().then((data) => setPlaces(data.places || [])).catch((error) => setMessage(error.message));
    api.routes().then((data) => setRoutes(data.routes || [])).catch((error) => setMessage(error.message));
  }, [user]);
  async function save() {
    try {
      const result = await api.updateProfile({ name: name.trim(), email: email.trim() });
      onUpdate(result.user);
      setMessage('프로필이 저장되었습니다.');
      speech.speak('프로필이 저장되었습니다.');
    } catch (error) { setMessage(error.message); speech.speak(error.message); }
  }
  async function changePassword() {
    try {
      await api.updatePassword({ currentPassword, newPassword });
      setCurrentPassword('');
      setNewPassword('');
      setMessage('비밀번호가 변경되었습니다.');
      speech.speak('비밀번호가 변경되었습니다.');
    } catch (error) { setMessage(error.message); speech.speak(error.message); }
  }
  async function removePlace(place) {
    try {
      await api.deletePlace(place.id);
      setPlaces((previous) => previous.filter((item) => item.id !== place.id));
      speech.speak('즐겨찾기가 삭제되었습니다.');
    } catch (error) { setMessage(error.message); }
  }
  function navigateTo(item) {
    onSetTarget({ name: item.name || item.dest_name, lat: Number(item.lat ?? item.dest_lat), lng: Number(item.lng ?? item.dest_lng), address: item.address || '' });
    onNavigate('map');
  }

  return (
    <section className="screen active" id="profileScreen">
      <Header title="프로필" onBack={onBack} onScan={onScan} scanning={scanning} />
      <div className="profile-top"><div className="profile-avatar">{name.charAt(0).toUpperCase() || '?'}</div><div className="profile-hello">{name}님</div><div className="profile-email-label">{email}</div></div>
      {message && <div className="ai-bubble" role="status">{message}</div>}
      <div className="settings-section"><div className="settings-section-title">내 정보</div><div className="settings-card">
        <div className="settings-row"><div style={{ flex: 1 }}><div className="settings-row-label">이름</div><input className="profile-input" value={name} onChange={(e) => setName(e.target.value)} /></div></div>
        <div className="settings-row"><div style={{ flex: 1 }}><div className="settings-row-label">이메일</div><input className="profile-input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></div></div>
        <div className="settings-row"><button className="btn-primary" onClick={save}>저장</button></div>
      </div></div>
      {!user.isGuest && <div className="settings-section"><div className="settings-section-title">비밀번호 변경</div><div className="settings-card">
        <div className="settings-row"><div style={{ flex: 1 }}><div className="settings-row-label">현재 비밀번호</div><input className="profile-input" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} /></div></div>
        <div className="settings-row"><div style={{ flex: 1 }}><div className="settings-row-label">새 비밀번호</div><input className="profile-input" type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} /></div></div>
        <div className="settings-row"><button className="btn-primary" onClick={changePassword}>비밀번호 변경</button></div>
      </div></div>}
      <div className="settings-section"><div className="settings-section-title">즐겨찾기 장소</div><div className="settings-card">
        {places.length ? places.map((place) => <div className="profile-place-card" key={place.id} onClick={() => navigateTo(place)}><div><div className="profile-place-name">{place.icon === 'home' ? '🏠' : place.icon === 'work' ? '🏢' : '⭐'} {place.name}</div><div className="profile-place-addr">{place.address}</div></div><button className="profile-place-del" aria-label="즐겨찾기 삭제" onClick={(event) => { event.stopPropagation(); removePlace(place); }}>삭제</button></div>) : <div className="family-empty">저장된 장소가 없습니다</div>}
      </div></div>
      <div className="settings-section"><div className="settings-section-title">최근 경로</div><div className="settings-card">
        {routes.length ? routes.slice(0, 10).map((route) => <div className="profile-route-card" key={route.id} onClick={() => navigateTo(route)}><div><div className="profile-route-dest">{route.dest_name}</div><div className="profile-route-info">{route.distance ? mapTools.formatDistance(route.distance) : ''} {route.duration ? `· ${mapTools.formatTime(route.duration)}` : ''}</div></div><button className="profile-route-nav" aria-label="경로 다시 안내">안내</button></div>) : <div className="family-empty">경로 기록이 없습니다</div>}
      </div></div>
    </section>
  );
}

function SettingsPage({ onBack, settings, setSettings, onLogout, locationSharing, onLocationSharing, onScan, scanning }) {
  const toggles = [
    ['voiceEnabled', '음성 안내', '음성 안내를 켜거나 끕니다.'],
    ['notificationsEnabled', '알림', '앱 알림을 새로고침하고 확인합니다.'],
    ['periodicCheckIn', '50초마다 주기적 말걸기', '기본값은 꺼짐이며, 켜면 홈과 지도에서 음성으로 확인합니다.'],
    ['locationSharing', '위치 공유', '가족에게 현재 위치를 공유합니다.'],
  ];
  return (
    <section className="screen active" id="settingsScreen">
      <Header title="설정" onBack={onBack} onScan={onScan} scanning={scanning} />
      <div className="settings-section"><div className="settings-section-title">음성 및 접근성</div><div className="settings-card">
        {toggles.map(([key, title, description]) => <div className="settings-row" key={key}><div><div className="settings-row-label">{title}</div><div className="settings-row-desc">{description}</div></div><button type="button" className={`toggle ${(key === 'locationSharing' ? locationSharing : settings[key]) ? 'on' : ''}`} aria-label={title} aria-pressed={key === 'locationSharing' ? locationSharing : settings[key]} onClick={() => key === 'locationSharing' ? onLocationSharing(!locationSharing) : setSettings((state) => ({ ...state, [key]: !state[key] }))} /></div>)}
      </div></div>
      <div className="settings-section"><div className="settings-section-title">계정</div><button className="sos-btn" onClick={onLogout}>로그아웃</button></div>
    </section>
  );
}

function CommunityPage({ user, onBack, onScan, scanning, speech, onMessage }) {
  const [view, setView] = useState('menu');
  const [posts, setPosts] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const title = { menu: '커뮤니티', list: '글 목록', mine: '내가 쓴 글', write: '글쓰기' }[view];
  const visiblePosts = view === 'mine' ? posts.filter((post) => post.author === user.name) : posts;
  const load = useCallback(async () => {
    try { setPosts(await api.posts()); setError(''); }
    catch (err) { setError(err.message); }
  }, []);
  useEffect(() => { load(); }, [load]);
  async function post() {
    if (!text.trim()) { setError('올릴 내용을 입력하거나 말씀해주세요.'); return; }
    setBusy(true);
    try {
      const saved = await api.createPost({ author: user.name, text: text.trim() });
      setPosts((previous) => [saved, ...previous]);
      setText('');
      setView('list');
      setError('');
      await speech.speak('글을 올렸습니다.');
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  async function voiceWrite() {
    await speech.speak('공유할 내용을 말씀해주세요.');
    const spoken = mapTools.correctSpeech(await speech.listen());
    if (!spoken) return;
    setText(spoken);
    await speech.speak(`“${spoken}” 이렇게 올릴까요?`);
    const answer = await listenYesNo(speech);
    if (answer === 'yes') {
      try {
        const saved = await api.createPost({ author: user.name, text: spoken });
        setPosts((previous) => [saved, ...previous]);
        setView('list');
        onMessage('게시글을 올렸습니다.');
      } catch (err) { setError(err.message); }
    } else if (answer === 'no') speech.speak('게시를 취소했습니다.');
  }
  return (
    <section className="screen active" id="communityScreen">
      <Header title={title} onBack={() => view === 'menu' ? onBack() : setView('menu')} onScan={onScan} scanning={scanning} />
      <div className="community-body">
        {error && <div className="community-status" role="status">{error}</div>}
        {view === 'menu' && <><div className="community-desc">가족과 이웃의 이야기를 나눠보세요.</div><div className="community-menu">
          <button className="community-menu-item" onClick={() => setView('list')}><span className="cm-title">글 목록</span><span className="cm-desc">사람들이 올린 이야기를 읽어보세요</span></button>
          <button className="community-menu-item" onClick={() => setView('write')}><span className="cm-title">글쓰기</span><span className="cm-desc">글을 쓰거나 음성으로 남겨보세요</span></button>
          <button className="community-menu-item" onClick={() => setView('mine')}><span className="cm-title">내가 쓴 글</span><span className="cm-desc">내가 공유한 글을 확인합니다</span></button>
        </div><div className="community-status">{posts.length ? `글 ${posts.length}개 · 사람들이 올린 글을 들어보세요` : '사람들이 올린 글을 들어보세요'}</div></>}
        {(view === 'list' || view === 'mine') && <div className="community-view"><div className="community-list">
          {visiblePosts.map((item) => <button className="post-card" key={item.id} onClick={() => speech.speak(`${item.author}님의 글. ${item.text}`)}><div className="post-meta"><span className="post-author">{item.author}</span><span>{timeAgo(item.time)}</span></div><div className="post-body">{item.text}</div></button>)}
          {!visiblePosts.length && <div className="community-status">{view === 'mine' ? '아직 내가 쓴 글이 없어요.' : '아직 올라온 글이 없어요. 첫 글을 남겨보세요!'}</div>}
        </div></div>}
        {view === 'write' && <div className="community-view"><div className="community-compose"><label htmlFor="communityInput">공유할 내용</label><textarea id="communityInput" value={text} onChange={(event) => setText(event.target.value)} maxLength={500} placeholder="따뜻한 이야기를 나눠주세요." /><div className="community-actions"><button className={`community-mic ${speech.listening ? 'listening' : ''}`} onClick={voiceWrite} aria-label="음성으로 글쓰기">🎙</button><button className="btn-primary community-post" disabled={busy} onClick={post}>{busy ? '올리는 중...' : '올리기'}</button></div></div><div className="community-status">{text.length}/500자</div></div>}
      </div>
    </section>
  );
}

function SubscribePage({ onBack, onScan, scanning, speech }) {
  const [plan, setPlan] = useState(getStorageItem('voicemap_plan', 'free'));
  const [currentPlanName, setCurrentPlanName] = useState(PLANS.find((item) => item.id === plan)?.name || '무료');
  function choose(selected) {
    if (selected.id === plan) { speech.speak(`이미 ${selected.name} 플랜을 이용 중입니다.`); return; }
    setStorageItem('voicemap_plan', selected.id);
    setPlan(selected.id);
    setCurrentPlanName(selected.name);
    speech.speak(selected.id === 'free' ? '무료 플랜으로 변경했습니다.' : `${selected.name} 구독을 시작했습니다. 감사합니다!`);
  }
  return (
    <section className="screen active" id="subscribeScreen">
      <Header title="구독" onBack={onBack} onScan={onScan} scanning={scanning} />
      <div className="donate-body">
        <div className="donate-icon sub-icon">☆</div><div className="donate-title">나에게 맞는 플랜</div>
        <div className="donate-desc">현재 <strong id="currentPlanName">{currentPlanName}</strong> 플랜을 사용 중입니다.</div>
        <div className="plan-list">{PLANS.map((item) => <button type="button" key={item.id} data-plan={item.id} data-name={item.name} data-price={item.price} aria-pressed={plan === item.id} className={`plan-card ${plan === item.id ? 'current' : ''}`} onClick={() => choose(item)}><span className="plan-badge">현재 플랜</span><div className="plan-top"><span className="plan-name">{item.name}</span><span className="plan-price">{item.price ? `₩${item.price.toLocaleString()}` : '무료'}{item.price > 0 && <span>/월</span>}</span></div><ul className="plan-features">{item.features.map((feature) => <li key={feature}>{feature}</li>)}</ul></button>)}</div>
        <div className="plan-note">구독은 데모 상태로 이 기기에 저장됩니다.</div>
      </div>
    </section>
  );
}

function DonatePage({ onBack, onScan, scanning, speech }) {
  const [selected, setSelected] = useState(null);
  const tiers = [{ name: '따뜻한 한 걸음', amount: 1000 }, { name: '함께 걷는 길', amount: 5000 }, { name: '안전한 내일', amount: 10000 }];
  return (
    <section className="screen active" id="donateScreen">
      <Header title="후원하기" onBack={onBack} onScan={onScan} scanning={scanning} />
      <div className="donate-body">
        <div className="donate-icon">♡</div><div className="donate-title">소리길을 함께 만들어주세요</div>
        <div className="donate-desc">여러분의 응원이 시각장애인의 안전한 이동을 돕습니다.</div>
        <div className="donate-tiers">{tiers.map((tier) => <button className="donate-tier" key={tier.amount} onClick={() => { setSelected(tier.amount); speech.speak(`${tier.name}, ${tier.amount.toLocaleString()}원 후원을 선택해주셔서 감사합니다.`); }} style={selected === tier.amount ? { borderColor: 'var(--accent)' } : undefined}><span className="donate-tier-name">{tier.name}</span><span className="donate-tier-price">₩{tier.amount.toLocaleString()}</span></button>)}</div>
        <div className="plan-note">이 화면은 후원 선택 데모이며 실제 결제는 진행되지 않습니다.</div>
      </div>
    </section>
  );
}

function DonationHistoryPage({ onBack, onScan, scanning, speech }) {
  const total = DONATIONS.reduce((sum, item) => sum + item.amount, 0);
  return (
    <section className="screen active" id="donationHistoryScreen">
      <Header title="후원 내역" onBack={onBack} onScan={onScan} scanning={scanning} />
      <div className="dh-body">
        <div className="dh-art" aria-hidden="true">♡</div>
        <div className="dh-thanks">따뜻한 마음을 함께 나눠주셔서 감사합니다</div>
        <div className="dh-total-card"><div className="dh-total-label">지금까지 소리길이 후원한 금액</div><div className="dh-total">₩{total.toLocaleString()}</div><div className="dh-total-sub">총 {DONATIONS.length}곳에 후원했어요</div></div>
        <div className="dh-section-title">후원 내역</div>
        <div className="dh-list">{DONATIONS.map((item) => <button className="dh-item" key={item.date} onClick={() => speech.speak(`${item.date.replace(/\./g, '년 ')} ${item.org}에 ${item.amount.toLocaleString()}원, ${item.purpose}`)}><span className="dh-item-icon">♡</span><span className="dh-item-main"><div className="dh-item-org">{item.org}</div><div className="dh-item-purpose">{item.purpose}</div></span><span className="dh-item-right"><div className="dh-item-amount">₩{item.amount.toLocaleString()}</div><div className="dh-item-date">{item.date}</div></span></button>)}</div>
      </div>
    </section>
  );
}

function GuardianPage({ onBack, speech, onCommunity }) {
  const [accounts, setAccounts] = useState(() => {
    try { const data = JSON.parse(getStorageItem('voicemap_guardians', '[]')); return Array.isArray(data) ? data : []; } catch { return []; }
  });
  const [mode, setMode] = useState(accounts.length ? 'login' : 'signup');
  const [current, setCurrent] = useState(null);
  const [form, setForm] = useState({ name: '', email: '', password: '', linkEmail: '', relation: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function hash(password) {
    const bytes = new TextEncoder().encode(`voicemap:${password}`);
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }
  async function submit(event) {
    event.preventDefault();
    setError('');
    if (!form.email.trim() || !form.password) { setError('이메일과 비밀번호를 입력해주세요.'); return; }
    setBusy(true);
    try {
      const found = accounts.find((item) => item.email === form.email.trim().toLowerCase());
      if (mode === 'signup') {
        if (!form.name.trim() || !form.linkEmail.trim()) { setError('이름과 연결할 사용자의 이메일을 입력해주세요.'); return; }
        if (found) { setError('이미 가입된 이메일입니다. 로그인해주세요.'); return; }
        const account = { name: form.name.trim(), email: form.email.trim().toLowerCase(), pwHash: await hash(form.password), linkEmail: form.linkEmail.trim(), relation: form.relation.trim() };
        const next = [...accounts, account];
        setAccounts(next);
        setStorageItem('voicemap_guardians', JSON.stringify(next));
        setCurrent(account);
        speech.speak(`${account.name}님, 가족·지인 가입이 완료되었어요.`);
      } else {
        if (!found) { setError('가입되지 않은 이메일입니다.'); return; }
        if (await hash(form.password) !== found.pwHash) { setError('비밀번호가 맞지 않습니다.'); return; }
        setCurrent(found);
        speech.speak(`${found.name}님, 로그인되었습니다.`);
      }
    } catch (err) { setError(`인증을 처리하지 못했습니다: ${err.message}`); }
    finally { setBusy(false); }
  }
  return (
    <section className="screen active" id="guardianScreen">
      <Header title="가족·지인" onBack={onBack} onScan={() => {}} scanning={false} />
      <div className="guardian-body">
        {current ? <div className="guardian-view"><div className="guardian-icon">♧</div><div className="guardian-hello">{current.name}님, 안녕하세요!</div><div className="guardian-card family-status-card"><span>연결된 사용자: {current.linkEmail}</span><span>관계: {current.relation || '-'}</span></div><button className="btn-primary" onClick={onCommunity}>커뮤니티 보기</button><button className="link-btn" onClick={() => { setCurrent(null); setForm({ name: '', email: '', password: '', linkEmail: '', relation: '' }); }}>로그아웃</button></div> : <>
          <div className="guardian-view"><div className="guardian-icon">♧</div><div className="donate-title">{mode === 'signup' ? '가족·지인 가입' : '가족·지인 로그인'}</div><p className="guardian-sub">가족의 VoiceMap 소식과 이동 안전을 함께 확인하세요.</p>
            <form id="guardianForm" onSubmit={submit}>
              {mode === 'signup' && <><Field label="이름" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /><Field label="연결된 사용자 이메일" type="email" value={form.linkEmail} onChange={(e) => setForm({ ...form, linkEmail: e.target.value })} /><Field label="관계 (선택)" value={form.relation} onChange={(e) => setForm({ ...form, relation: e.target.value })} /></>}
              <Field label="이메일" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              <Field label="비밀번호" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <div className="guardian-error" role="alert">{error}</div>
              <button className="btn-primary" disabled={busy}>{busy ? '처리 중...' : mode === 'signup' ? '가입하기' : '로그인'}</button>
            </form>
            <button className="link-btn" onClick={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setError(''); }}>{mode === 'signup' ? '이미 계정이 있으신가요? 로그인하기' : '계정이 없으신가요? 가족·지인으로 가입하기'}</button>
          </div>
        </>}
      </div>
    </section>
  );
}

function AboutPage({ onBack }) {
  return <section className="screen active"><Header title="앱 정보" onBack={onBack} onScan={() => {}} scanning={false} /><div className="family-body"><div className="family-status-card"><strong>VoiceMap v1.0</strong><span>시각장애인을 위한 음성 AI 길 안내 서비스입니다.</span></div></div></section>;
}

function timeAgo(timestamp) {
  const minutes = Math.floor((Date.now() - Number(timestamp)) / 60000);
  if (!Number.isFinite(minutes) || minutes < 1) return '방금 전';
  if (minutes < 60) return `${minutes}분 전`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}시간 전`;
  return `${Math.floor(hours / 24)}일 전`;
}

function readStoredIdentity() {
  return {
    name: getStorageItem('voicemap_last_name', '') || '',
    email: getStorageItem('voicemap_last_email', '') || '',
    guestId: getStorageItem('voicemap_guest_id', '') || '',
  };
}

function createGuestId() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();
  const bytes = new Uint8Array(16);
  window.crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function App() {
  const [identity, setIdentity] = useState(readStoredIdentity);
  const requestedScreen = new URLSearchParams(window.location.search).get('screen') === 'map' ? 'mapScreen' : 'homeScreen';
  const initialScreen = identity.name ? requestedScreen : 'signupScreen';
  const [user, setUser] = useState({ id: null, name: '', email: '' });
  const [authenticated, setAuthenticated] = useState(false);
  const [hasStarted, setHasStarted] = useState(false);
  const [startupError, setStartupError] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userLocation, setUserLocation] = useState(null);
  const [navigationTracking, setNavigationTracking] = useState(false);
  const [battery, setBattery] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [targetPlace, setTargetPlace] = useState(null);
  const [pendingSearch, setPendingSearch] = useState('');
  const [settings, setSettings] = useState(() => {
    return {
      voiceEnabled: getStorageItem('voicemap_voice_enabled', 'true') !== 'false',
      notificationsEnabled: getStorageItem('voicemap_notifications_enabled', 'true') !== 'false',
      periodicCheckIn: getStorageItem('voicemap_periodic_checkin', 'false') === 'true',
    };
  });
  const [locationSharing, setLocationSharing] = useState(() => getStorageItem('voicemap_location_share', 'true') !== 'false');
  const sidebarRef = useRef(null);
  const locationRequestRef = useRef(0);
  const guestIdRef = useRef(identity.guestId || null);
  const sessionIdRef = useRef(`sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`);
  const portal = usePortalState(initialScreen);
  const speech = useVoiceSpeech();
  const scan = useAccessibilityScan(speech.speak);
  const unread = notifications.filter((item) => !item.read).length;
  const donationTotal = DONATIONS.reduce((sum, donation) => sum + donation.amount, 0);

  useEffect(() => {
    api.health().catch((error) => console.warn('서버 연결 상태를 확인하지 못했습니다.', error));
  }, []);

  useEffect(() => {
    let active = true;
    const restoreIdentity = async () => {
      let storedIdentity = readStoredIdentity();
      const token = getStorageItem('voicemap_token');
      if (token) {
        try {
          const result = await api.me();
          if (!active) return;
          storedIdentity = {
            name: result.user.name || storedIdentity.name,
            email: storedIdentity.email || result.user.email || '',
            guestId: storedIdentity.guestId,
          };
          setIdentity(storedIdentity);
          setUser({ ...result.user, ...storedIdentity });
          setAuthenticated(true);
          portal.reset(requestedScreen);
          return;
        } catch (error) {
          if (!active) return;
          console.warn('저장된 로그인을 복원하지 못했습니다. 방문자 세션을 다시 시작합니다.', error);
          removeStorageItem('voicemap_token');
        }
      }
      if (!active || !storedIdentity.name) return;
      try {
        const guestId = storedIdentity.guestId || guestIdRef.current || createGuestId();
        guestIdRef.current = guestId;
        setStorageItem('voicemap_guest_id', guestId);
        const result = await api.guest({
          name: storedIdentity.name,
          email: storedIdentity.email || undefined,
          guestId,
        });
        if (active) await authenticate(result, { ...storedIdentity, guestId }, false);
      } catch (error) {
        if (!active) return;
        console.error('방문자 세션을 복원하지 못했습니다.', error);
        setStartupError(error.message);
        portal.reset('signupScreen');
      }
    };
    restoreIdentity();
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!authenticated || !navigator.geolocation || (portal.screen === 'mapScreen' && navigationTracking)) return undefined;
    const watchId = navigator.geolocation.watchPosition(
      (position) => setUserLocation({ lat: position.coords.latitude, lng: position.coords.longitude }),
      (error) => console.warn('현재 위치를 가져오지 못했습니다.', error.message),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [authenticated, navigationTracking, portal.screen]);

  useEffect(() => {
    if (!authenticated || !navigator.getBattery) return undefined;
    let batteryManager;
    const update = () => setBattery(Math.round(batteryManager.level * 100));
    navigator.getBattery().then((manager) => {
      batteryManager = manager;
      update();
      manager.addEventListener('levelchange', update);
      if (manager.level > 0 && manager.level <= .15) speech.speak(`${user.name}님, 배터리가 ${Math.round(manager.level * 100)}%입니다.`);
    }).catch((error) => console.warn('배터리 상태를 가져오지 못했습니다.', error));
    return () => batteryManager?.removeEventListener('levelchange', update);
  }, [authenticated, speech.speak, user.name]);

  const refreshNotifications = useCallback(async () => {
    if (!authenticated) return;
    if (!settings.notificationsEnabled) {
      setNotifications([]);
      return;
    }
    try { const data = await api.notifications(); setNotifications(data.notifications || []); }
    catch (error) { console.error('알림을 불러오지 못했습니다.', error); }
  }, [authenticated, settings.notificationsEnabled]);
  useEffect(() => { refreshNotifications(); }, [refreshNotifications]);
  useInterval(() => {
    if (authenticated && locationSharing && userLocation) api.shareLocation({ ...userLocation, battery }).catch((error) => console.error('위치 공유에 실패했습니다.', error));
    if (authenticated && settings.notificationsEnabled) refreshNotifications();
  }, authenticated ? 30000 : null);

  useEffect(() => {
    setStorageItem('voicemap_voice_enabled', String(settings.voiceEnabled));
    setStorageItem('voicemap_notifications_enabled', String(settings.notificationsEnabled));
    setStorageItem('voicemap_periodic_checkin', String(settings.periodicCheckIn));
  }, [settings]);
  useEffect(() => { setStorageItem('voicemap_location_share', String(locationSharing)); }, [locationSharing]);

  useEffect(() => () => scan.stop(), [portal.screen, sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen || !sidebarRef.current) return undefined;
    const timer = window.setTimeout(() => scan.start(sidebarRef.current, '메뉴 화면입니다.'), 300);
    return () => window.clearTimeout(timer);
  }, [sidebarOpen, scan.start]);

  useEffect(() => {
    if (!['settingsScreen', 'subscribeScreen', 'donateScreen', 'donationHistoryScreen', 'communityScreen'].includes(portal.screen)) return undefined;
    const timer = window.setTimeout(() => scan.start(document.querySelector('.screen.active'), '화면 안내입니다.'), 400);
    return () => window.clearTimeout(timer);
  }, [portal.screen, scan.start]);

  async function authenticate(result, enteredIdentity = {}, greet = true) {
    const storedIdentity = readStoredIdentity();
    const nextIdentity = {
      name: result.user.name || enteredIdentity.name || storedIdentity.name,
      email: enteredIdentity.email ?? result.user.email ?? storedIdentity.email,
      guestId: result.guestId || enteredIdentity.guestId || storedIdentity.guestId,
    };
    guestIdRef.current = nextIdentity.guestId || null;
    const storageSaved = [
      setStorageItem('voicemap_token', result.token),
      setStorageItem('voicemap_last_name', nextIdentity.name),
      setStorageItem('voicemap_last_email', nextIdentity.email),
      setStorageItem('voicemap_guest_id', nextIdentity.guestId),
    ].every(Boolean);
    setStartupError(storageSaved ? '' : '이 기기에 로그인 정보를 저장하지 못했습니다. 다시 방문하면 이름을 입력해야 할 수 있습니다.');
    setIdentity(nextIdentity);
    setUser({ ...result.user, ...nextIdentity, isGuest: Boolean(result.user.isGuest) });
    setAuthenticated(true);
    portal.reset(requestedScreen);
    if (greet && hasStarted) {
      if (!storageSaved) await speech.speak('이 기기에 로그인 정보를 저장하지 못했습니다. 다시 방문하면 이름을 입력해야 할 수 있습니다.');
      await speech.speak(`${nextIdentity.name}님, 환영합니다! 가고 싶은 곳을 말씀해주세요.`);
    }
  }

  function navigate(name) {
    setSidebarOpen(false);
    scan.stop();
    if (name === 'menu') {
      setSidebarOpen(true);
      return;
    }
    const screens = {
      home: 'homeScreen', map: 'mapScreen', family: 'familyScreen', community: 'communityScreen',
      subscribe: 'subscribeScreen', settings: 'settingsScreen',
      // donate: 'donateScreen',
      profile: 'profileScreen', donateHistory: 'donationHistoryScreen', guardian: 'guardianScreen', about: 'aboutScreen',
    };
    const next = screens[name] || name;
    if (name === 'about') {
      speech.speak('VoiceMap 버전 1.0. 시각장애인을 위한 음성 AI 길 안내 서비스입니다.');
    }
    portal.navigate(next);
    if (next === 'mapScreen') {
      speakFallback('map_open', {}, '지도 화면입니다. 가고 싶은 곳을 말씀해주세요.').then(speech.speak);
    }
    if (next === 'familyScreen') refreshNotifications();
  }

  async function sayAndListen(type, context, fallback) {
    if (settings.voiceEnabled) await speakFallback(type, context, fallback).then(speech.speak);
    return speech.listen();
  }

  async function processVoice(raw) {
    const text = mapTools.correctSpeech(raw);
    if (!text) return;
    if (/구독|멤버십|요금제/.test(text)) { navigate('subscribe'); return; }
    if (/커뮤니티|게시판|게시글|소통/.test(text)) { navigate('community'); return; }
    if (/가족|보호자/.test(text)) { navigate('family'); return; }
    if (/설정/.test(text)) { navigate('settings'); return; }
    if (/후원/.test(text)) { speech.speak('현재 후원 기능은 제공하지 않습니다.'); return; }
    if (/지도|열어|맵/.test(text)) { navigate('map'); return; }
    if (/홈|뒤로|돌아/.test(text)) { portal.goBack(); return; }
    if (/취소|그만|종료/.test(text)) {
      if (portal.screen === 'mapScreen') { speech.speak('길 안내를 종료했습니다.'); return; }
      await speech.speak('다른 곳을 찾아드릴까요?');
      return;
    }
    if (/현재\s*위치|어디\s*(에|야|있|인지)|내\s*위치/.test(text)) {
      if (!userLocation) { speech.speak('현재 위치를 확인할 수 없습니다. 위치 접근을 허용해주세요.'); return; }
      try {
        const params = new URLSearchParams({ format: 'json', lat: String(userLocation.lat), lon: String(userLocation.lng), 'accept-language': 'ko' });
        const response = await fetch(`https://nominatim.openstreetmap.org/reverse?${params}`);
        const result = await response.json();
        speech.speak(`현재 위치는 ${result.display_name || '알 수 없는 위치'} 근처입니다.`);
      } catch { speech.speak('위치 정보를 가져오지 못했습니다.'); }
      return;
    }
    try {
      const answer = await api.chat({ sessionId: sessionIdRef.current, userMessage: text, context: { screen: portal.screen, location: userLocation } });
      if (answer.action === 'search' && answer.place) {
        setPendingSearch(answer.place);
        navigate('map');
      } else if (answer.action === 'navigate') {
        if (userLocation) speech.speak(`현재 위치는 위도 ${userLocation.lat.toFixed(4)}, 경도 ${userLocation.lng.toFixed(4)}입니다.`);
        else speech.speak('현재 위치를 확인할 수 없습니다.');
      } else if (answer.action === 'cancel') {
        speech.speak(answer.message || '안내를 취소했습니다.');
      } else speech.speak(answer.message || `${text}에 대해 도움을 드릴게요.`);
    } catch {
      const fallbackSearch = /어디|찾|가고|가까운|근처|카페|식당|약국|병원|화장실/.test(text);
      if (fallbackSearch) {
        setPendingSearch(text);
        navigate('map');
      } else speech.speak('죄송합니다. 요청을 처리하지 못했습니다. 장소를 말씀하시면 검색해드릴게요.');
    }
  }

  async function homeVoice() {
    if (speech.listening) { speech.cancel(); return; }
    const text = await sayAndListen('greeting', { userName: user.name }, '어디로 안내해 드릴까요?');
    await processVoice(text);
  }

  async function requestHelp() {
    await speech.speak('무엇을 도와드릴까요?');
    if (!speech.recognitionSupported) {
      speech.announceUnsupported();
      return;
    }
    const heard = await speech.listen();
    if (heard) await processVoice(heard);
  }

  function toggleLocationSharing(enabled) {
    const requestId = ++locationRequestRef.current;
    if (!enabled) {
      setLocationSharing(false);
      return;
    }
    if (!navigator.geolocation) {
      speech.speak('이 브라우저에서는 위치 정보를 사용할 수 없습니다.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (position) => {
        if (requestId !== locationRequestRef.current) return;
        setUserLocation({ lat: position.coords.latitude, lng: position.coords.longitude });
        setLocationSharing(true);
        speech.speak('위치 공유를 켰습니다.');
      },
      (error) => {
        if (requestId !== locationRequestRef.current) return;
        setLocationSharing(false);
        speech.speak(error.code === 1 ? '위치 권한을 허용해야 위치 공유를 켤 수 있습니다.' : '현재 위치를 가져오지 못해 위치 공유를 켜지 못했습니다.');
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
  }

  useInterval(async () => {
    if (!authenticated || speech.listening || speech.speaking || !settings.periodicCheckIn || (portal.screen !== 'homeScreen' && portal.screen !== 'mapScreen')) return;
    if (portal.screen === 'mapScreen' && document.querySelector('.nav-panel.visible')) return;
    const activeScreen = portal.screen === 'mapScreen' ? '지도' : '홈';
    const prompt = await speakFallback('checkin', { userName: user.name, screen: activeScreen }, `${user.name}님, 필요한 것이 있으시면 말씀해주세요.`);
    await speech.speak(prompt);
    const heard = await speech.listen();
    if (heard) await processVoice(heard);
  }, authenticated && settings.periodicCheckIn ? 50000 : null);

  async function sendSOS() {
    try {
      await api.emergency({ type: 'sos', battery, ...(userLocation || {}) });
      await speech.speak('긴급 알림을 가족에게 전송했습니다. 직접 전화도 해주세요.');
      refreshNotifications();
    } catch (error) { await speech.speak(error.message); }
  }

  async function notifyLocation(type, placeName, coordinates) {
    try { await api.notifyLocation({ type, placeName, ...(coordinates || {}) }); }
    catch (error) { console.error('가족 이동 알림을 보내지 못했습니다.', error); }
  }

  async function saveRoute(destination, distance, duration) {
    if (!userLocation) return;
    try {
      await api.saveRoute({ originLat: userLocation.lat, originLng: userLocation.lng, destName: destination.name, destLat: destination.lat, destLng: destination.lng, distance, duration });
    } catch (error) { console.error('경로 기록을 저장하지 못했습니다.', error); }
  }

  async function savePlace(destination) {
    try {
      await api.createPlace({ name: destination.name, address: destination.address || '', lat: destination.lat, lng: destination.lng, icon: 'star' });
      await speech.speak(`${destination.name}이(가) 즐겨찾기에 저장되었습니다.`);
    } catch (error) { await speech.speak(error.message); }
  }

  async function logout() {
    locationRequestRef.current += 1;
    guestIdRef.current = null;
    speech.cancel();
    try { await api.logout(); } catch (error) { console.warn('서버 로그아웃 요청을 완료하지 못했습니다.', error); }
    try { await api.resetChat(sessionIdRef.current); } catch { /* The session can expire independently. */ }
    removeStorageItem('voicemap_token');
    removeStorageItem('voicemap_last_name');
    removeStorageItem('voicemap_last_email');
    removeStorageItem('voicemap_guest_id');
    setAuthenticated(false);
    setIdentity({ name: '', email: '', guestId: '' });
    setStartupError('');
    setUser({ id: null, name: '', email: '' });
    setUserLocation(null);
    setNotifications([]);
    portal.reset('signupScreen');
    sessionIdRef.current = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  function startVoiceMap() {
    speech.unlock();
    setHasStarted(true);
    const firstSpeech = speech.speak(SAFETY_NOTICE);
    firstSpeech.then(async () => {
      if (!speech.recognitionSupported) await speech.announceUnsupported();
      if (startupError) await speech.speak(startupError);
      if (authenticated) await speech.speak(`${user.name}님, VoiceMap을 시작합니다.`);
      else if (portal.screen === 'signupScreen') {
        const prompt = await speakFallback('signup_welcome', {}, '안녕하세요. 먼저 이름을 입력해주세요.');
        await speech.speak(prompt);
      }
    });
  }

  const startScan = useCallback((container, intro) => {
    if (container) scan.start(container, intro);
    else if (sidebarRef.current) scan.start(sidebarRef.current, '메뉴 화면입니다.');
  }, [scan.start]);

  const scanCurrent = () => startScan(document.querySelector('.screen.active'), '화면 안내입니다.');
  const sharedProps = { onBack: portal.goBack, onScan: scanCurrent, scanning: scan.scanning };

  return (
    <>
      {authenticated && <Sidebar open={sidebarOpen} user={user} unread={unread} onClose={() => setSidebarOpen(false)} onNavigate={navigate} scanRef={sidebarRef} scanning={scan.scanning} onScan={() => startScan(sidebarRef.current, '메뉴 화면입니다.')} />}
      {!authenticated && portal.screen === 'signupScreen' && <SignupScreen identity={identity} onAuthenticated={authenticate} onGuardian={() => navigate('guardian')} speech={speech} startupError={startupError} />}
      {authenticated && portal.screen === 'homeScreen' && <HomePage user={user} onNavigate={navigate} onVoice={homeVoice} onHelp={requestHelp} onSOS={sendSOS} voice={speech} startupError={startupError} donationAmount={donationTotal} onDonation={() => navigate('donateHistory')} onScan={scanCurrent} />}
      {authenticated && portal.screen === 'mapScreen' && <MapPage key="map" onBack={portal.goBack} onScan={scanCurrent} scanning={scan.scanning} location={userLocation} onLocationUpdate={setUserLocation} onNavigationState={setNavigationTracking} onNotify={notifyLocation} onSaveRoute={saveRoute} onSavePlace={savePlace} onMessage={(message) => { if (settings.voiceEnabled) speech.speak(message); }} onHelp={requestHelp} speech={speech} voice={speech} target={targetPlace} clearTarget={() => setTargetPlace(null)} initialQuery={pendingSearch} clearPendingSearch={() => setPendingSearch('')} />}
      {authenticated && portal.screen === 'familyScreen' && <FamilyPage user={user} location={userLocation} battery={battery} notifications={notifications} onNotifications={refreshNotifications} onShareLocation={() => setLocationSharing((value) => !value)} onSOS={sendSOS} {...sharedProps} speech={speech} />}
      {authenticated && portal.screen === 'profileScreen' && <ProfilePage user={user} onUpdate={(next) => {
        const nextIdentity = { ...identity, name: next.name, email: next.email || '' };
        setUser({ ...next, isGuest: user.isGuest });
        setIdentity(nextIdentity);
        setStorageItem('voicemap_last_name', next.name);
        setStorageItem('voicemap_last_email', next.email || '');
      }} {...sharedProps} speech={speech} onNavigate={navigate} onSetTarget={setTargetPlace} />}
      {authenticated && portal.screen === 'settingsScreen' && <SettingsPage {...sharedProps} settings={settings} setSettings={setSettings} onLogout={logout} locationSharing={locationSharing} onLocationSharing={toggleLocationSharing} />}
      {authenticated && portal.screen === 'communityScreen' && <CommunityPage user={user} {...sharedProps} speech={speech} onMessage={(message) => speech.speak(message)} />}
      {authenticated && portal.screen === 'subscribeScreen' && <SubscribePage {...sharedProps} speech={speech} />}
      {/* <DonatePage {...sharedProps} speech={speech} /> */}
      {authenticated && portal.screen === 'donationHistoryScreen' && <DonationHistoryPage {...sharedProps} speech={speech} />}
      {portal.screen === 'guardianScreen' && <GuardianPage onBack={() => { if (authenticated) portal.goBack(); else portal.reset('signupScreen'); }} speech={speech} onCommunity={() => navigate('community')} />}
      {authenticated && portal.screen === 'aboutScreen' && <AboutPage onBack={portal.goBack} />}
      {!hasStarted && (
        <div className="start-overlay" role="dialog" aria-modal="true" aria-labelledby="startOverlayTitle">
          <div className="start-overlay-content">
            <h1 id="startOverlayTitle">VoiceMap</h1>
            <p>{SAFETY_NOTICE}<br />음성 안내를 시작하려면 아래 버튼을 눌러주세요.</p>
            <button type="button" className="start-button" aria-label="VoiceMap 시작하기. 두 번 탭하세요" onClick={startVoiceMap} onKeyDown={(event) => {
              if (event.key === 'Tab') {
                event.preventDefault();
                event.currentTarget.focus();
              }
            }} autoFocus>시작하기</button>
          </div>
        </div>
      )}
    </>
  );
}

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

export default App;

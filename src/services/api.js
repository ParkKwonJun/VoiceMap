import { getStorageItem } from '../utils/storage.js';

async function request(path, options) {
    const config = options || {};
    const headers = { ...(config.headers || {}) };
    const token = getStorageItem('voicemap_token');
    if (token) headers.Authorization = `Bearer ${token}`;
    if (config.body && !headers['Content-Type']) headers['Content-Type'] = 'application/json';
    const response = await fetch(path, { ...config, headers });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `요청에 실패했습니다 (${response.status}).`);
    return data;
  }

const api = {
    request,
    health: () => request('/api/health'),
    signup: (body) => request('/api/signup', { method: 'POST', body: JSON.stringify(body) }),
    guest: (body) => request('/api/guest', { method: 'POST', body: JSON.stringify(body) }),
    login: (body) => request('/api/login', { method: 'POST', body: JSON.stringify(body) }),
    me: () => request('/api/me'),
    logout: () => request('/api/logout', { method: 'POST' }),
    updateProfile: (body) => request('/api/profile', { method: 'PUT', body: JSON.stringify(body) }),
    updatePassword: (body) => request('/api/password', { method: 'PUT', body: JSON.stringify(body) }),
    places: () => request('/api/places'),
    createPlace: (body) => request('/api/places', { method: 'POST', body: JSON.stringify(body) }),
    deletePlace: (id) => request(`/api/places/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    routes: () => request('/api/routes/history'),
    saveRoute: (body) => request('/api/routes/history', { method: 'POST', body: JSON.stringify(body) }),
    family: () => request('/api/family'),
    familyLocations: () => request('/api/location/family'),
    createFamily: (name) => request('/api/family/create', { method: 'POST', body: JSON.stringify({ name }) }),
    joinFamily: (inviteCode) => request('/api/family/join', { method: 'POST', body: JSON.stringify({ inviteCode }) }),
    leaveFamily: (id) => request(`/api/family/${encodeURIComponent(id)}/leave`, { method: 'DELETE' }),
    deleteFamily: (id) => request(`/api/family/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    shareLocation: (body) => request('/api/location/share', { method: 'POST', body: JSON.stringify(body) }),
    notifyLocation: (body) => request('/api/location/notify', { method: 'POST', body: JSON.stringify(body) }),
    emergency: (body) => request('/api/emergency', { method: 'POST', body: JSON.stringify(body) }),
    notifications: () => request('/api/notifications'),
    readNotifications: () => request('/api/notifications/read', { method: 'POST' }),
    posts: async () => {
      const response = await fetch('/api/posts');
      if (!response.ok) throw new Error('게시글을 불러오지 못했습니다.');
      return response.json();
    },
    createPost: (body) => request('/api/posts', { method: 'POST', body: JSON.stringify(body) }),
    chat: (body) => request('/api/chat', { method: 'POST', body: JSON.stringify(body) }),
    speak: (body) => request('/api/speak', { method: 'POST', body: JSON.stringify(body) }),
    resetChat: (sessionId) => request('/api/reset', { method: 'POST', body: JSON.stringify({ sessionId }) }),
};

export default api;

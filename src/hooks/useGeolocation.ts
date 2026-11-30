import { useEffect, useState } from 'react';

export default function useGeolocation(enabled = true) {
  const [location, setLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!enabled || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      (position) => setLocation({
        lat: position.coords.latitude,
        lng: position.coords.longitude,
      }),
      (positionError) => setError(positionError.message),
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    return () => navigator.geolocation.clearWatch(watchId);
  }, [enabled]);

  return { location, error };
}

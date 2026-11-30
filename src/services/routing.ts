export type Coordinates = { lat: number; lng: number };

export async function getRoute(from: Coordinates, to: Coordinates, mode = 'foot') {
  const url = `https://router.project-osrm.org/route/v1/${mode}/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson&steps=true`;
  const response = await fetch(url);
  if (!response.ok) throw new Error('경로를 계산할 수 없습니다.');
  const data = await response.json();
  return data.routes?.[0] || null;
}

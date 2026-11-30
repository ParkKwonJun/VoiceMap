export type Place = {
  name: string;
  address: string;
  lat: number;
  lng: number;
};

export async function geocode(query: string): Promise<Place[]> {
  const params = new URLSearchParams({
    format: 'json',
    q: query,
    limit: '10',
    'accept-language': 'ko',
  });
  const response = await fetch(`https://nominatim.openstreetmap.org/search?${params}`);
  if (!response.ok) throw new Error('장소 검색 서비스에 연결할 수 없습니다.');
  const results = await response.json();
  return results.map((item: any) => ({
    name: item.display_name.split(',')[0],
    address: item.display_name,
    lat: Number(item.lat),
    lng: Number(item.lon),
  }));
}

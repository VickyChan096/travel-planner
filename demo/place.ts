// 目的地座標：解析輸入內容，並決定鏡頭要飛到哪裡。

export interface Point {
  lat: number;
  lng: number;
}

export interface DemoTrip {
  id: string;
  name: string;
  dates: string;
  destination: string;
  point: Point | null; // 使用者輸入的目的地座標
  spots: Point[]; // 行程地點的座標
}

export const TAIWAN: Point = { lat: 23.7, lng: 120.96 };

const NUMBER = '(-?\\d+(?:\\.\\d+)?)';
const PAIR = new RegExp(`^[(（]?\\s*${NUMBER}\\s*°?\\s*[,，\\s]\\s*${NUMBER}\\s*°?\\s*[)）]?$`);
const URL_PLACE = new RegExp(`!3d${NUMBER}!4d${NUMBER}`);
const URL_CENTER = new RegExp(`@${NUMBER},${NUMBER}`);

/** 接受「緯度, 經度」或完整的 Google Maps 網址。留空時沒有座標也沒有錯誤。 */
export function parsePoint(text: string): { point: Point | null; error: string } {
  const input = text.trim();
  if (!input) return { point: null, error: '' };
  const match = input.match(PAIR) || input.match(URL_PLACE) || input.match(URL_CENTER);
  if (!match) {
    return {
      point: null,
      error: /^https?:/i.test(input) ? '這個網址裡沒有座標，請改貼「緯度, 經度」' : '格式是「緯度, 經度」，例如 35.6812, 139.7671',
    };
  }
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Math.abs(lat) > 90 && Math.abs(lat) <= 180 && Math.abs(lng) <= 90) {
    return { point: null, error: '緯度和經度好像寫反了，緯度要在前面' };
  }
  if (Math.abs(lat) > 85 || Math.abs(lng) > 180) return { point: null, error: '座標超出地圖範圍' };
  return { point: { lat, lng }, error: '' };
}

/** 多個地點的中心。用向量平均，橫跨換日線也不會算到地球另一面。 */
function centerOf(points: Point[]): Point {
  const rad = Math.PI / 180;
  let x = 0;
  let y = 0;
  let z = 0;
  for (const { lat, lng } of points) {
    x += Math.cos(lat * rad) * Math.cos(lng * rad);
    y += Math.cos(lat * rad) * Math.sin(lng * rad);
    z += Math.sin(lat * rad);
  }
  return { lat: Math.atan2(z, Math.hypot(x, y)) / rad, lng: Math.atan2(y, x) / rad };
}

export type TargetSource = 'input' | 'spots' | 'fallback';

/** 輸入的座標優先，其次是行程地點的中心，都沒有就到台灣。 */
export function targetOf(trip: DemoTrip): { point: Point; source: TargetSource } {
  if (trip.point) return { point: trip.point, source: 'input' };
  if (trip.spots.length) return { point: centerOf(trip.spots), source: 'spots' };
  return { point: TAIWAN, source: 'fallback' };
}

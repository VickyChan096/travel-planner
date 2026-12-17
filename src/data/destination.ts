import { Spot, Trip } from './tripApi';

export interface Point {
  lat: number;
  lng: number;
}

export interface Destination {
  point: Point;
  zoom: number;
  isKnown: boolean; // false 代表還不知道在哪裡，先到台灣
}

export const TAIWAN: Point = { lat: 23.7, lng: 120.96 };

const RAD = Math.PI / 180;

/** 兩點在地球表面的距離，單位是弧度，只用來比較遠近。 */
function distance(a: Point, b: Point): number {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 +
    Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** 讀取「緯度, 經度」，和 Google 地圖複製出來的格式一樣。規則要和腳本的 isPoint_ 一致。 */
export function parsePoint(text = ''): Point | null {
  const match = text.trim().match(/^(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const point = { lat: Number(match[1]), lng: Number(match[2]) };
  return Math.abs(point.lat) <= 90 && Math.abs(point.lng) <= 180 ? point : null;
}

/**
 * 行程的中心：離其他地點最近的那一站。
 * 不取平均，因為行程常包含出發地的機場，平均會落在海上。
 */
function centerOf(spots: Spot[]): Point | null {
  const points = spots.flatMap(({ lat, lng }) => (lat === null || lng === null ? [] : [{ lat, lng }]));
  let best: Point | null = null;
  let shortest = Infinity;
  for (const point of points) {
    const total = points.reduce((sum, other) => sum + distance(point, other), 0);
    if (total < shortest) {
      best = point;
      shortest = total;
    }
  }
  return best;
}

/** 旅行在地球上的位置：手動填的座標優先，再來是行程的中心，最後才用目的地名稱查到的座標。 */
export function destinationOf(trip: Trip, spots: Spot[] = []): Destination {
  const exact = parsePoint(trip.location) ?? centerOf(spots);
  if (exact) return { point: exact, zoom: 12, isKnown: true };
  if (typeof trip.lat === 'number' && typeof trip.lng === 'number') {
    return { point: { lat: trip.lat, lng: trip.lng }, zoom: 10, isKnown: true };
  }
  return { point: TAIWAN, zoom: 6.6, isKnown: false };
}

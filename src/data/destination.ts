import { Spot } from './tripApi';

export interface Point {
  lat: number;
  lng: number;
}

export interface Destination {
  point: Point;
  zoom: number;
  isKnown: boolean; // false 代表行程還沒有座標，先到台灣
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

/**
 * 旅行的目的地：離其他地點最近的那一站。
 * 不取平均，因為行程常包含出發地的機場，平均會落在海上。
 */
export function destinationOf(spots: Spot[]): Destination {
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
  return best ? { point: best, zoom: 12, isKnown: true } : { point: TAIWAN, zoom: 6.6, isKnown: false };
}

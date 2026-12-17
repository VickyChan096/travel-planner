import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Destination, Point, TAIWAN } from '../data/destination';
import { globeStyle } from '../data/globeStyle';
import { Theme } from '../data/useTheme';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const FLIGHT_MS = 4200;
const DEGREES_PER_SECOND = 5;
const RESUME_SPIN_MS = 2500; // 手動轉動後，隔一段時間再繼續自轉

const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const toLngLat = ({ lat, lng }: Point): [number, number] => [lng, lat];

/** 鏡頭往前推的進度，畫框要跟著地球一起放大。 */
export interface Approach {
  scale: number; // 地球放大的倍率
  x: number; // 地球中心在畫面上的位置
  y: number;
}

export interface GlobeHandle {
  flyTo: (destination: Destination, onApproach: (approach: Approach) => void, onArrive: () => void) => void;
  /** 立刻結束飛行，停在目的地。 */
  skip: () => void;
}

export interface GlobePin {
  id: string;
  point: Point;
  label: string;
  color?: string; // 旅行的代表色
}

interface GlobeProps {
  theme: Theme;
  pins: GlobePin[];
  /** 框住地球的畫框，地球置中在裡面。地圖本身鋪滿整個畫面。 */
  frameRef: React.RefObject<HTMLElement | null>;
  /** 顯示地球中心座標的圖說。 */
  coordsRef: React.RefObject<HTMLElement | null>;
}

type Padding = Required<maplibregl.PaddingOptions>;
const NO_PADDING: Padding = { top: 0, right: 0, bottom: 0, left: 0 };

/** 畫框到畫面四邊的距離。 */
function paddingFor(frame: HTMLElement | null): Padding {
  if (!frame) return NO_PADDING;
  const { top, right, bottom, left } = frame.getBoundingClientRect();
  return { top, right: innerWidth - right, bottom: innerHeight - bottom, left };
}

/** 地球大小會隨緯度改變，用半徑換算才不會忽大忽小。 */
const latitudeZoom = (lat: number) => Math.log2(Math.cos(lat * (Math.PI / 180)));

const MAX_LATITUDE = 80;

/** 拖到極點附近就停住。正對極點時無法換算地球大小，光影會消失、地球看起來像平面。 */
function stopBeforePoles(): maplibregl.CameraUpdateTransformFunction {
  let radiusZoom: number | null = null;
  return ({ center, zoom }) => {
    if (Math.abs(center.lat) <= MAX_LATITUDE || radiusZoom === null) {
      radiusZoom = zoom - latitudeZoom(center.lat);
      return {};
    }
    const lat = Math.sign(center.lat) * MAX_LATITUDE;
    return { center: new maplibregl.LngLat(center.lng, lat), zoom: radiusZoom + latitudeZoom(lat) };
  };
}

/** 讓地球剛好放進畫框的縮放值。 */
function globeZoom(padding: Padding, lat: number): number {
  const width = innerWidth - padding.left - padding.right;
  const height = innerHeight - padding.top - padding.bottom;
  const radius = Math.max(60, Math.min(width, height) * 0.4);
  return Math.log2((radius * 2 * Math.PI) / 512) + latitudeZoom(lat);
}

const mix = (from: number, to: number, amount: number) => from + (to - from) * amount;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);

/** 起飛時先下載沿途的圖磚到瀏覽器快取，減少飛行途中的空白。 */
function preloadTiles(map: maplibregl.Map, { point: { lat, lng }, zoom }: Destination) {
  const template = map.getSource<maplibregl.VectorTileSource>('omt')?.tiles?.[0];
  if (!template) return;
  const sin = Math.sin((lat * Math.PI) / 180);
  const left = (lng + 180) / 360;
  const top = 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI);
  for (let z = 3; z <= zoom; z++) {
    const count = 2 ** z;
    const x = Math.min(count - 1, Math.floor(left * count));
    const url = template.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(Math.floor(top * count)));
    fetch(url).catch(() => {}); // 只是預先下載，失敗時地圖會自己再抓
  }
}

/** 座標圖說，例如 25.0°N 121.6°E。 */
function coordsText(map: maplibregl.Map): string {
  const { lat, lng } = map.getCenter().wrap();
  return `${Math.abs(lat).toFixed(1)}°${lat < 0 ? 'S' : 'N'} ${Math.abs(lng).toFixed(1)}°${lng < 0 ? 'W' : 'E'}`;
}

/** 地球在畫面上的位置和半徑。有透視，看到的輪廓會比實際半徑小一點。 */
function globeOnScreen(map: maplibregl.Map) {
  const { top = 0, right = 0, bottom = 0, left = 0 } = map.getPadding();
  const { clientWidth: width, clientHeight: height } = map.getContainer();
  const radius = (512 * 2 ** (map.getZoom() - latitudeZoom(map.getCenter().lat))) / (2 * Math.PI);
  const camera = height / 2 / Math.tan((map.getVerticalFieldOfView() * Math.PI) / 360);
  return {
    x: (left + width - right) / 2,
    y: (top + height - bottom) / 2,
    radius: (camera * radius) / Math.sqrt((camera + radius) ** 2 - radius ** 2),
    closeness: radius / height, // 靠近地面後，光影要淡掉
  };
}

const PIN_RADIUS = 9; // 圓點加一點空隙
const LABEL_HEIGHT = 24;
const LABEL_SIDES = ['top', 'bottom', 'right', 'left'] as const;

/** 目的地靠得很近時，把標籤換到圓點的其他邊，避免疊在一起。真的放不下就先收起標籤，只留圓點。 */
function keepLabelsApart(map: maplibregl.Map, markers: maplibregl.Marker[]) {
  const labels = markers.map((marker) => {
    const element = marker.getElement();
    return { marker, element, width: (element.firstElementChild as HTMLElement).offsetWidth };
  });
  const place = () => {
    const visible = labels
      .filter(({ element }) => element.style.opacity !== '0') // 轉到背面的不算
      .map((label) => ({ ...label, ...map.project(label.marker.getLngLat()) }));
    const labelBoxes: { left: number; right: number; top: number; bottom: number }[] = [];
    const pinBoxes = visible.map(({ x, y, element }) => ({ element, left: x - PIN_RADIUS, right: x + PIN_RADIUS, top: y - PIN_RADIUS, bottom: y + PIN_RADIUS }));
    for (const { element, width, x, y } of visible) {
      const boxOf = (side: string) => {
        const left = side === 'right' ? x + PIN_RADIUS : side === 'left' ? x - PIN_RADIUS - width : x - width / 2;
        const top = side === 'top' ? y - PIN_RADIUS - LABEL_HEIGHT : side === 'bottom' ? y + PIN_RADIUS : y - LABEL_HEIGHT / 2;
        return { left, right: left + width, top, bottom: top + LABEL_HEIGHT };
      };
      const isClear = (side: string, others: typeof labelBoxes) => {
        const box = boxOf(side);
        return others.every((other) => box.left >= other.right || box.right <= other.left || box.top >= other.bottom || box.bottom <= other.top);
      };
      const current = element.dataset.side || 'top'; // 原本的位置還能用就不換，才不會一直跳
      const sides = current === 'none' ? LABEL_SIDES : [current, ...LABEL_SIDES];
      const otherPins = pinBoxes.filter((pin) => pin.element !== element);
      const side =
        sides.find((name) => isClear(name, [...labelBoxes, ...otherPins])) || sides.find((name) => isClear(name, labelBoxes));
      element.dataset.side = side || 'none';
      if (side) labelBoxes.push(boxOf(side));
    }
  };
  place();
  map.on('move', place);
  return () => map.off('move', place);
}

/** 開場的地球。不支援 WebGL 時只會留白，flyTo 會直接抵達。 */
export const Globe = React.forwardRef<GlobeHandle, GlobeProps>(({ theme, pins, frameRef, coordsRef }, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const shadowRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isFlyingRef = useRef(false);
  const spinAfterRef = useRef(0);
  const shownThemeRef = useRef(theme);
  const finishRef = useRef<(() => void) | null>(null);

  // 地圖只建立一次，主題和標記由下面的 effect 更新
  useEffect(() => {
    let map: maplibregl.Map;
    const padding = paddingFor(frameRef.current);
    try {
      map = new maplibregl.Map({
        container: containerRef.current!,
        style: globeStyle(shownThemeRef.current),
        center: toLngLat(TAIWAN),
        zoom: globeZoom(padding, TAIWAN.lat),
        transformCameraUpdate: stopBeforePoles(),
        attributionControl: false, // 出處由 StartScreen 顯示
      });
    } catch (err) {
      console.warn('無法顯示地球：', err);
      return;
    }
    mapRef.current = map;

    // 光澤夾在地圖和地點標籤之間，標籤才不會被刷淡
    const ball = document.createElement('div');
    ball.className = 'globe-ball is-shine';
    map.getCanvas().after(ball);
    const drawBall = () => {
      if (!shadowRef.current) return; // 離開畫面時地圖還會再通知一次
      const { x, y, radius, closeness } = globeOnScreen(map);
      const opacity = String(clamp(1.6 - closeness * 2));
      const shine = ball.style;
      shine.transform = `translate(${x}px, ${y}px) scale(${radius / 100})`;
      shine.opacity = opacity;
      const shadow = shadowRef.current.style;
      shadow.transform = `translate(${x + radius * 0.3}px, ${y + radius * 0.34}px) scale(${(radius / 100) * 1.14})`;
      shadow.opacity = opacity;
      if (coordsRef.current) coordsRef.current.textContent = coordsText(map);
    };
    map.on('move', drawBall);
    map.on('resize', drawBall);
    map.setPadding(padding);
    drawBall();

    const pause = () => {
      spinAfterRef.current = performance.now() + RESUME_SPIN_MS;
    };
    map.on('mousedown', pause);
    map.on('touchstart', pause);
    map.on('wheel', pause);
    map.on('drag', pause);

    let last = performance.now();
    const spin = (now: number) => {
      const seconds = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (!isFlyingRef.current && now > spinAfterRef.current && !map.isMoving() && !prefersStill()) {
        const { lng, lat } = map.getCenter();
        map.jumpTo({ center: [lng + DEGREES_PER_SECOND * seconds, lat] });
      }
      frame = requestAnimationFrame(spin);
    };
    let frame = requestAnimationFrame(spin);

    // 畫框大小改變時，重新把地球置中
    const refit = () => {
      if (isFlyingRef.current) return;
      const next = paddingFor(frameRef.current);
      map.easeTo({ padding: next, zoom: globeZoom(next, map.getCenter().lat), duration: prefersStill() ? 0 : 500 });
    };
    const observer = new ResizeObserver(refit);
    if (frameRef.current) observer.observe(frameRef.current);
    window.addEventListener('resize', refit);

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('resize', refit);
      finishRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (shownThemeRef.current === theme) return;
    shownThemeRef.current = theme;
    mapRef.current?.setStyle(globeStyle(theme));
  }, [theme]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const markers = pins.map(({ point, label, color }) => {
      const element = document.createElement('div');
      element.className = 'globe-pin';
      if (color) element.style.backgroundColor = color;
      const name = document.createElement('span');
      name.textContent = label;
      element.append(name);
      return new maplibregl.Marker({ element, opacityWhenCovered: '0' }).setLngLat(toLngLat(point)).addTo(map);
    });
    const stop = keepLabelsApart(map, markers);
    return () => {
      stop();
      markers.forEach((marker) => marker.remove());
    };
  }, [pins]);

  useImperativeHandle(ref, () => ({
    flyTo: (destination, onApproach, onArrive) => {
      const map = mapRef.current;
      if (!map) {
        onArrive();
        return;
      }
      isFlyingRef.current = true;
      map.stop();
      preloadTiles(map, destination);

      const { lng, lat } = map.getCenter();
      const turn = ((((destination.point.lng - lng + 180) % 360) + 360) % 360) - 180; // 往近的那一邊轉
      const start = { zoom: map.getZoom() - latitudeZoom(lat), pitch: map.getPitch(), bearing: map.getBearing() };
      const endZoom = destination.zoom - latitudeZoom(destination.point.lat);
      const padding = paddingFor(frameRef.current);

      // 不用 map.flyTo：它會先拉遠再拉近，畫框也沒辦法跟著同一個倍率放大
      const moveTo = (t: number) => {
        const zoom = mix(start.zoom, endZoom, easeInOut(t));
        const turned = 1 - (1 - easeInOut(clamp(t / 0.7))) ** 2; // 靠近地面前先轉到目的地上空
        const centered = easeInOut(clamp(t / 0.6));
        const tilted = easeInOut(clamp((t - 0.4) / 0.6));
        const nextLat = mix(lat, destination.point.lat, turned);
        const next = {
          top: mix(padding.top, 0, centered),
          right: mix(padding.right, 0, centered),
          bottom: mix(padding.bottom, 0, centered),
          left: mix(padding.left, 0, centered),
        };
        map.jumpTo({
          center: [lng + turn * turned, nextLat],
          zoom: zoom + latitudeZoom(nextLat),
          pitch: mix(start.pitch, 45, tilted),
          bearing: mix(start.bearing, -12, tilted),
          padding: next,
        });
        onApproach({
          scale: 2 ** (zoom - start.zoom),
          x: (next.left + innerWidth - next.right) / 2,
          y: (next.top + innerHeight - next.bottom) / 2,
        });
      };

      let frame = 0;
      const finish = () => {
        if (finishRef.current !== finish) return;
        finishRef.current = null;
        cancelAnimationFrame(frame);
        clearTimeout(timer);
        moveTo(1);
        onArrive();
      };
      finishRef.current = finish;
      // 用計時器收尾，分頁在背景時動畫停住也不會卡在半路
      const timer = setTimeout(finish, prefersStill() ? 0 : FLIGHT_MS);
      if (prefersStill()) return;
      const startedAt = performance.now();
      const step = (now: number) => {
        if (finishRef.current !== finish) return;
        moveTo(clamp((now - startedAt) / FLIGHT_MS));
        frame = requestAnimationFrame(step);
      };
      frame = requestAnimationFrame(step);
    },
    skip: () => finishRef.current?.(),
  }));

  return (
    <>
      <div ref={shadowRef} className="globe-ball is-shadow" />
      <div ref={containerRef} className="globe" />
    </>
  );
});

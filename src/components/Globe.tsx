import React, { useEffect, useImperativeHandle, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import maplibreWorkerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { Destination, Point, TAIWAN } from '../data/destination';
import { globeStyle } from '../data/globeStyle';
import { Theme } from '../data/useTheme';

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const FLIGHT_MS = 3200;
const DEGREES_PER_SECOND = 5;
const RESUME_SPIN_MS = 2500; // 手動轉動後，隔一段時間再繼續自轉
const WIDE_SCREEN = 800; // 要和 globe.css 的寬度一致

const prefersStill = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const toLngLat = ({ lat, lng }: Point): [number, number] => [lng, lat];

export interface GlobeHandle {
  flyTo: (destination: Destination, onArrive: () => void) => void;
  /** 立刻結束飛行，停在目的地。 */
  skip: () => void;
}

export interface GlobePin {
  id: string;
  point: Point;
  label: string;
}

interface GlobeProps {
  theme: Theme;
  pins: GlobePin[];
  /** 會遮住地球的面板，地球置中在剩下的空間。 */
  panelRef: React.RefObject<HTMLElement | null>;
}

type Padding = Required<maplibregl.PaddingOptions>;

/** 預留面板的位置：寬螢幕在左側，手機在下方。 */
function paddingFor(panel: HTMLElement | null): Padding {
  const padding = { top: 0, right: 0, bottom: 0, left: 0 };
  if (!panel) return padding;
  // 用 offset 而不是 getBoundingClientRect，才不會量到動畫途中的位置
  if (innerWidth >= WIDE_SCREEN) padding.left = panel.offsetLeft + panel.offsetWidth;
  else {
    padding.bottom = innerHeight - panel.offsetTop;
    padding.top = 56; // 上方的切換鈕
  }
  return padding;
}

/** 讓地球剛好放進可用空間的縮放值。地球大小會隨緯度改變，要一併修正。 */
function globeZoom(padding: Padding, lat: number): number {
  const width = innerWidth - padding.left;
  const height = innerHeight - padding.top - padding.bottom;
  const radius = Math.max(110, Math.min(width * 0.43, height * 0.41));
  return Math.log2((radius * 2 * Math.PI * Math.cos(lat * (Math.PI / 180))) / 512);
}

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

/** 開場的地球。不支援 WebGL 時只會留白，flyTo 會直接抵達。 */
export const Globe = React.forwardRef<GlobeHandle, GlobeProps>(({ theme, pins, panelRef }, ref) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const isFlyingRef = useRef(false);
  const spinAfterRef = useRef(0);
  const shownThemeRef = useRef(theme);
  const finishRef = useRef<(() => void) | null>(null);

  // 地圖只建立一次，主題和標記由下面的 effect 更新
  useEffect(() => {
    let map: maplibregl.Map;
    const padding = paddingFor(panelRef.current);
    try {
      map = new maplibregl.Map({
        container: containerRef.current!,
        style: globeStyle(shownThemeRef.current),
        center: toLngLat(TAIWAN),
        zoom: globeZoom(padding, TAIWAN.lat),
        attributionControl: { compact: true },
      });
    } catch (err) {
      console.warn('無法顯示地球：', err);
      return;
    }
    mapRef.current = map;
    map.setPadding(padding);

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

    // 面板內容或視窗大小改變時，重新把地球置中
    const refit = () => {
      if (isFlyingRef.current) return;
      const next = paddingFor(panelRef.current);
      map.easeTo({ padding: next, zoom: globeZoom(next, map.getCenter().lat), duration: prefersStill() ? 0 : 500 });
    };
    const observer = new ResizeObserver(refit);
    if (panelRef.current) observer.observe(panelRef.current);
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
    const markers = pins.map(({ point, label }) => {
      const element = document.createElement('div');
      element.className = 'globe-pin';
      const name = document.createElement('span');
      name.textContent = label;
      element.append(name);
      return new maplibregl.Marker({ element, opacityWhenCovered: '0' }).setLngLat(toLngLat(point)).addTo(map);
    });
    return () => markers.forEach((marker) => marker.remove());
  }, [pins]);

  useImperativeHandle(ref, () => ({
    flyTo: (destination, onArrive) => {
      const map = mapRef.current;
      if (!map) {
        onArrive();
        return;
      }
      isFlyingRef.current = true;
      preloadTiles(map, destination);
      const camera = {
        center: toLngLat(destination.point),
        zoom: destination.zoom,
        pitch: 45,
        bearing: -12,
        padding: { top: 0, right: 0, bottom: 0, left: 0 },
      };
      const finish = () => {
        if (finishRef.current !== finish) return;
        finishRef.current = null;
        clearTimeout(timer);
        map.jumpTo(camera);
        onArrive();
      };
      finishRef.current = finish;
      // 用計時器收尾，動畫被中斷也不會卡在半路
      const timer = setTimeout(finish, prefersStill() ? 0 : FLIGHT_MS + 100);
      if (!prefersStill()) map.flyTo({ ...camera, duration: FLIGHT_MS, curve: 1.3 });
    },
    skip: () => finishRef.current?.(),
  }));

  return <div ref={containerRef} className="globe" />;
});

import React, { useEffect, useRef, useState } from 'react';
import * as maplibregl from 'maplibre-gl';
import { FoundPlace, SpotInput } from '../data/tripApi';
import { parsePoint, Point } from '../data/destination';
import { INK, MAPLIBRE_STYLE_URL } from './GoogleMapsRouteMap';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { RefreshCw } from 'lucide-react';

type PlaceFields = Pick<SpotInput, 'address' | 'mapUrl'>;

const LOOKUP_DELAY = 800; // 停止輸入多久後才查詢
const PASTE_HINT = '在 Google 地圖找到地點，按「分享」複製連結後貼上';

// 從手機分享時，連結前面常常還有店名
export const urlIn = (text: string) => text.match(/https?:\/\/\S+/)?.[0];

/** 一格輸入拆成試算表的兩欄：連結和座標存成地圖連結，其他文字當作地址 */
export function toPlaceFields(text: string, place?: FoundPlace): PlaceFields {
  const url = urlIn(text);
  if (url) return { mapUrl: url, address: place?.address || '' };
  const point = place && parsePoint(text);
  if (point) return { mapUrl: `https://www.google.com/maps/search/?api=1&query=${point.lat},${point.lng}`, address: place.address };
  return { mapUrl: '', address: text.trim() };
}

const MiniMap: React.FC<{ point: Point }> = ({ point: { lat, lng } }) => {
  const boxRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const map = new maplibregl.Map({ container: boxRef.current!, style: MAPLIBRE_STYLE_URL, center: [lng, lat], zoom: 15, attributionControl: false });
    map.scrollZoom.disable(); // 才能繼續捲動表單
    new maplibregl.Marker({ color: INK }).setLngLat([lng, lat]).addTo(map);
    return () => map.remove();
  }, [lat, lng]);
  return <div ref={boxRef} className="h-40 border border-line" />;
};

type Lookup = { status: 'saved' | 'empty' | 'loading' | 'missing' } | { status: 'found'; place: FoundPlace } | { status: 'error'; message: string };

interface PlaceFieldProps {
  label: string;
  defaultText: string;
  savedPoint: Point | null; // 上次存檔時的位置
  savedAddress: string;
  onLocate: (text: string) => Promise<FoundPlace | null>;
  onChange: (text: string, place?: FoundPlace) => void; // 查到位置後會再呼叫一次，帶上 place
}

/** 地點：貼 Google 地圖連結、地址或座標都可以，查到後用小地圖讓使用者確認 */
export const PlaceField: React.FC<PlaceFieldProps> = ({ label, defaultText, savedPoint, savedAddress, onLocate, onChange }) => {
  const [text, setText] = useState(defaultText);
  const [lookup, setLookup] = useState<Lookup>({ status: 'saved' });
  const latest = useRef(0);
  const timer = useRef(0);
  useEffect(
    () => () => {
      latest.current++; // 關閉表單後，忽略還在路上的結果
      clearTimeout(timer.current);
    },
    []
  );

  const change = (next: string) => {
    const request = ++latest.current;
    clearTimeout(timer.current);
    setText(next);
    onChange(next);
    if (!next.trim()) return setLookup({ status: 'empty' });
    setLookup({ status: 'loading' });
    timer.current = window.setTimeout(async () => {
      try {
        const place = await onLocate(urlIn(next) || next.trim());
        if (request !== latest.current) return;
        setLookup(place ? { status: 'found', place } : { status: 'missing' });
        if (place) onChange(next, place);
      } catch (err) {
        if (request === latest.current) setLookup({ status: 'error', message: err instanceof Error ? err.message : '查詢失敗' });
      }
    }, LOOKUP_DELAY);
  };

  const isGuess = lookup.status === 'saved' && !text; // 沒填地點，之前是用名稱找的
  const point = lookup.status === 'found' ? lookup.place : lookup.status === 'saved' ? savedPoint : null;

  let message = PASTE_HINT;
  if (lookup.status === 'loading') message = '正在找位置…';
  else if (lookup.status === 'found') message = lookup.place.isExact ? lookup.place.address : `只找到相近的位置，請確認：${lookup.place.address}`;
  else if (lookup.status === 'missing') message = `找不到這個位置。${PASTE_HINT}`;
  else if (lookup.status === 'error') message = `${lookup.message}。仍然可以儲存，只是沒辦法先確認位置`;
  else if (point) message = isGuess ? '目前是用名稱找到這裡，位置對嗎？不對的話請貼上 Google 地圖的分享連結' : savedAddress;
  else if (lookup.status === 'saved' && text) message = `找不到這個位置。${PASTE_HINT}`;

  return (
    <div className="space-y-2">
      <label className="block">
        <span className="block text-small text-muted-foreground">{label}</span>
        <Input type="text" placeholder="貼上 Google 地圖分享連結，或輸入地址" value={text} onChange={(e) => change(e.target.value)} />
      </label>
      {message && (
        <p role="status" className="flex items-start gap-1.5 text-small text-muted-foreground break-words">
          {lookup.status === 'loading' && <RefreshCw className="w-4 h-4 mt-[3px] shrink-0 animate-spin" />}
          <span className="min-w-0">{message}</span>
        </p>
      )}
      {point && <MiniMap point={point} />}
      {isGuess && point && (
        <Button type="button" variant="outline" onClick={() => change(`${point.lat}, ${point.lng}`)}>
          就是這裡
        </Button>
      )}
    </div>
  );
};

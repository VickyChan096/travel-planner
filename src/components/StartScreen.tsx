import React, { useEffect, useLayoutEffect, useRef } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Destination } from '../data/destination';
import { useTheme } from '../data/useTheme';
import { Approach, Globe, GlobeHandle, GlobePin } from './Globe';
import './globe.css';

interface StartScreenProps {
  children: React.ReactNode; // 面板內容：連接或旅行清單
  isPanelOpen: boolean;
  pins: GlobePin[];
  destination: Destination | null; // 有值時就起飛
  message: string; // 等待或飛行時顯示
  isFadingOut: boolean; // 已經抵達，正在露出後面的行程頁
  onArrive: () => void;
}

/** 地圖授權要求標示出處，不能拿掉。 */
const MapCredit: React.FC<{ className: string }> = ({ className }) => (
  <p className={className}>
    <a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a>{' '}
    <a href="https://www.openmaptiles.org/" target="_blank" rel="noreferrer">© OpenMapTiles</a>{' '}
    <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap</a>
  </p>
);

/** 只露出畫框範圍內的地球。四個值是到畫面四邊的距離。 */
function setOpening(view: HTMLElement, top: number, right: number, bottom: number, left: number) {
  Object.entries({ top, right, bottom, left }).forEach(([side, value]) => view.style.setProperty(`--${side}`, `${value}px`));
}

/** 開場畫面：一本攤開的手札，左頁是面板，右頁的畫框裡有地球。選好旅行後，鏡頭穿過畫框飛到目的地。 */
export const StartScreen: React.FC<StartScreenProps> = ({
  children,
  isPanelOpen,
  pins,
  destination,
  message,
  isFadingOut,
  onArrive,
}) => {
  const { theme, toggle } = useTheme();
  const globeRef = useRef<GlobeHandle>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const coordsRef = useRef<HTMLParagraphElement>(null);
  const viewRef = useRef<HTMLDivElement>(null);
  const hasTakenOffRef = useRef(false);
  const isFlying = Boolean(destination);

  // 地圖鋪滿畫面，再裁成畫框的大小。放大時只改裁切範圍，地圖不用重設尺寸
  useLayoutEffect(() => {
    const fit = () => {
      if (hasTakenOffRef.current) return;
      const { top, right, bottom, left } = frameRef.current!.getBoundingClientRect();
      setOpening(viewRef.current!, top, innerWidth - right, innerHeight - bottom, left);
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(frameRef.current!);
    window.addEventListener('resize', fit);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, []);

  const takeOff = (onStart: (onApproach: (approach: Approach) => void) => void) => {
    const card = cardRef.current!;
    const layers = [card, propsRef.current!]; // 手札和壓在上面的物品要一起放大
    const box = frameRef.current!.getBoundingClientRect();
    const cardBox = card.getBoundingClientRect();
    const centerX = box.left + box.width / 2;
    const centerY = box.top + box.height / 2;
    hasTakenOffRef.current = true;
    for (const { style } of layers) style.transformOrigin = `${centerX - cardBox.left}px ${centerY - cardBox.top}px`;

    onStart(({ scale, x, y }) => {
      const halfWidth = (box.width / 2) * scale;
      const halfHeight = (box.height / 2) * scale;
      const sides = [y - halfHeight, innerWidth - x - halfWidth, innerHeight - y - halfHeight, x - halfWidth] as const;
      const isInside = sides.every((side) => side <= 0); // 畫框的四邊都離開畫面了
      setOpening(viewRef.current!, ...(isInside ? ([0, 0, 0, 0] as const) : sides));
      for (const { style } of layers) {
        style.visibility = isInside ? 'hidden' : '';
        style.transform = `translate(${x - centerX}px, ${y - centerY}px) scale(${scale})`;
      }
    });
  };

  // 飛行途中資料更新時不重飛，所以只看有沒有目的地
  useEffect(() => {
    if (destination) takeOff((onApproach) => globeRef.current?.flyTo(destination, onApproach, onArrive));
  }, [isFlying]);

  return (
    <div className={`start-screen font-body text-body text-ink ${isFlying ? 'is-flying' : ''} ${isFadingOut ? 'is-leaving' : ''}`}>
      <div ref={cardRef} className="start-card">
        <main className="start-panel" inert={!isPanelOpen}>
          <div className="start-panel-content">
            {isPanelOpen ? children : <p className="font-display text-title font-black text-balance">{message}</p>}
          </div>
        </main>
        <div ref={frameRef} className="start-frame" />

        <p ref={coordsRef} className="start-coords" aria-hidden="true" />
        <MapCredit className="start-credit" />
        <div className="start-imprint" aria-hidden="true">
          <span className="start-barcode" />
          <span>{new Date().toLocaleDateString('zh-TW')}</span>
        </div>
      </div>

      {/* 白天和夜晚只換地球這一塊，手札和背景不變 */}
      <div ref={viewRef} className="start-view" data-theme={theme}>
        <div className="stars" aria-hidden="true" />
        <Globe ref={globeRef} theme={theme} pins={pins} frameRef={frameRef} coordsRef={coordsRef} />
        <MapCredit className="flight-credit" />
      </div>

      {/* 壓在手札上的真實物品，會蓋到地球，所以疊在最上面 */}
      <div ref={propsRef} className="start-props" aria-hidden="true">
        <div className="start-sunglasses"><span /></div>
      </div>

      <button
        type="button"
        onClick={toggle}
        className="start-theme w-11 h-11 rounded-button flex items-center justify-center text-muted-foreground hover:text-ink cursor-pointer"
        title={theme === 'day' ? '切換成夜晚' : '切換成白天'}
        aria-label={theme === 'day' ? '切換成夜晚' : '切換成白天'}
      >
        {theme === 'day' ? <Moon className="w-5 h-5" strokeWidth={1.5} /> : <Sun className="w-5 h-5" strokeWidth={1.5} />}
      </button>

      {!isPanelOpen && !isFadingOut && (
        <button
          type="button"
          disabled={!isFlying}
          data-theme={theme}
          onClick={() => globeRef.current?.skip()}
          className="absolute inset-0 z-20 w-full flex items-end justify-center pb-10 cursor-pointer disabled:cursor-default"
        >
          <span role="status" className="start-caption px-6 py-3 bg-invert text-on-invert font-display text-note font-black">
            {message}
            {isFlying && <span className="block font-body text-small font-normal">點一下跳過</span>}
          </span>
        </button>
      )}
    </div>
  );
};

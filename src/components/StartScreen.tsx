import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { Destination } from '../data/destination';
import { useTheme } from '../data/useTheme';
import { Approach, Globe, GlobeHandle, GlobePin } from './Globe';
import { Button } from '@/components/ui/button';
import { landing } from '../data/landing';
import './globe.css';

interface StartScreenProps {
  children: React.ReactNode; // 面板內容：連接或旅行清單
  isPanelOpen: boolean;
  pins: GlobePin[];
  destination: Destination | null; // 有值時就起飛
  message: string; // 等待或飛行時顯示
  isFadingOut: boolean; // 已經抵達，正在露出後面的行程頁
  onArrive: () => void;
  /** 開場畫面完全淡掉了，可以移除 */
  onLeft: () => void;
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

const LAND_MS = 800; // 抵達後縮進行程頁地圖框的時間
const FADE_MS = 450; // 最後淡掉的時間，要和 globe.css 一致

/** 開場畫面：一本攤開的手札，左頁是面板，右頁的畫框裡有地球。選好旅行後，鏡頭穿過畫框飛到目的地。 */
export const StartScreen: React.FC<StartScreenProps> = ({
  children,
  isPanelOpen,
  pins,
  destination,
  message,
  isFadingOut,
  onArrive,
  onLeft,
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
  const [handoff, setHandoff] = useState<'off' | 'shrinking' | 'fading'>('off');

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

  // 抵達後地圖不動，畫面縮進行程頁的地圖框（兩邊都只看到海），等行程頁的地圖畫好再淡掉，
  // 接著行程頁的地圖從太平洋飛到第一天。找不到地圖框（例如手機）就直接淡出
  useLayoutEffect(() => {
    if (!isFadingOut) return;
    const timers: number[] = [];
    const later = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
    // 淡完才讓行程頁的地圖出發，兩張地圖不會同時在動
    const leave = () => {
      later(FADE_MS, () => {
        landing.finish();
        onLeft();
      });
    };
    const target = document.querySelector<HTMLElement>('[data-landing-map]');
    const box = target?.getBoundingClientRect();
    const fits = box && box.width > 0 && box.top >= 0 && box.top < innerHeight - 120; // 地圖框的上半部要在畫面裡
    if (!landing.isPending() || !target || !fits) {
      leave();
      return () => timers.forEach(clearTimeout);
    }

    setHandoff('shrinking');
    // 行程頁的地圖先擺成地圖框中心看過去的鏡頭，縮進去時兩邊看起來一樣
    const camera = globeRef.current?.cameraAt(box.left + box.width / 2, box.top + box.height / 2);
    if (camera) landing.place(camera);
    const sides = [box.top, innerWidth - box.right, Math.max(0, innerHeight - target.parentElement!.getBoundingClientRect().bottom), box.left] as const; // 地圖比外框高，底部以外框為準
    let startedAt = 0;
    let frame = 0;
    const step = (now: number) => {
      startedAt ||= now;
      const t = Math.min(1, (now - startedAt) / LAND_MS);
      const eased = t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2;
      setOpening(viewRef.current!, ...(sides.map((side) => side * eased) as [number, number, number, number]));
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);

    // 縮完後，等行程頁的地圖畫好（最多再等 2.5 秒）才淡掉
    let waited = 0;
    const fadeWhenReady = () => {
      if ('ready' in target.dataset || waited >= 2500) {
        setHandoff('fading');
        leave();
      } else {
        waited += 100;
        later(100, fadeWhenReady);
      }
    };
    later(LAND_MS, fadeWhenReady);
    return () => {
      cancelAnimationFrame(frame);
      timers.forEach(clearTimeout);
    };
  }, [isFadingOut]);

  // 飛行途中資料更新時不重飛，所以只看有沒有目的地
  useEffect(() => {
    if (!destination) return;
    // 桌機上，行程頁的地圖就在畫面裡：抵達後交接給它，由它轉正、拉遠到第一天
    const handsOff = matchMedia('(min-width: 1100px)').matches && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (handsOff) landing.start();
    takeOff((onApproach) => globeRef.current?.flyTo(destination, onApproach, onArrive));
  }, [isFlying]);

  return (
    <div
      className={`start-screen font-body text-body text-ink ${isFlying ? 'is-flying' : ''} ${isFadingOut ? 'is-leaving' : ''} ${handoff !== 'off' ? 'is-landing' : ''}`}
      style={handoff === 'shrinking' ? { opacity: 1 } : undefined}
    >
      <div ref={cardRef} className="start-card">
        <div className="start-pages" aria-hidden="true" />
        <div className="start-tabs" aria-hidden="true" />
        <div className="start-photo" aria-hidden="true" />
        <main className="start-panel" inert={!isPanelOpen}>
          <div className="start-panel-content">
            <div className="start-margin" aria-hidden="true">
              <span className="start-margin-line" />
              <span className="start-margin-text">Bon voyage</span>
            </div>
            {isPanelOpen && children}
          </div>
          {!isPanelOpen && <p className="start-message font-display text-title font-black text-balance"><Message text={message} /></p>}
        </main>
        <div ref={frameRef} className="start-frame" />

        <p ref={coordsRef} className="start-coords" aria-hidden="true" />
        <MapCredit className="start-credit" />
      </div>

      {/* 白天和夜晚只換地球這一塊，手札和背景不變 */}
      <div ref={viewRef} className="start-view" data-theme={theme}>
        <div className="stars" aria-hidden="true" />
        <Globe ref={globeRef} theme={theme} pins={pins} focus={pins[0]?.point} frameRef={frameRef} coordsRef={coordsRef} />
        <MapCredit className="flight-credit" />
      </div>

      {/* 壓在手札上的真實物品，會蓋到地球，所以疊在最上面 */}
      <div ref={propsRef} className="start-props" aria-hidden="true">
        <div className="start-sunglasses" />
      </div>

      <Button
        type="button"
        onClick={toggle}
        variant="ghost"
        size="icon"
        className="start-theme text-muted-foreground"
        title={theme === 'day' ? '切換成夜晚' : '切換成白天'}
        aria-label={theme === 'day' ? '切換成夜晚' : '切換成白天'}
      >
        {theme === 'day' ? <Moon strokeWidth={1.5} /> : <Sun strokeWidth={1.5} />}
      </Button>

      {!isPanelOpen && !isFadingOut && (
        <button
          type="button"
          disabled={!isFlying}
          data-theme={theme}
          onClick={() => globeRef.current?.skip()}
          className="absolute inset-0 z-20 w-full flex items-end justify-center pb-10 cursor-pointer disabled:cursor-default"
        >
          <span role="status" className="start-caption px-6 py-3 bg-invert text-on-invert font-display text-note font-black">
            <Message text={message} />
            {isFlying && <span className="block font-body text-small font-normal">點一下跳過</span>}
          </span>
        </button>
      )}
    </div>
  );
};

/** 等待中的訊息（以「…」結尾）把三個點換成依序亮起的動畫 */
function Message({ text }: { text: string }) {
  if (!text.endsWith('…')) return <>{text}</>;
  return (
    <>
      {text.slice(0, -1)}
      <span className="loading-dots" aria-label="…">
        <span />
        <span />
        <span />
      </span>
    </>
  );
}

import React, { useEffect, useRef } from 'react';
import { Moon, Sun, SunMoon } from 'lucide-react';
import { Destination } from '../data/destination';
import { useTheme } from '../data/useTheme';
import { Globe, GlobeHandle, GlobePin } from './Globe';
import './globe.css';

const THEME_OPTIONS = [
  { value: 'auto', label: '依時間切換', Icon: SunMoon },
  { value: 'day', label: '白天', Icon: Sun },
  { value: 'night', label: '夜晚', Icon: Moon },
] as const;

interface StartScreenProps {
  children: React.ReactNode; // 面板內容：連接或旅行清單
  isPanelOpen: boolean;
  pins: GlobePin[];
  destination: Destination | null; // 有值時就起飛
  message: string; // 等待或飛行時顯示
  isFadingOut: boolean; // 已經抵達，正在露出後面的行程頁
  onArrive: () => void;
}

/** 開場畫面：地球在背景，選好旅行後飛到目的地。 */
export const StartScreen: React.FC<StartScreenProps> = ({
  children,
  isPanelOpen,
  pins,
  destination,
  message,
  isFadingOut,
  onArrive,
}) => {
  const { theme, choice, choose } = useTheme();
  const globeRef = useRef<GlobeHandle>(null);
  const panelRef = useRef<HTMLElement>(null);
  const isFlying = Boolean(destination);

  // 彈出視窗掛在 body 上，所以主題也要設在最外層。其他頁面還沒有夜間模式，離開時還原
  useEffect(() => {
    if (isFadingOut) return;
    document.documentElement.dataset.theme = theme;
    return () => {
      delete document.documentElement.dataset.theme;
    };
  }, [theme, isFadingOut]);

  // 飛行途中資料更新時不重飛，所以只看有沒有目的地
  useEffect(() => {
    if (destination) globeRef.current?.flyTo(destination, onArrive);
  }, [isFlying]);

  return (
    <div className={`start-screen font-body text-body text-ink bg-page ${isFadingOut ? 'is-leaving' : ''}`} data-theme={theme}>
      <div className="stars" aria-hidden="true" />
      <Globe ref={globeRef} theme={theme} pins={pins} panelRef={panelRef} />

      <div
        role="group"
        aria-label="外觀"
        className="absolute z-30 top-3 right-3 flex p-[3px] bg-page border border-line-strong rounded-button"
      >
        {THEME_OPTIONS.map(({ value, label, Icon }) => (
          <button
            key={value}
            type="button"
            aria-pressed={choice === value}
            aria-label={label}
            title={label}
            onClick={() => choose(value)}
            className={`w-10 h-10 rounded-button flex items-center justify-center cursor-pointer ${
              choice === value ? 'bg-invert text-on-invert' : 'hover:bg-subtle'
            }`}
          >
            <Icon className="w-[18px] h-[18px]" />
          </button>
        ))}
      </div>

      <main ref={panelRef} className="start-panel bg-page border-t-[3px] border-line-strong" inert={!isPanelOpen}>
        {children}
      </main>

      {!isPanelOpen && !isFadingOut && (
        <button
          type="button"
          disabled={!isFlying}
          onClick={() => globeRef.current?.skip()}
          className="absolute inset-0 z-20 w-full flex items-end justify-center pb-10 cursor-pointer disabled:cursor-default"
        >
          <span role="status" className="px-6 py-3 bg-invert text-on-invert font-display text-note font-black">
            {message}
            {isFlying && <span className="block font-body text-small font-normal">點一下跳過</span>}
          </span>
        </button>
      )}
    </div>
  );
};

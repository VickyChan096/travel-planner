// 地球開場的獨立 demo，使用假資料，不會連到試算表，也不會被打包上線。
// 開啟方式：npx vite --host --port 3100，再到 /demo/globe.html
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ChevronRight, LocateFixed, Moon, Plus, RefreshCw, Sun, SunMoon } from 'lucide-react';
import 'maplibre-gl/dist/maplibre-gl.css';
import '../src/tokens.css';
import './globe.css';
import { Globe, GlobeHandle } from './Globe';
import type { Theme } from './mapStyle';
import { DemoTrip, parsePoint, targetOf, TargetSource } from './place';

const SAMPLE_TRIPS: DemoTrip[] = [
  { id: 'tokyo', name: '東京跨年', dates: '12/29 – 1/3', destination: '東京', point: { lat: 35.6812, lng: 139.7671 }, spots: [] },
  {
    id: 'tainan',
    name: '台南吃三天',
    dates: '2/12 – 2/14',
    destination: '台南',
    point: null,
    spots: [{ lat: 22.9971, lng: 120.2025 }, { lat: 22.9908, lng: 120.2033 }, { lat: 23.0016, lng: 120.1606 }],
  },
  { id: 'iceland', name: '冰島追極光', dates: '3/6 – 3/15', destination: '雷克雅維克', point: { lat: 64.1466, lng: -21.9426 }, spots: [] },
  { id: 'someday', name: '還沒決定去哪', dates: '日期未定', destination: '', point: null, spots: [] },
];

const SOURCE_TEXT: Record<TargetSource, string> = {
  input: '依照輸入的座標',
  spots: '依照行程地點的中心',
  fallback: '沒有座標，先到台灣',
};

type Step = 'connect' | 'trips' | 'new' | 'flying' | 'arrived';
type ThemeChoice = 'auto' | Theme;

const THEME_OPTIONS = [
  { value: 'auto', label: '依時間切換', Icon: SunMoon },
  { value: 'day', label: '白天', Icon: Sun },
  { value: 'night', label: '夜晚', Icon: Moon },
] as const;

const themeNow = (): Theme => {
  const hour = new Date().getHours();
  return hour >= 6 && hour < 18 ? 'day' : 'night';
};

function useTheme() {
  const [choice, setChoice] = useState<ThemeChoice>('auto');
  const [clock, setClock] = useState(themeNow);
  useEffect(() => {
    const timer = setInterval(() => setClock(themeNow()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return { theme: choice === 'auto' ? clock : choice, choice, setChoice };
}

const ConnectForm: React.FC<{ onConnect: (isGuest: boolean) => void }> = ({ onConnect }) => {
  const [isGuest, setIsGuest] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setIsBusy(true);
    setTimeout(() => onConnect(isGuest), 900); // 模擬等待試算表回應
  };

  return (
    <form onSubmit={submit}>
      <h1>{isGuest ? '加入旅行' : '下一站，去哪裡？'}</h1>
      <p className="lead">{isGuest ? '輸入旅伴給你的邀請碼' : '連接你的 Google 試算表，開始規劃'}</p>
      {!isGuest && (
        <label>
          網頁應用程式網址
          <input type="text" inputMode="url" autoComplete="off" placeholder="https://script.google.com/macros/s/…/exec" />
        </label>
      )}
      <label key={String(isGuest)}>
        {isGuest ? '邀請碼' : '通行碼'}
        <input type="text" autoComplete="off" />
      </label>
      <button className="primary" disabled={isBusy}>
        {isBusy && <RefreshCw className="spinning" size={18} />}
        {isBusy ? '連接中…' : '開始使用'}
      </button>
      <button type="button" className="quiet" disabled={isBusy} onClick={() => setIsGuest(!isGuest)}>
        {isGuest ? '改看主人的流程' : '改看旅伴的流程'}
      </button>
      <p className="note">這是 demo，欄位可以留空，不會送出任何資料。</p>
    </form>
  );
};

interface NewTripFormProps {
  onPreview: GlobeHandle['lookAt'];
  onCancel: () => void;
  onSave: (trip: DemoTrip) => void;
}

const NewTripForm: React.FC<NewTripFormProps> = ({ onPreview, onCancel, onSave }) => {
  const [name, setName] = useState('');
  const [destination, setDestination] = useState('');
  const [coordinates, setCoordinates] = useState('');
  const { point, error } = parsePoint(coordinates);

  const changeCoordinates = (text: string) => {
    setCoordinates(text);
    const next = parsePoint(text).point;
    if (next) onPreview(next);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (error) return;
    onSave({ id: String(Date.now()), name: name.trim(), dates: '日期未定', destination: destination.trim(), point, spots: [] });
  };

  return (
    <form onSubmit={submit}>
      <h1>新增旅行</h1>
      <label>
        旅行名稱
        <input type="text" required value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        目的地
        <input type="text" value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="例如：京都" />
      </label>
      <label>
        目的地座標（選填）
        <input
          type="text"
          value={coordinates}
          onChange={(e) => changeCoordinates(e.target.value)}
          placeholder="35.0116, 135.7681"
          autoComplete="off"
          aria-invalid={Boolean(error)}
          aria-describedby="coordinates-hint"
        />
      </label>
      <p id="coordinates-hint" className={error ? 'hint error' : 'hint'} aria-live="polite">
        {error && <i aria-hidden="true">!</i>}
        {error || (point ? `緯度 ${point.lat}，經度 ${point.lng}` : '可以貼「緯度, 經度」或完整的 Google Maps 網址')}
      </p>
      <div className="row">
        <button type="button" className="secondary" onClick={onCancel}>
          取消
        </button>
        <button className="primary" disabled={Boolean(error)}>
          新增
        </button>
      </div>
    </form>
  );
};

function Demo() {
  const { theme, choice, setChoice } = useTheme();
  const [step, setStep] = useState<Step>('connect');
  const [trips, setTrips] = useState(SAMPLE_TRIPS);
  const [current, setCurrent] = useState<DemoTrip | null>(null);
  const [isGuest, setIsGuest] = useState(false);
  const [hasGlobe, setHasGlobe] = useState(true);
  const globe = useRef<GlobeHandle>(null);
  const panel = useRef<HTMLElement>(null);

  const pins = useMemo(() => {
    const shown = current ? [current] : step === 'connect' ? [] : trips;
    return shown
      .map((trip) => ({ trip, target: targetOf(trip) }))
      .filter(({ target }) => target.source !== 'fallback')
      .map(({ trip, target }) => ({ id: trip.id, point: target.point, label: trip.destination || trip.name }));
  }, [step, trips, current]);

  const depart = (trip: DemoTrip) => {
    const { point, source } = targetOf(trip);
    setCurrent(trip);
    setStep('flying');
    globe.current?.flyTo(point, source === 'fallback' ? 6.6 : 12, () => setStep('arrived'));
  };

  const backToGlobe = (next: Step) => {
    setStep(next);
    setCurrent(null);
    requestAnimationFrame(() => globe.current?.reset()); // 等卡片出現後再計算地球的位置
  };

  const isPanelOpen = step === 'connect' || step === 'trips' || step === 'new';

  return (
    <div className="stage" data-theme={theme} data-step={step}>
      <div className="stars" aria-hidden="true" />
      {!hasGlobe && <div className="still-globe" aria-hidden="true" />}
      <Globe ref={globe} theme={theme} pins={pins} panelRef={panel} onUnavailable={() => setHasGlobe(false)} />

      <div className="themes" role="group" aria-label="外觀">
        {THEME_OPTIONS.map(({ value, label, Icon }) => (
          <button key={value} type="button" aria-pressed={choice === value} aria-label={label} title={label} onClick={() => setChoice(value)}>
            <Icon size={18} />
          </button>
        ))}
      </div>

      <section ref={panel} className="panel" inert={!isPanelOpen}>
        {step === 'connect' && (
          <ConnectForm
            onConnect={(guest) => {
              setIsGuest(guest);
              if (guest) depart(SAMPLE_TRIPS[0]); // 旅伴只有一趟旅行，直接出發
              else setStep('trips');
            }}
          />
        )}
        {(step === 'trips' || (step === 'flying' && !isGuest)) && (
          <>
            <h1>選一趟旅行出發</h1>
            <ul className="trips">
              {trips.map((trip) => (
                <li key={trip.id}>
                  <button type="button" onClick={() => depart(trip)}>
                    <span>
                      <strong>{trip.name}</strong>
                      <small>{[trip.destination || '未填目的地', trip.dates].join('・')}</small>
                    </span>
                    <ChevronRight size={20} />
                  </button>
                </li>
              ))}
            </ul>
            <button type="button" className="secondary" onClick={() => setStep('new')}>
              <Plus size={18} />
              新增旅行
            </button>
          </>
        )}
        {step === 'new' && (
          <NewTripForm
            onPreview={(point) => globe.current?.lookAt(point)}
            onCancel={() => backToGlobe('trips')}
            onSave={(trip) => {
              setTrips([...trips, trip]);
              setStep('trips');
              globe.current?.lookAt(targetOf(trip).point);
            }}
          />
        )}
      </section>

      {step === 'flying' && (
        <button type="button" className="skip" onClick={() => globe.current?.skip()}>
          <span>
            前往{current?.destination || (current?.point ? current.name : '台灣')}
            <small>點一下跳過</small>
          </span>
        </button>
      )}

      {step === 'arrived' && current && (
        <main className="arrival">
          <button type="button" className="back" onClick={() => backToGlobe(isGuest ? 'connect' : 'trips')}>
            <ArrowLeft size={18} />
            {isGuest ? '重新開始' : '所有旅行'}
          </button>
          <h1>{current.name}</h1>
          <p className="lead">{[current.destination || '未填目的地', current.dates].join('・')}</p>
          <p className="source">
            <LocateFixed size={16} />
            {SOURCE_TEXT[targetOf(current).source]}
          </p>
          <div className="placeholder">行程內容會放在這裡</div>
        </main>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Demo />);

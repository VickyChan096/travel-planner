import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Spot } from '../data/tripApi';
import { hostOf, readNotes, URL_PATTERN } from '../data/spotLinks';
import { placesOf, SpotPlace, timeSlot } from '../data/tripView';
import { buildGoogleMapsUrl } from '../utils/googleMapsUrl';
import { scrollPage } from '../utils/motion';
import { GoogleIcon } from './GoogleIcon';
import { Button, buttonVariants } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { cn } from 'cn';
import { Check, ChevronDown, Copy, Edit3, ExternalLink, MapPin, MapPinOff, Trash2 } from 'lucide-react';

const NoteLink: React.FC<{ url: string; children: React.ReactNode }> = ({ url, children }) => (
  <a href={url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:no-underline">
    {children}
    <ExternalLink className="inline ml-1 w-3.5 h-3.5 align-[-1px]" />
  </a>
);

/** 句子裡的網址變成連結，只顯示網站，不把整串網址攤開 */
const renderNotes = (text: string) =>
  text.split(URL_PATTERN).map((part, i) => (i % 2 ? <NoteLink key={i} url={part}>{hostOf(part)}</NoteLink> : part));

/** 和地圖標記相同的編號；沒有 label 代表備案。 */
export const SpotBadge: React.FC<{ label?: string }> = ({ label }) => (
  <span
    className={`size-7 text-small rounded-full border border-ink flex items-center justify-center shrink-0 font-bold ${
      label ? 'bg-ink text-page' : 'bg-page text-ink'
    }`}
  >
    {label || '備'}
  </span>
);

const FOLDED_LINES = 3;
const FOLD_MS = 300; // 和下面的 duration-300 相同

/** 太長的說明先收成三行，下一行是一條虛線，右邊接「展開」，展開和收起時高度會慢慢變化 */
const Notes: React.FC<{ text: string }> = ({ text }) => {
  const textRef = useRef<HTMLParagraphElement>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [hasDots, setHasDots] = useState(true); // 收起的動畫播完，才把第三行結尾換成「…」
  const [size, setSize] = useState({ full: 0, line: 0 });

  useLayoutEffect(() => {
    const el = textRef.current!;
    const measure = () => setSize({ full: el.scrollHeight, line: parseFloat(getComputedStyle(el).lineHeight) });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [text]);

  useEffect(() => {
    if (isOpen) return setHasDots(false);
    const timer = setTimeout(() => setHasDots(true), FOLD_MS);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const canFold = size.full > size.line * (FOLDED_LINES + 1.5); // 只多一行就直接顯示，不用特地收起來
  const isFolded = canFold && !isOpen;

  const toggle = () => {
    setIsOpen(!isOpen);
    // 收起很長的說明時，回到這個行程的開頭，不會掉到後面的行程
    const card = textRef.current!.closest('article')!;
    const top = card.getBoundingClientRect().top;
    if (isOpen && top < 0) scrollPage(top + window.scrollY - parseFloat(getComputedStyle(card).scrollMarginTop), false);
  };

  return (
    <div>
      <div
        style={canFold ? { height: isFolded ? size.line * FOLDED_LINES : size.full } : undefined}
        className="overflow-hidden transition-[height] duration-300 ease-out motion-reduce:transition-none"
      >
        <p ref={textRef} className={`whitespace-pre-line break-words ${isFolded && hasDots ? 'line-clamp-3' : ''}`}>{renderNotes(text)}</p>
      </div>
      {canFold && (
        <button
          type="button"
          aria-expanded={isOpen}
          onClick={toggle}
          className="group relative mt-1 w-full flex items-center gap-0.5 text-small font-medium text-ink cursor-pointer before:absolute before:-inset-1.5"
        >
          {/* 字用鐵黑才看得出能按；虛線平常淡淡的，滑過時跟字一樣深 */}
          <span className="flex-1 mr-2.5 border-t border-dashed border-muted-foreground/50 group-hover:border-ink transition-colors" />
          {isOpen ? '收起' : '展開'}
          <ChevronDown className={`w-4 h-4 transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`} />
        </button>
      )}
    </div>
  );
};

const isLocated = ({ lat, lng }: SpotPlace) => lat !== null && lng !== null;

const PLACE_ACTIONS = {
  map: { title: '在圖台定位並放大', icon: <MapPin /> },
  google: { title: '在 Google Maps 開啟', icon: <GoogleIcon /> },
};

/** 定位或開 Google 地圖。只有一個地點時直接執行，「A → B」先選要哪一站；地圖上找不到的地點改成去編輯補上位置 */
const PlaceButton: React.FC<{
  action: keyof typeof PLACE_ACTIONS;
  places: SpotPlace[];
  onFocus: (place: SpotPlace) => void;
  onFix: () => void;
}> = ({ action, places, onFocus, onFix }) => {
  const { title, icon } = PLACE_ACTIONS[action];
  const isMap = action === 'map';

  if (places.length === 1) {
    const [place] = places;
    if (!isMap) {
      return (
        <a
          href={buildGoogleMapsUrl(place)}
          target="_blank"
          rel="noopener noreferrer"
          data-slot="button"
          className={buttonVariants({ variant: 'ghost', size: 'icon' })}
          title={title}
          aria-label={title}
        >
          {icon}
        </a>
      );
    }
    const isFound = isLocated(place);
    const label = isFound ? title : '地圖上找不到，補上位置';
    return (
      <Button type="button" onClick={() => (isFound ? onFocus(place) : onFix())} variant="ghost" size="icon" title={label} aria-label={label}>
        {isFound ? icon : <MapPinOff className="text-muted-foreground" />}
      </Button>
    );
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" title={title} aria-label={title} />}>{icon}</DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-72">
        {places.map((place) => {
          if (!isMap) return <DropdownMenuItem key={place.id} render={<a href={buildGoogleMapsUrl(place)} target="_blank" rel="noopener noreferrer" />}>{place.name}</DropdownMenuItem>;
          if (isLocated(place)) return <DropdownMenuItem key={place.id} onClick={() => onFocus(place)}>{place.name}</DropdownMenuItem>;
          return (
            <DropdownMenuItem key={place.id} onClick={onFix}>
              {place.name}
              <span className="ml-auto pl-3 shrink-0 text-muted-foreground">補上位置</span>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

interface SpotCardProps {
  spot: Spot;
  number?: number; // 沒有編號代表備案
  onFocusOnMap: (id: string, lng: number, lat: number) => void;
  onOpenImage: (image: { url: string; title: string }) => void;
  onEdit: (spot: Spot) => void;
  onDelete: (spot: Spot) => void;
}

export const SpotCard: React.FC<SpotCardProps> = ({ spot, number, onFocusOnMap, onOpenImage, onEdit, onDelete }) => {
  const [isCopied, setIsCopied] = useState(false);
  const [isImageBroken, setIsImageBroken] = useState(false);
  const isBackup = number === undefined;
  const hasPhoto = Boolean(spot.image) && !isImageBroken;
  const places = placesOf(spot);
  const time = timeSlot(spot);
  const { text, links } = readNotes(spot);

  const handleCopy = () => {
    navigator.clipboard.writeText(spot.address);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <article
      id={`spot-${spot.id}`}
      data-reveal
      className="scroll-line flex gap-4 py-6 border-t border-line first-of-type:border-t-0 text-body scroll-mt-[calc(var(--app-header-h,0px)+var(--day-pills-h,0px)+12px)] desktop:scroll-mt-[calc(var(--day-pills-h,0px)+88px)]"
    >
      <div className="flex-1 min-w-0 space-y-5">
        <div>
          <p className="tabular-nums">
            {isBackup ? '備案' : `第 ${number} 站`}
            {time && (
              <>
                <span aria-hidden="true" className="mx-2">|</span>
                {time}
              </>
            )}
          </p>
          <h4 className="font-display text-note leading-7 font-black break-words">{spot.name}</h4>
          {spot.address && (
            <button
              type="button"
              onClick={handleCopy}
              className="mt-0.5 text-left text-small text-muted-foreground break-words hover:text-ink cursor-pointer"
              title={isCopied ? '已複製' : '複製地址'}
            >
              {spot.address}
              {isCopied ? <Check className="inline ml-1.5 w-4 h-4 align-[-2px]" /> : <Copy className="inline ml-1.5 w-4 h-4 align-[-2px]" />}
            </button>
          )}
        </div>

        {text && <Notes text={text} />}

        {links.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {links.map(({ name, url }, index) => (
              <a
                key={index}
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                data-slot="button"
                className={cn(buttonVariants({ variant: 'outline' }), 'max-w-full')}
              >
                <span className="truncate">{name || hostOf(url)}</span>
                <ExternalLink />
              </a>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center -ml-[12px] desktop:-ml-[8px]">
          {(['map', 'google'] as const).map((action) => (
            <PlaceButton
              key={action}
              action={action}
              places={places}
              onFocus={({ id, lng, lat }) => onFocusOnMap(id, lng!, lat!)}
              onFix={() => onEdit(spot)}
            />
          ))}
          <Button type="button" onClick={() => onEdit(spot)} variant="ghost" size="icon" title="編輯" aria-label={`編輯${spot.name}`}>
            <Edit3 />
          </Button>
          <Button type="button" onClick={() => onDelete(spot)} variant="ghost" size="icon" title="刪除" aria-label={`刪除${spot.name}`}>
            <Trash2 />
          </Button>
        </div>
      </div>

      {hasPhoto && (
        <button
          type="button"
          data-allow-swipe
          onClick={() => onOpenImage({ url: spot.image, title: spot.name })}
          // 高度跟著左邊的文字，上下緣和卡片內容對齊，每張卡片才不會被照片撐得高低不一；太扁或太長時停在上下限
          className="w-[120px] tablet:w-[184px] min-h-[120px] max-h-[200px] tablet:min-h-[140px] tablet:max-h-[280px] relative shrink-0 self-stretch overflow-hidden bg-subtle cursor-zoom-in"
          aria-label={`放大${spot.name}的照片`}
        >
          <img
            src={spot.image}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setIsImageBroken(true)}
            className="absolute inset-0 w-full h-full object-cover" // 照片本身不撐高度
          />
        </button>
      )}
    </article>
  );
};

import React, { useState } from 'react';
import { Spot } from '../data/tripApi';
import { stayText } from '../data/tripView';
import { buildGoogleMapsUrl } from '../utils/googleMapsUrl';
import { GoogleMapsPinIcon } from './GoogleMapsPinIcon';
import { Button, buttonVariants } from '@/components/ui/button';
import { Check, Copy, Edit3, ExternalLink, MapPin, Trash2 } from 'lucide-react';

interface ParsedLink {
  title: string;
  url: string;
}

const parseDescription = (desc?: string) => {
  if (!desc) return { text: '', buttons: [] as ParsedLink[] };

  const lines = desc.split('\n');
  const textLines: string[] = [];
  const buttons: ParsedLink[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      textLines.push(rawLine);
      continue;
    }

    // Check if the line contains a URL
    const urlMatch = line.match(/(https?:\/\/[^\s]+)/);
    if (urlMatch) {
      const url = urlMatch[1];
      const prefix = line.substring(0, urlMatch.index).trim();
      const suffix = line.substring(urlMatch.index! + url.length).trim();

      // Determine if this line is an independent item providing a link
      const isBulletOrDedicated =
        /^[\s•\-\*]/.test(rawLine) ||
        prefix.endsWith('：') ||
        prefix.endsWith(':') ||
        prefix.length === 0;

      if (isBulletOrDedicated && suffix.length === 0) {
        let cleanTitle = prefix
          .replace(/^[\s•\-\*]+/, '')
          .replace(/[：:]\s*$/, '')
          .trim();

        if (!cleanTitle) {
          try {
            const parsedUrl = new URL(url);
            if (
              parsedUrl.hostname.includes('youtube.com') ||
              parsedUrl.hostname.includes('youtu.be')
            ) {
              cleanTitle = '觀看相關影片';
            } else if (url.toLowerCase().endsWith('.pdf')) {
              cleanTitle = '查看相關文件 (PDF)';
            } else {
              cleanTitle = '開啟相關連結';
            }
          } catch {
            cleanTitle = '開啟相關連結';
          }
        }

        buttons.push({ title: cleanTitle, url });
        continue;
      }
    }

    textLines.push(rawLine);
  }

  return {
    text: textLines.join('\n').trim(),
    buttons,
  };
};

const renderTextWithLinks = (text: string) => {
  const urlRegex = /(https?:\/\/[^\s]+)/g;
  const parts = text.split(urlRegex);
  if (parts.length === 1) return text;

  return parts.map((part, i) => {
    if (part.startsWith('http://') || part.startsWith('https://')) {
      return (
        <a
          key={i}
          href={part}
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4 hover:no-underline break-all inline-flex items-center gap-1 mx-0.5"
        >
          <span>{part}</span>
          <ExternalLink className="w-3 h-3 shrink-0 inline" />
        </a>
      );
    }
    return part;
  });
};

/** 和地圖標記相同的編號；沒有 label 代表備案。 */
export const SpotBadge: React.FC<{ label?: string }> = ({ label }) => (
  <span
    className={`w-7 h-7 rounded-full border border-ink flex items-center justify-center shrink-0 text-small font-bold ${
      label ? 'bg-ink text-page' : 'bg-page text-ink'
    }`}
  >
    {label || '備'}
  </span>
);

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
  const { lat, lng } = spot;
  const stay = stayText(spot);
  const { text, buttons } = parseDescription(spot.description);

  const handleCopy = () => {
    navigator.clipboard.writeText(spot.address);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <article
      id={`spot-${spot.id}`}
      className="grid sm:grid-cols-[116px_minmax(0,1fr)] lg:grid-cols-[140px_minmax(0,5fr)_minmax(0,6fr)] desktop:grid-cols-[88px_minmax(0,1fr)] gap-x-6 lg:gap-x-10 desktop:gap-x-6 gap-y-3 py-8 border-t border-line first-of-type:border-t-0 scroll-mt-36 sm:scroll-mt-40 desktop:scroll-mt-[100px]"
    >
      <div className="flex sm:flex-col items-center sm:items-start gap-x-3 gap-y-1 text-small text-muted-foreground">
        <SpotBadge label={isBackup ? undefined : String(number)} />
        {spot.start && <span className="sm:mt-2 font-display text-place font-medium text-ink">{spot.start}</span>}
        {spot.end && <span>到 {spot.end}</span>}
        {stay && <span>停留 {stay}</span>}
      </div>

      {spot.image && !isImageBroken && (
        <button
          type="button"
          data-allow-swipe
          onClick={() => onOpenImage({ url: spot.image, title: spot.name })}
          className="sm:col-start-2 lg:col-start-3 lg:row-start-1 desktop:col-start-2 desktop:row-start-2 self-start w-full aspect-[3/2] overflow-hidden rounded-box bg-subtle cursor-zoom-in"
          aria-label={`放大${spot.name}的照片`}
        >
          <img
            src={spot.image}
            alt=""
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setIsImageBroken(true)}
            className="w-full h-full object-cover"
          />
        </button>
      )}

      <div className="sm:col-start-2 lg:row-start-1 min-w-0 space-y-3 text-body">
        <div>
          <h4 className="font-display text-place font-black break-words">{spot.name}</h4>
          {(spot.category || isBackup) && (
            <p className="text-small text-muted-foreground">{[isBackup && '備案，有空再去', spot.category].filter(Boolean).join('・')}</p>
          )}
        </div>

        {text && <p className="font-note text-note whitespace-pre-line break-words">{renderTextWithLinks(text)}</p>}

        {buttons.length > 0 && (
          <div className="flex flex-col items-start gap-1.5">
            {buttons.map((button, index) => (
              <a
                key={index}
                href={button.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:no-underline"
              >
                {button.title}
                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              </a>
            ))}
          </div>
        )}

        {spot.transport && (
          <p className="whitespace-pre-line break-words">
            <span className="font-bold">交通建議：</span>
            {spot.transport}
          </p>
        )}

        {spot.address && (
          <button
            type="button"
            onClick={handleCopy}
            className="flex items-start gap-1.5 text-left text-small text-muted-foreground hover:text-ink cursor-pointer"
            title={isCopied ? '已複製' : '複製地址'}
          >
            {isCopied ? <Check className="w-4 h-4 mt-[3px] shrink-0" /> : <Copy className="w-4 h-4 mt-[3px] shrink-0" />}
            <span className="break-all">{spot.address}</span>
          </button>
        )}

        <div className="flex flex-wrap items-center -ml-[12px] desktop:-ml-[8px]">
          {lat !== null && lng !== null && (
            <Button
              type="button"
              onClick={() => onFocusOnMap(spot.id, lng, lat)}
              variant="ghost"
              size="icon"
              title="在圖台定位並放大"
              aria-label="在圖台定位並放大"
            >
              <MapPin />
            </Button>
          )}
          <a
            href={buildGoogleMapsUrl(spot)}
            target="_blank"
            rel="noopener noreferrer"
            data-slot="button"
            className={buttonVariants({ variant: 'ghost', size: 'icon' })}
            title="在 Google Maps 開啟"
            aria-label="在 Google Maps 開啟"
          >
            <GoogleMapsPinIcon className="grayscale" />
          </a>
          <Button type="button" onClick={() => onEdit(spot)} variant="ghost" size="icon" title="編輯" aria-label={`編輯${spot.name}`}>
            <Edit3 />
          </Button>
          <Button type="button" onClick={() => onDelete(spot)} variant="ghost" size="icon" title="刪除" aria-label={`刪除${spot.name}`}>
            <Trash2 />
          </Button>
          {(lat === null || lng === null) && <span className="ml-3 text-small text-muted-foreground">地圖上找不到，可補上地址</span>}
        </div>
      </div>
    </article>
  );
};

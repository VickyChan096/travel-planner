import React, { useState } from 'react';
import { Spot } from '../data/tripApi';
import { stayText, timeSlot } from '../data/tripView';
import { buildGoogleMapsUrl } from '../utils/googleMapsUrl';
import { GoogleMapsPinIcon } from './GoogleMapsPinIcon';
import { Check, Clock, Copy, Edit3, ExternalLink, Info, MapPin, Tag, Trash2 } from 'lucide-react';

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
          className="text-[#1f7766] underline hover:no-underline font-medium break-all inline-flex items-center gap-1 mx-0.5"
        >
          <span>{part}</span>
          <ExternalLink className="w-3 h-3 shrink-0 inline" />
        </a>
      );
    }
    return part;
  });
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
  const { lat, lng } = spot;
  const time = timeSlot(spot);
  const stay = stayText(spot);
  const { text, buttons } = parseDescription(spot.description);

  const handleCopy = () => {
    navigator.clipboard.writeText(spot.address);
    setIsCopied(true);
    setTimeout(() => setIsCopied(false), 2000);
  };

  return (
    <div
      id={`spot-${spot.id}`}
      className="bg-white rounded-lg border border-slate-200 hover:border-slate-300 transition-all scroll-mt-36 sm:scroll-mt-40 overflow-hidden"
    >
      {spot.image && !isImageBroken && (
        <div
          onClick={() => onOpenImage({ url: spot.image, title: spot.name })}
          className="relative w-full aspect-[2.5/1] sm:aspect-[3.2/1] max-h-48 overflow-hidden cursor-pointer bg-slate-100 border-b border-slate-100 group"
        >
          <img
            src={spot.image}
            alt={spot.name}
            loading="lazy"
            decoding="async"
            referrerPolicy="no-referrer"
            onError={() => setIsImageBroken(true)}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-103"
          />
        </div>
      )}

      <div className="p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b border-slate-100">
          <div className="flex items-start space-x-3 flex-1 min-w-0">
            <span
              className={`w-7 h-7 rounded-full text-sm flex items-center justify-center shrink-0 mt-0.5 text-white ${
                isBackup ? 'bg-orange-500' : 'bg-slate-900 font-bold'
              }`}
            >
              {isBackup ? '備' : number}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <h4 className="text-base sm:text-lg font-bold text-slate-900 break-words min-w-0">{spot.name}</h4>
                {isBackup && (
                  <span className="text-[11px] font-semibold text-orange-600 bg-orange-50 border border-orange-200 px-1.5 py-0.5 rounded shrink-0">
                    備案
                  </span>
                )}
              </div>
              {spot.address && (
                <button
                  type="button"
                  onClick={handleCopy}
                  className="mt-1.5 inline-flex items-center gap-1.5 text-left text-sm text-slate-500 hover:text-slate-700 transition-colors cursor-pointer group max-w-full"
                  title={isCopied ? '已複製' : '複製地址'}
                >
                  {isCopied ? (
                    <Check className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 shrink-0" />
                  )}
                  <span className="break-all leading-normal">{spot.address}</span>
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start">
            {time && (
              <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-sm font-semibold bg-[#1f7766]/10 text-[#1f7766] border border-[#1f7766]/20">
                <Clock className="w-3.5 h-3.5 mr-1.5 shrink-0" />
                <span>預計時間 {time}</span>
              </span>
            )}
            {stay && (
              <span className="text-sm text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg font-medium">停留 {stay}</span>
            )}
          </div>
        </div>

        <div className="pt-3 text-sm text-slate-700 leading-relaxed space-y-2.5">
          {text && <p className="whitespace-pre-line break-words text-slate-700">{renderTextWithLinks(text)}</p>}

          {buttons.length > 0 && (
            <div className="flex flex-col gap-1.5 pt-1">
              {buttons.map((button, index) => (
                <a
                  key={index}
                  href={button.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1f7766] underline hover:no-underline w-fit transition-colors cursor-pointer"
                >
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  <span>{button.title}</span>
                </a>
              ))}
            </div>
          )}

          {spot.transport && (
            <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start space-x-2 text-sm text-slate-600">
              <Info className="w-4 h-4 text-[#1f7766] shrink-0 mt-0.5" />
              <div className="whitespace-pre-line min-w-0 break-words">
                <span className="font-bold text-slate-800">交通建議：</span>
                <span>{spot.transport}</span>
              </div>
            </div>
          )}

          {spot.category && (
            <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-sm font-medium bg-slate-100 text-slate-700">
              <Tag className="w-3 h-3 mr-1 text-slate-400" />
              {spot.category}
            </span>
          )}
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center space-x-1 shrink-0">
            <button
              type="button"
              onClick={() => onEdit(spot)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer shrink-0"
              title="編輯"
              aria-label={`編輯${spot.name}`}
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => onDelete(spot)}
              className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer shrink-0"
              title="刪除"
              aria-label={`刪除${spot.name}`}
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {lat !== null && lng !== null ? (
              <button
                type="button"
                onClick={() => onFocusOnMap(spot.id, lng, lat)}
                className="w-9 h-9 rounded-full border border-slate-200 hover:border-[#1f7766]/50 hover:bg-[#1f7766]/5 bg-white text-[#1f7766] flex items-center justify-center shrink-0 transition shadow-2xs cursor-pointer"
                title="在圖台定位並放大"
                aria-label="在圖台定位並放大"
              >
                <MapPin className="w-[18px] h-[18px]" />
              </button>
            ) : (
              <span className="text-sm text-slate-400">地圖上找不到，可補上地址</span>
            )}
            <a
              href={buildGoogleMapsUrl(spot)}
              target="_blank"
              rel="noopener noreferrer"
              className="w-9 h-9 rounded-full border border-slate-200 hover:border-slate-300 hover:bg-slate-50 bg-white flex items-center justify-center shrink-0 transition shadow-2xs"
              title="在 Google Maps 開啟"
              aria-label="在 Google Maps 開啟"
            >
              <GoogleMapsPinIcon className="w-[18px] h-[18px]" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};

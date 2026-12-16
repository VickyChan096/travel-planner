import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Download,
  Copy,
  Check,
} from 'lucide-react';

interface ImageLightboxModalProps {
  isOpen: boolean;
  imageUrl: string;
  title: string;
  onClose: () => void;
}

export const ImageLightboxModal: React.FC<ImageLightboxModalProps> = ({
  isOpen,
  imageUrl,
  title,
  onClose,
}) => {
  const [scale, setScale] = useState(1);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);

  // Toast timer
  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 2500);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  // Touch gesture state (1-finger pan, 2-finger pinch-to-zoom)
  const touchStateRef = useRef<{
    mode: 'none' | 'drag' | 'pinch';
    startX: number;
    startY: number;
    startDistance: number;
    startScale: number;
    startPosX: number;
    startPosY: number;
    centerStartX: number;
    centerStartY: number;
    lastTapTime: number;
  }>({
    mode: 'none',
    startX: 0,
    startY: 0,
    startDistance: 0,
    startScale: 1,
    startPosX: 0,
    startPosY: 0,
    centerStartX: 0,
    centerStartY: 0,
    lastTapTime: 0,
  });

  // Calculate full URL for clean opening in new tab
  const fullImageUrl = imageUrl.startsWith('http')
    ? imageUrl
    : typeof window !== 'undefined'
    ? `${window.location.origin}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`
    : imageUrl;


  // Reset zoom & pan when image changes or modal opens
  useEffect(() => {
    if (isOpen) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
      setIsDragging(false);
      setIsCopied(false);
      // Lock body scroll
      const prevOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = prevOverflow;
      };
    }
  }, [isOpen, imageUrl]);

  // Handle ESC and keyboard shortcuts (Max 12.0 / 1200%)
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === '+' || e.key === '=') {
        setScale((s) => {
          const step = s < 3 ? 0.5 : s < 6 ? 1 : 1.5;
          return Math.min(12, +(s + step).toFixed(2));
        });
      } else if (e.key === '-' || e.key === '_') {
        setScale((s) => {
          const step = s <= 3 ? 0.5 : s <= 6 ? 1 : 1.5;
          const next = Math.max(1, +(s - step).toFixed(2));
          if (next === 1) setPosition({ x: 0, y: 0 });
          return next;
        });
      } else if (e.key === '0') {
        setScale(1);
        setPosition({ x: 0, y: 0 });
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleZoomIn = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setScale((prev) => {
      const step = prev < 3 ? 0.5 : prev < 6 ? 1 : 1.5;
      return Math.min(12, +(prev + step).toFixed(2));
    });
  };

  const handleZoomOut = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setScale((prev) => {
      const step = prev <= 3 ? 0.5 : prev <= 6 ? 1 : 1.5;
      const next = Math.max(1, +(prev - step).toFixed(2));
      if (next === 1) setPosition({ x: 0, y: 0 });
      return next;
    });
  };

  const handleResetZoom = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    setScale(1);
    setPosition({ x: 0, y: 0 });
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (scale > 1) {
      setScale(1);
      setPosition({ x: 0, y: 0 });
    } else {
      setScale(3.5);
    }
  };

  // Mouse drag handlers
  const handleMouseDown = (e: React.MouseEvent) => {
    if (scale <= 1) return;
    e.preventDefault();
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
  };

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isDragging || scale <= 1) return;
      e.preventDefault();
      setPosition({
        x: e.clientX - dragStartRef.current.x,
        y: e.clientY - dragStartRef.current.y,
      });
    },
    [isDragging, scale]
  );

  const handleMouseUp = () => {
    setIsDragging(false);
  };

  // Touch gesture handlers: Pinch-to-zoom (up to 500%) & 1-finger pan & double-tap
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 2) {
      // 2-finger pinch zoom start
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
      const midX = (t0.clientX + t1.clientX) / 2;
      const midY = (t0.clientY + t1.clientY) / 2;

      touchStateRef.current = {
        ...touchStateRef.current,
        mode: 'pinch',
        startDistance: dist,
        startScale: scale,
        startPosX: position.x,
        startPosY: position.y,
        centerStartX: midX,
        centerStartY: midY,
      };
      setIsDragging(true);
    } else if (e.touches.length === 1) {
      // Check for double tap to toggle zoom
      const now = Date.now();
      if (now - touchStateRef.current.lastTapTime < 320) {
        if (scale > 1) {
          setScale(1);
          setPosition({ x: 0, y: 0 });
        } else {
          setScale(3.5);
        }
        touchStateRef.current.lastTapTime = 0;
        return;
      }
      touchStateRef.current.lastTapTime = now;

      // 1-finger drag if scaled
      if (scale > 1) {
        touchStateRef.current = {
          ...touchStateRef.current,
          mode: 'drag',
          startX: e.touches[0].clientX - position.x,
          startY: e.touches[0].clientY - position.y,
        };
        setIsDragging(true);
      }
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStateRef.current.mode === 'pinch' && e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);

      if (touchStateRef.current.startDistance > 0) {
        const factor = dist / touchStateRef.current.startDistance;
        // Max zoom 1200% (12.0), min zoom 100% (1.0)
        const nextScale = Math.min(12, Math.max(1, +(touchStateRef.current.startScale * factor).toFixed(2)));

        const currentMidX = (t0.clientX + t1.clientX) / 2;
        const currentMidY = (t0.clientY + t1.clientY) / 2;
        const deltaX = currentMidX - touchStateRef.current.centerStartX;
        const deltaY = currentMidY - touchStateRef.current.centerStartY;

        setScale(nextScale);
        if (nextScale === 1) {
          setPosition({ x: 0, y: 0 });
        } else {
          setPosition({
            x: touchStateRef.current.startPosX + deltaX,
            y: touchStateRef.current.startPosY + deltaY,
          });
        }
      }
    } else if (touchStateRef.current.mode === 'drag' && e.touches.length === 1 && scale > 1) {
      setPosition({
        x: e.touches[0].clientX - touchStateRef.current.startX,
        y: e.touches[0].clientY - touchStateRef.current.startY,
      });
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 1 && touchStateRef.current.mode === 'pinch') {
      // Switched from pinch to 1-finger hold/drag
      touchStateRef.current.mode = 'drag';
      touchStateRef.current.startX = e.touches[0].clientX - position.x;
      touchStateRef.current.startY = e.touches[0].clientY - position.y;
    } else if (e.touches.length === 0) {
      touchStateRef.current.mode = 'none';
      setIsDragging(false);
      if (scale <= 1) {
        setPosition({ x: 0, y: 0 });
      }
    }
  };

  // Wheel zoom (Max 12.0 / 1200%)
  const handleWheel = (e: React.WheelEvent) => {
    e.stopPropagation();
    if (e.deltaY < 0) {
      setScale((s) => Math.min(12, +(s + Math.max(0.25, s * 0.2)).toFixed(2)));
    } else {
      setScale((s) => {
        const next = Math.max(1, +(s - Math.max(0.25, s * 0.2)).toFixed(2));
        if (next === 1) setPosition({ x: 0, y: 0 });
        return next;
      });
    }
  };

  // 下載／儲存圖片至相簿或檔案
  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      const response = await fetch(fullImageUrl);
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = blobUrl;
      const ext = fullImageUrl.split('.').pop()?.split('?')[0] || 'jpg';
      a.download = `${title}.${ext}`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(blobUrl);
      setToastMessage('已開始下載圖片');
    } catch {
      // 若 fetch 受限則直接開啟下載
      const a = document.createElement('a');
      a.href = fullImageUrl;
      a.download = title;
      a.target = '_blank';
      a.click();
    }
  };

  // 複製圖片連結至剪貼簿
  const handleCopyLink = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (navigator.clipboard) {
      navigator.clipboard.writeText(fullImageUrl).then(() => {
        setIsCopied(true);
        setToastMessage('已複製圖片網址，可直接貼至 Safari 或 Chrome 開啟');
        setTimeout(() => setIsCopied(false), 2000);
      });
    }
  };

  if (!isOpen || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[10000] bg-black/92 backdrop-blur-md flex flex-col justify-between p-3 sm:p-5 select-none animate-in fade-in duration-200"
      onClick={() => {
        if (!isDragging) onClose();
      }}
    >
      {/* Toast 提示訊息 */}
      {toastMessage && (
        <div className="absolute top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 text-white text-xs px-4 py-2 rounded-full shadow-2xl border border-white/20 animate-in fade-in slide-in-from-top-2 pointer-events-none whitespace-nowrap">
          {toastMessage}
        </div>
      )}

      {/* Top Header & Controls */}
      <div
        className="w-full max-w-5xl mx-auto flex items-center justify-between text-white py-2 z-20 gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="min-w-0 flex items-center">
          <h3 className="text-sm sm:text-base font-bold truncate text-white max-w-[150px] sm:max-w-md">
            {title}
          </h3>
        </div>

        {/* Toolbar: Zoom Out, Reset, Zoom In, Download, Copy Link, Open in Browser, Close */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleZoomOut}
            disabled={scale <= 1}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
              scale <= 1
                ? 'bg-white/5 text-white/30 cursor-not-allowed'
                : 'bg-white/10 hover:bg-white/20 active:bg-white/30 text-white'
            }`}
            title="縮小 (-)"
            aria-label="縮小"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          {scale !== 1 && (
            <button
              type="button"
              onClick={handleResetZoom}
              className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center transition cursor-pointer"
              title="重設大小"
              aria-label="重設大小"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={handleZoomIn}
            disabled={scale >= 12}
            className={`w-8 h-8 rounded-full flex items-center justify-center transition cursor-pointer ${
              scale >= 12
                ? 'bg-white/5 text-white/30 cursor-not-allowed'
                : 'bg-white/10 hover:bg-white/20 active:bg-white/30 text-white'
            }`}
            title="放大 (+)"
            aria-label="放大"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          {/* 下載儲存圖片按鈕 (手機可直接存入相簿或檔案) */}
          <button
            type="button"
            onClick={handleDownload}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center transition cursor-pointer"
            title="下載儲存圖片至手機"
            aria-label="下載儲存圖片至手機"
          >
            <Download className="w-4 h-4" />
          </button>

          {/* 複製圖片連結按鈕 (可直接貼入 Safari 或 Chrome) */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center transition cursor-pointer"
            title="複製圖片網址"
            aria-label="複製圖片網址"
          >
            {isCopied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
          </button>


          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 active:bg-white/30 text-white flex items-center justify-center transition cursor-pointer ml-0.5"
            title="關閉 (Esc)"
            aria-label="關閉"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Image Viewer Area: 支援手機雙指觸控手勢縮放 (Pinch-to-zoom)、單指拖曳平移、雙擊快速縮放 */}
      <div
        ref={containerRef}
        className="flex-1 flex items-center justify-center w-full max-w-5xl mx-auto my-auto relative overflow-hidden py-2 touch-none"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
        onDoubleClick={handleDoubleClick}
        style={{
          cursor: scale > 1 ? (isDragging ? 'grabbing' : 'grab') : 'zoom-in',
        }}
      >
        <img
          src={imageUrl}
          alt={title}
          draggable={false}
          className="max-h-[85vh] max-w-full w-auto object-contain rounded-lg shadow-2xl ring-1 ring-white/10 transition-transform select-none"
          style={{
            transform: `translate(${position.x}px, ${position.y}px) scale(${scale})`,
            transition: isDragging ? 'none' : 'transform 0.15s ease-out',
            transformOrigin: 'center center',
          }}
          onClick={(e) => {
            e.stopPropagation();
          }}
        />
      </div>
    </div>,
    document.body
  );
};

import React, { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Spot, SpotInput, TripData, TripImport } from '../data/tripApi';
import { buildDays } from '../data/tripView';
import { GoogleMapsRouteMap, GoogleMapsRouteMapHandle } from './GoogleMapsRouteMap';
import { ImageLightboxModal } from './ImageLightboxModal';
import { SpotCard } from './SpotCard';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { TicketPanel } from './TicketPanel';
import { DayPills } from './DayPills';
import { DeleteModal, SpotFormModal } from './Modals';
import { Calendar, ChevronLeft, ChevronRight, FileText, Plus } from 'lucide-react';

const TripFileModal = lazy(() => import('./TripFileModal'));

interface ItineraryViewProps {
  data: TripData;
  isLoading: boolean;
  onReload: () => void;
  onSaveSpot: (item: SpotInput, existing?: Spot) => Promise<void>;
  onDeleteSpot: (spot: Spot) => Promise<void>;
  isOwner: boolean;
  onImport: (content: TripImport) => Promise<void>;
}

export const ItineraryView: React.FC<ItineraryViewProps> = ({
  data,
  isLoading,
  onReload,
  onSaveSpot,
  onDeleteSpot,
  isOwner,
  onImport,
}) => {
  const days = useMemo(() => buildDays(data), [data]);
  const [selectedKey, setSelectedKey] = useState(days[0].key);
  // 用日期記住選到哪天，資料更新後天數改變也不會跳掉
  const selectedDayIndex = Math.max(0, days.findIndex((day) => day.key === selectedKey));
  const activeDay = days[selectedDayIndex];
  const mapRef = useRef<GoogleMapsRouteMapHandle>(null);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);
  const [editing, setEditing] = useState<Spot | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Spot | null>(null);
  const [isFileOpen, setIsFileOpen] = useState(false);
  const [toast, showToast] = useToast();

  const handleSave = async (item: SpotInput) => {
    const existing = editing === 'new' || !editing ? undefined : editing;
    await onSaveSpot(item, existing);
    setEditing(null);
    setSelectedKey(item.date);
    showToast(existing ? '已儲存修改' : `已新增「${item.name}」`);
  };

  const handleDelete = async (spot: Spot) => {
    await onDeleteSpot(spot);
    setDeleting(null);
    showToast(`已刪除「${spot.name}」`);
  };

  const handleSelectSpot = (id: string) => {
    const el = document.getElementById(`spot-${id}`);
    if (el) {
      const header = document.querySelector('header');
      const headerHeight = header ? header.getBoundingClientRect().height : 135;
      const buffer = 14; // 回推 4px (18px -> 14px)，避免露出一點點上方區塊
      const targetTop = el.getBoundingClientRect().top + window.scrollY - headerHeight - buffer;

      window.scrollTo({
        top: Math.max(0, targetTop),
        behavior: 'smooth',
      });
    }
  };

  // 左右觸控滑動切換天數的手勢監聽與提示狀態（僅手機/平板觸控生效）
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const isHorizontalDragRef = useRef<boolean | null>(null);

  const [swipeHint, setSwipeHint] = useState<{
    active: boolean;
    text: string;
    progress: number;
    direction: 'prev' | 'next' | 'boundary';
  } | null>(null);

  const shouldIgnoreTarget = (target: EventTarget | null): boolean => {
    if (!target || !(target instanceof HTMLElement)) return false;
    // 若有打開 dialog 或 modal 則忽略拖曳切換
    if (document.querySelector('[role="dialog"], .modal-overlay')) return true;
    // 忽略點擊按鈕、連結、輸入框、地圖內部手勢
    if (
      target.closest(
        'button, a, input, textarea, select, iframe, [role="button"], #google-map, .maplibregl-map, .maplibregl-canvas, .maplibregl-marker, .maplibregl-popup, .gm-style, [data-no-swipe]'
      )
    ) {
      return true;
    }
    return false;
  };

  // 觸控手勢處理
  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1) return;
    if (shouldIgnoreTarget(e.target)) return;
    const touch = e.touches[0];
    touchStartRef.current = {
      x: touch.clientX,
      y: touch.clientY,
      time: Date.now(),
    };
    isHorizontalDragRef.current = null;
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!touchStartRef.current) return;
    const touch = e.touches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const dy = touch.clientY - touchStartRef.current.y;
    const absDx = Math.abs(dx);
    const absDy = Math.abs(dy);

    if (isHorizontalDragRef.current === null) {
      if (absDx > 10 || absDy > 10) {
        if (absDx > absDy * 1.2) {
          isHorizontalDragRef.current = true;
        } else {
          isHorizontalDragRef.current = false;
          setSwipeHint(null);
          return;
        }
      }
    }

    if (isHorizontalDragRef.current === true) {
      const threshold = 60;
      if (absDx > 15) {
        const progress = Math.min(1, Math.max(0, (absDx - 15) / (threshold - 15)));
        if (dx < 0) {
          // 向左滑動 -> 前往下一天
          if (selectedDayIndex < days.length - 1) {
            const nextDay = days[selectedDayIndex + 1];
            setSwipeHint({
              active: true,
              text: `前往 ${nextDay.dateStr}`,
              progress,
              direction: 'next',
            });
          } else {
            setSwipeHint({
              active: true,
              text: `已是最後一天 ${days[days.length - 1].dateStr}`,
              progress: 0,
              direction: 'boundary',
            });
          }
        } else {
          // 向右滑動 -> 回到上一天
          if (selectedDayIndex > 0) {
            const prevDay = days[selectedDayIndex - 1];
            setSwipeHint({
              active: true,
              text: `前往 ${prevDay.dateStr}`,
              progress,
              direction: 'prev',
            });
          } else {
            setSwipeHint({
              active: true,
              text: `已是第一天 ${days[0].dateStr}`,
              progress: 0,
              direction: 'boundary',
            });
          }
        }
      } else {
        setSwipeHint(null);
      }
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (!touchStartRef.current || isHorizontalDragRef.current !== true) {
      touchStartRef.current = null;
      isHorizontalDragRef.current = null;
      setSwipeHint(null);
      return;
    }

    const touch = e.changedTouches[0];
    const dx = touch.clientX - touchStartRef.current.x;
    const threshold = 60;

    if (dx <= -threshold && selectedDayIndex < days.length - 1) {
      setSelectedKey(days[selectedDayIndex + 1].key);
    } else if (dx >= threshold && selectedDayIndex > 0) {
      setSelectedKey(days[selectedDayIndex - 1].key);
    }

    touchStartRef.current = null;
    isHorizontalDragRef.current = null;
    setSwipeHint(null);
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
    isHorizontalDragRef.current = null;
    setSwipeHint(null);
  };

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className="space-y-6 touch-pan-y"
    >
      {data.tickets.length > 0 && <TicketPanel tickets={data.tickets} />}

      <DayPills days={days} activeKey={activeDay.key} onSelect={setSelectedKey} />

      <GoogleMapsRouteMap ref={mapRef} day={activeDay} allSpots={data.spots} onSelectSpot={handleSelectSpot} />

      {/* Detailed Spots List for Selected Day */}
      <div className="space-y-4">
        <div className="flex items-center justify-between flex-nowrap gap-2">
          <div className="flex items-center space-x-2.5 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#1f7766]/10 text-[#1f7766] flex items-center justify-center shrink-0">
              <Calendar className="w-5 h-5" />
            </div>
            <div className="flex items-center space-x-2 min-w-0">
              <h3 className="text-base font-bold text-slate-900 whitespace-nowrap">{activeDay.label} 行程細節</h3>
              <span className="text-xs sm:text-sm text-slate-500 font-normal whitespace-nowrap">{activeDay.dateStr}</span>
            </div>
          </div>
          <span className="text-xs sm:text-sm text-slate-500 font-medium whitespace-nowrap shrink-0">
            共 {activeDay.spots.length + activeDay.backups.length} 個停靠點
          </span>
        </div>

        {[...activeDay.spots, ...activeDay.backups].map((spot, index) => (
          <SpotCard
            key={spot.id}
            spot={spot}
            number={index < activeDay.spots.length ? index + 1 : undefined}
            onFocusOnMap={(id, lng, lat) => mapRef.current?.focusPoint(id, lng, lat)}
            onOpenImage={setLightboxImage}
            onEdit={setEditing}
            onDelete={setDeleting}
          />
        ))}

        <button
          type="button"
          onClick={() => setEditing('new')}
          className="w-full flex items-center justify-center py-3.5 px-4 rounded-lg bg-[#1f7766] hover:bg-[#175d50] text-white text-base sm:text-lg font-bold shadow-xs transition cursor-pointer"
        >
          <Plus className="w-5 h-5 mr-1.5" />
          <span>新增行程</span>
        </button>

        <button
          type="button"
          onClick={() => setIsFileOpen(true)}
          className="w-full flex items-center justify-center py-3 px-4 rounded-lg border border-[#1f7766] text-[#1f7766] hover:bg-[#1f7766]/5 text-base font-bold transition cursor-pointer"
        >
          <FileText className="w-5 h-5 mr-1.5" />
          用 AI 或檔案調整行程
        </button>

        <SyncStatus isLoading={isLoading} onReload={onReload} />
      </div>

      {isFileOpen && (
        <Suspense fallback={null}>
          <TripFileModal
            data={data}
            canEditTrip={isOwner}
            onClose={() => setIsFileOpen(false)}
            onImport={async (content) => {
              await onImport(content);
              setIsFileOpen(false);
              showToast('已套用修改');
            }}
          />
        </Suspense>
      )}

      {/* 拖曳滑動中的即時懸浮提示：透過 Portal 獨立掛載至 body，位置完全固定不影響排版 */}
      {swipeHint && swipeHint.active && typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[9999] pointer-events-none select-none">
            {swipeHint.direction === 'boundary' ? (
              <div className="w-44 h-[34px] rounded-full bg-neutral-700 text-white shadow-2xl flex items-center justify-center text-xs font-semibold px-3">
                <span>{swipeHint.text}</span>
              </div>
            ) : (
              <div
                className="relative w-44 h-[34px] rounded-full bg-neutral-400 shadow-2xl overflow-hidden isolate"
                style={{
                  WebkitMaskImage: '-webkit-radial-gradient(white, black)',
                  maskImage: '-webkit-radial-gradient(white, black)',
                  transform: 'translateZ(0)',
                  WebkitTransform: 'translateZ(0)',
                }}
              >
                {/* 底層未完成區域（淺灰色純色填滿，無邊框，文字與圖示均為白色） */}
                <div className="absolute inset-0 flex items-center justify-center gap-1.5 text-white font-semibold text-xs px-3">
                  {swipeHint.direction === 'prev' && (
                    <ChevronLeft className="w-3.5 h-3.5 text-white shrink-0" />
                  )}
                  <span>{swipeHint.text}</span>
                  {swipeHint.direction === 'next' && (
                    <ChevronRight className="w-3.5 h-3.5 text-white shrink-0" />
                  )}
                </div>

                {/* 完成填滿色塊：深灰色純色填滿（bg-neutral-700），無邊框，順著滑動方向直接漸進填滿 */}
                <div
                  className={`absolute top-0 bottom-0 bg-neutral-700 overflow-hidden transition-[width] duration-100 ease-out ${
                    swipeHint.direction === 'next' ? 'right-0' : 'left-0'
                  }`}
                  style={{
                    width: `${Math.round(swipeHint.progress * 100)}%`,
                    willChange: 'width',
                  }}
                >
                  {/* 填滿區域之文字與圖示（位置完全重合固定，文字為白色，字重一致 font-semibold） */}
                  <div
                    className={`absolute top-0 bottom-0 w-44 flex items-center justify-center gap-1.5 text-white font-semibold text-xs px-3 ${
                      swipeHint.direction === 'next' ? 'right-0' : 'left-0'
                    }`}
                  >
                    {swipeHint.direction === 'prev' && (
                      <ChevronLeft className="w-3.5 h-3.5 text-white shrink-0" />
                    )}
                    <span>{swipeHint.text}</span>
                    {swipeHint.direction === 'next' && (
                      <ChevronRight className="w-3.5 h-3.5 text-white shrink-0" />
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>,
          document.body
        )}

      {lightboxImage && (
        <ImageLightboxModal
          isOpen
          imageUrl={lightboxImage.url}
          title={lightboxImage.title}
          onClose={() => setLightboxImage(null)}
        />
      )}

      {editing && (
        <SpotFormModal
          spot={editing === 'new' ? undefined : editing}
          days={days}
          defaultDate={activeDay.key}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      )}

      {deleting && (
        <DeleteModal
          title="確定要刪除這個行程嗎？"
          name={deleting.name}
          warning="試算表裡的資料也會一起刪除。"
          onClose={() => setDeleting(null)}
          onDelete={() => handleDelete(deleting)}
        />
      )}

      {toast}
    </div>
  );
};

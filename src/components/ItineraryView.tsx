import React, { lazy, Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { DayTheme, DayThemeInput, FoundPlace, Spot, SpotInput, Ticket, TicketInput, TripData, TripImport } from '../data/tripApi';
import { buildDays, placesOf } from '../data/tripView';
import { GoogleMapsRouteMap, GoogleMapsRouteMapHandle, RouteList } from './GoogleMapsRouteMap';
import { SectionHeading } from './SectionHeading';
import { ImageLightboxModal } from './ImageLightboxModal';
import { SpotCard } from './SpotCard';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { TicketPanel, TicketStack } from './TicketPanel';
import { DayPills } from './DayPills';
import { DAY_BAR_HEIGHT, stickyHeight } from '../utils/stickyHeight';
import { scrollPage } from '../utils/motion';
import { DeleteModal, SpotFormModal, ThemeFormModal, TicketFormModal } from './Modals';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { ChevronLeft, ChevronRight, FileText, MapPin, Plus, Ticket as TicketIcon } from 'lucide-react';

const TripFileModal = lazy(() => import('./TripFileModal'));
const MAP_GAP = 16; // 地圖和畫面頂、小標題列之間的空隙

/** 天數那排一直固定在上方：量出它和手機頁首的高度，存成 CSS 變數，地圖和捲動的位置都要讓開 */
function useStickyHeights(pillsRef: React.RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const root = document.documentElement.style;
    const appHeader = document.querySelector<HTMLElement>('header.sticky');
    const update = () => {
      root.setProperty('--day-pills-h', `${pillsRef.current!.offsetHeight}px`);
      root.setProperty('--app-header-h', `${appHeader?.offsetHeight ?? 0}px`);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(pillsRef.current!);
    if (appHeader) observer.observe(appHeader);
    return () => {
      observer.disconnect();
      root.removeProperty('--day-pills-h'); // 其他分頁沒有天數那排
      root.removeProperty('--app-header-h');
    };
  }, [pillsRef]);
}


interface ItineraryViewProps {
  data: TripData;
  isLoading: boolean;
  onReload: () => void;
  onSaveSpot: (item: SpotInput, existing?: Spot) => Promise<void>;
  onLocate: (text: string) => Promise<FoundPlace | null>;
  onDeleteSpot: (spot: Spot) => Promise<void>;
  onSaveTicket: (item: TicketInput, existing?: Ticket) => Promise<void>;
  onDeleteTicket: (ticket: Ticket) => Promise<void>;
  onSaveTheme: (item: DayThemeInput, existing?: DayTheme) => Promise<void>;
  isOwner: boolean;
  onImport: (content: TripImport) => Promise<void>;
  /** 選到哪天由外面記，桌機版左欄也能切換；null 代表第一天 */
  selectedKey: string | null;
  onSelectDay: (key: string) => void;
  enterAt?: number; // 標題最早可以進場的時間（performance.now），剛進入行程頁時要等框架線條
}

/** 標題每一行的位置 */
const textLines = (el: Element) => {
  const range = document.createRange();
  range.selectNodeContents(el.lastChild || el);
  return [...range.getClientRects()];
};

/** 第二行從第幾個字開始、每個字的右邊離標題左邊多遠，以及換行的地方是不是空白（英文），接成一行時要補回來 */
const secondLine = (el: Element) => {
  const node = el.lastChild!;
  const text = node.textContent!;
  const range = document.createRange();
  const [first, second] = textLines(el);
  const rights: number[] = [];
  let start = text.length;
  let hasSpace = false;
  for (let i = 1; i < text.length; i++) {
    range.setStart(node, i);
    range.setEnd(node, i + 1);
    const rect = range.getBoundingClientRect();
    if (!/\S/.test(text[i]) || rect.top < first.top + first.height / 2 || rect.top > second.top + second.height / 2) continue;
    if (!rights.length) {
      start = i;
      hasSpace = /\s/.test(text[i - 1]);
    }
    rights.push(rect.right - second.left);
  }
  return { start, rights, hasSpace };
};

/** 兩份標題各只留自己那一行的字，另一行變透明。只靠裁切的話，g、y 這類往下伸的筆畫會留在另一行上 */
const hideOtherLine = (title: Element, rest: Element, start: number) => {
  if (!CSS.highlights) return;
  const second = document.createRange();
  second.setStart(title.lastChild!, start);
  second.setEndAfter(title.lastChild!);
  const first = document.createRange();
  first.setStart(rest.lastChild!, 0);
  first.setEnd(rest.lastChild!, start);
  CSS.highlights.set('other-line', new Highlight(second, first));
};

const COMPACT_SCALE = 0.54; // 縮小的倍數，和 trip-desk.css 相同
// 縮小後每天都一樣：標題 24px、一行，日期 14px；中線固定在這兩個高度（縮小前的尺寸），字的上下緣剛好和大數字切齊
const COMPACT_TITLE = 24 / COMPACT_SCALE;
const COMPACT_DATE = 14 / COMPACT_SCALE;
const COMPACT_TITLE_Y = 24.5;
const COMPACT_DATE_Y = 81.85;

/** 標題一行放不下就換小一級的字（data-long），換完還是兩行時（data-wrapped）讓兩行可以分開移動，縮小後接成一行，放不下就用「…」收尾（data-cut）。樣式在 trip-desk.css */
function useTitleFit(headerRef: React.RefObject<HTMLElement | null>, title: string) {
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header) return;
    const fit = () => {
      const el = header.querySelector<HTMLElement>('[data-morph="title"]')!;
      header.removeAttribute('data-long'); // 先還原再量
      header.toggleAttribute('data-long', textLines(el).length > 1);
      const lines = textLines(el);
      header.toggleAttribute('data-wrapped', lines.length > 1);
      const set = (name: string, value: number) => header.style.setProperty(name, String(value));

      const style = getComputedStyle(el);
      const scale = COMPACT_TITLE / parseFloat(style.fontSize);
      const titleBox = el.parentElement!;
      const date = header.querySelector<HTMLElement>('.day-header-date')!;
      set('--title-scale', scale);
      set('--title-y', COMPACT_TITLE_Y - titleBox.offsetTop - (parseFloat(style.lineHeight) * scale) / 2);
      const dateScale = COMPACT_DATE / parseFloat(getComputedStyle(date).fontSize);
      set('--date-scale', dateScale);
      set('--date-y', COMPACT_DATE_Y - date.parentElement!.offsetTop - date.offsetTop - date.offsetHeight * (1 - dateScale / 2)); // 日期以底部為準放大

      header.removeAttribute('data-cut');
      CSS.highlights?.delete('other-line');
      if (lines.length < 2) return;
      const shown = el.getBoundingClientRect().width / el.offsetWidth; // 量的時候可能正縮小著，換算回原尺寸
      const { start, rights, hasSpace } = secondLine(el);
      hideOtherLine(el, header.querySelector('[data-morph="title-rest"]')!, start);
      const join = lines[0].width / shown + (hasSpace ? 8 : 0);
      const left = header.querySelector<HTMLElement>('.day-header-text')!.offsetLeft * COMPACT_SCALE;
      const room = (header.offsetWidth - left - (header.querySelector('.day-header-ticket') ? 155 : 0)) / (COMPACT_SCALE * scale);
      set('--join', join);
      if (join + lines[1].width / shown > room) {
        const ends = rights.map((right) => join + right / shown).filter((right) => right <= room - parseFloat(style.fontSize));
        set('--cut', ends.length ? ends[ends.length - 1] : join);
        header.setAttribute('data-cut', '');
      }
    };
    // 每天的標題長短不同，縮小時的位移也不同。換標題時直接就定位，不要把差距播成動畫
    const measure = () => {
      header.setAttribute('data-fitting', '');
      fit();
      header.querySelectorAll('.day-title, .day-header-date').forEach((el) => getComputedStyle(el).transform); // 先套用新位置，再恢復動畫
      header.removeAttribute('data-fitting');
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(header);
    let isActive = true;
    document.fonts.ready.then(() => isActive && measure());
    return () => {
      isActive = false;
      observer.disconnect();
      CSS.highlights?.delete('other-line');
    };
  }, [headerRef, title]);
}

/**
 * 桌機當天標題的樣子，從頭到尾是同一個元件：
 * top 大的，跟著頁面捲走；away 已經捲走；bar 往回捲時，縮小版從上面滑下來；hidden 又往下捲，縮小版收起來。
 * 回到頂端時從 bar 直接長大成 top。markRef 是標題原本的位置
 */
type HeaderState = 'top' | 'away' | 'bar' | 'hidden';
function useHeaderState(markRef: React.RefObject<HTMLElement | null>, headerRef: React.RefObject<HTMLElement | null>, dayKey: string) {
  const [state, setState] = useState<HeaderState>('top');
  const [shownKey, setShownKey] = useState(dayKey);
  const isFirst = useRef(true);
  if (shownKey !== dayKey) {
    setShownKey(dayKey);
    setState('top');
  }

  // 換天就回到那天的開頭。標題直接變大，不播放大的過程，才不會和左右滑入的動畫疊在一起
  useLayoutEffect(() => {
    if (isFirst.current) {
      isFirst.current = false;
      return;
    }
    const header = headerRef.current!;
    header.setAttribute('data-jump', '');
    // 桌機回到最頂端；手機的標題上面還有票券，捲到標題就好，要扣掉固定在上面的頁首
    const appHeader = document.querySelector<HTMLElement>('header.sticky')?.offsetHeight;
    const start = appHeader ? Math.max(0, markRef.current!.getBoundingClientRect().top + window.scrollY - appHeader - 12) : 0;
    if (window.scrollY > start) scrollPage(start, false);
    void header.offsetHeight; // 先套用新的樣子，再恢復動畫
    header.removeAttribute('data-jump');
  }, [markRef, headerRef, dayKey]);

  useEffect(() => {
    let last = window.scrollY;
    let turnedAt = last; // 上次改變方向的位置
    let wasUp = false;
    const update = () => {
      const y = window.scrollY;
      const isUp = y < last;
      if (y !== last) {
        if (isUp !== wasUp) turnedAt = last;
        wasUp = isUp;
      }
      last = y;
      const passed = -markRef.current!.getBoundingClientRect().top; // 標題原本的位置捲過頂端多少
      const isGone = passed > headerRef.current!.offsetHeight;
      const hasMoved = Math.abs(y - turnedAt) > 8; // 手抖一下不算
      setState((now) => {
        if (passed <= 0) return 'top';
        if (now === 'top') return isGone ? 'away' : 'top';
        if (hasMoved && wasUp) return 'bar';
        // 標題原本的位置還看得到時不收，不然那裡會空一塊
        return hasMoved && now === 'bar' && isGone ? 'hidden' : now;
      });
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, [markRef, headerRef]);

  return state;
}

const SWAP_MS = 900;

/** 剛進入、切換天數、或從其他分頁切回來時，大數字和標題從左右兩邊滑進來、由淡變深：數字從左，標題第一行從右、第二行從左 */
function useDaySwapMotion(headerRef: React.RefObject<HTMLElement | null>, dayKey: string, enterAt: number) {
  useLayoutEffect(() => {
    const header = headerRef.current;
    if (!header || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animations: Animation[] = [];
    const start = () => {
      const play = (el: Element | null | undefined, keyframes: Keyframe[]) => {
        if (el) animations.push(el.animate(keyframes, { duration: SWAP_MS, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' }));
      };
      const slideFrom = (x: number): Keyframe[] => [{ translate: `${x}px 0`, opacity: 0 }, { translate: '0 0', opacity: 1 }];

      const shift = innerWidth < 640 ? 32 : 72;
      const isOneLine = innerWidth >= 1100 && !header.classList.contains('is-top'); // 縮小後兩行接成一行，要一起動才不會裂開
      play(header.querySelector('[data-morph="number"]'), slideFrom(-shift));
      play(header.querySelector('[data-morph="title"]'), slideFrom(shift));
      if (header.hasAttribute('data-wrapped')) play(header.querySelector('[data-morph="title-rest"]'), slideFrom(isOneLine ? shift : -shift));
    };

    // 還在長框架線條：先藏起來，時間到了才量位置、進場
    const wait = enterAt - performance.now();
    let timer = 0;
    if (wait > 0) {
      const holds = [...header.querySelectorAll('[data-morph="number"], [data-morph^="title"]')].map((el) => el.animate([{ opacity: 0 }, { opacity: 0 }], { duration: wait, fill: 'forwards' }));
      animations.push(...holds);
      timer = window.setTimeout(() => {
        holds.forEach((hold) => hold.cancel());
        start();
      }, wait);
    } else {
      start();
    }
    return () => {
      clearTimeout(timer);
      animations.forEach((animation) => animation.cancel());
    };
  }, [headerRef, dayKey, enterAt]);
}

/** 下面的分隔線（.scroll-line）捲到才由左往右長出來，每條只播一次 */
function useScrollLines(content: string, enterAt: number) {
  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const { isIntersecting, target } of entries) {
          if (!isIntersecting) continue;
          const line = target as HTMLElement;
          observer.unobserve(line);
          line.dataset.line = 'draw';
          const thickness = getComputedStyle(line).borderTopWidth;
          const animation = line.animate([{ backgroundSize: `0% ${thickness}` }, { backgroundSize: `100% ${thickness}` }], {
            duration: 700,
            delay: Math.max(0, enterAt - performance.now()), // 第一屏就看得到的，等框架線條長完
            easing: 'cubic-bezier(0.65, 0, 0.15, 1)',
            fill: 'backwards',
          });
          animation.onfinish = () => (line.dataset.line = 'done');
        }
      },
      { rootMargin: '0px 0px -8% 0px' }
    );
    document.querySelectorAll<HTMLElement>('.scroll-line').forEach((line) => {
      if (line.dataset.line === 'draw' || line.dataset.line === 'done') return;
      if (parseFloat(getComputedStyle(line).borderTopWidth) === 0) return; // 第一個景點上面沒有線
      line.dataset.line = 'wait';
      observer.observe(line);
    });
    return () => observer.disconnect();
  }, [content, enterAt]);
}

export const ItineraryView: React.FC<ItineraryViewProps> = ({
  data,
  isLoading,
  onReload,
  onSaveSpot,
  onLocate,
  onDeleteSpot,
  onSaveTicket,
  onDeleteTicket,
  onSaveTheme,
  isOwner,
  onImport,
  selectedKey,
  onSelectDay: setSelectedKey,
  enterAt = 0,
}) => {
  const days = useMemo(() => buildDays(data), [data]);
  // 用日期記住選到哪天，資料更新後天數改變也不會跳掉
  const selectedDayIndex = Math.max(0, days.findIndex((day) => day.key === selectedKey));
  const activeDay = days[selectedDayIndex];
  const stopCount = activeDay.spots.length + activeDay.backups.length;
  const dayTitle = activeDay.theme || data.trip.destination || data.trip.name;
  const titleClass = `font-display font-black break-words text-balance line-clamp-2 decoration-[3px] underline-offset-[1px] group-hover:underline group-focus-visible:underline ${dayTitle.length > 16 ? 'text-section' : 'text-title'}`;
  const dayNumber = String(activeDay.number ?? '').padStart(2, '0'); // 01、02…，沒有天數時不顯示
  const dayMeta = `${activeDay.dateStr}，${stopCount} 個停靠點`;
  const mapRef = useRef<GoogleMapsRouteMapHandle>(null);
  const dayTickets = data.tickets.filter((ticket) => ticket.date === activeDay.key);

  const dayHeaderRef = useRef<HTMLElement>(null);
  const headerMarkRef = useRef<HTMLDivElement>(null);
  const pillsRef = useRef<HTMLDivElement>(null);
  useStickyHeights(pillsRef);
  const headerState = useHeaderState(headerMarkRef, dayHeaderRef, activeDay.key);
  useTitleFit(dayHeaderRef, dayTitle);
  const isBar = headerState === 'bar';
  // 跟著小頁首一起動：時間和速度曲線要和 trip-desk.css 的 .day-header 一樣，不然兩者中間會露出底下的內容
  const stickyMotion = `motion-safe:desktop:transition-[top] ${isBar ? 'motion-safe:desktop:duration-300 motion-safe:desktop:ease-[ease-out]' : 'motion-safe:desktop:duration-[180ms] motion-safe:desktop:ease-[ease-in]'}`;
  useDaySwapMotion(dayHeaderRef, activeDay.key, enterAt);
  useScrollLines([activeDay.key, ...activeDay.spots, ...activeDay.backups].map((item) => (typeof item === 'string' ? item : item.id)).join(' '), enterAt);
  const [lightboxImage, setLightboxImage] = useState<{ url: string; title: string } | null>(null);
  const [editing, setEditing] = useState<Spot | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Spot | null>(null);
  const [editingTicket, setEditingTicket] = useState<Ticket | 'new' | null>(null);
  const [deletingTicket, setDeletingTicket] = useState<Ticket | null>(null);
  const [isThemeOpen, setIsThemeOpen] = useState(false);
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

  const handleSaveTicket = async (item: TicketInput) => {
    const existing = editingTicket === 'new' || !editingTicket ? undefined : editingTicket;
    await onSaveTicket(item, existing);
    setEditingTicket(null);
    setSelectedKey(item.date);
    showToast(existing ? '已儲存修改' : `已新增「${item.from} → ${item.to}」`);
  };

  const handleDeleteTicket = async (ticket: Ticket) => {
    await onDeleteTicket(ticket);
    setDeletingTicket(null);
    showToast(`已刪除「${ticket.from} → ${ticket.to}」`);
  };

  const handleSaveTheme = async (theme: string) => {
    if (theme !== activeDay.theme) {
      await onSaveTheme({ date: activeDay.key, theme }, data.days.find((day) => day.date === activeDay.key));
      showToast('已儲存主題');
    }
    setIsThemeOpen(false);
  };

  const handleSelectSpot = (id: string) => {
    const el = document.getElementById(`spot-${id}`);
    if (el) {
      const buffer = 14; // 回推 4px (18px -> 14px)，避免露出一點點上方區塊
      const top = el.getBoundingClientRect().top;
      // 桌機往回捲時上方會滑出小標題列，要多留它的高度
      const headerHeight = matchMedia('(min-width: 1100px)').matches ? MAP_GAP + stickyHeight(top < DAY_BAR_HEIGHT) : stickyHeight();
      const targetTop = top + window.scrollY - headerHeight - buffer;

      scrollPage(targetTop);
    }
  };

  // 點行程清單：捲到那張卡片，地圖也放大到那一站（「A → B」放大到起點）
  const handleListSelect = (id: string) => {
    handleSelectSpot(id);
    const spot = [...activeDay.spots, ...activeDay.backups].find((item) => item.id === id);
    const place = spot && placesOf(spot).find(({ lat, lng }) => lat !== null && lng !== null);
    if (place) mapRef.current?.focusPoint(place.id, place.lng!, place.lat!, false);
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
        'button:not([data-allow-swipe]), a, input, textarea, select, iframe, [role="button"], #google-map, .maplibregl-map, .maplibregl-canvas, .maplibregl-marker, .maplibregl-popup, .gm-style, [data-no-swipe]'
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

  // 放在行程清單標題旁
  const addMenu = (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button type="button" variant="ghost" size="icon" title="新增" aria-label="新增" className="shrink-0 text-ink" />}>
        <Plus className="size-6" />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onClick={() => setEditing('new')}>
          <MapPin />
          行程
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setEditingTicket('new')}>
          <TicketIcon />
          交通票券
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => setIsFileOpen(true)}>
          <FileText />
          用 AI 或檔案調整
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      onTouchCancel={handleTouchCancel}
      className="space-y-8 touch-pan-y"
    >
      {/* 平板和手機：全部票券收在一起；桌機只在當天標題下面顯示當天的票券 */}
      {data.tickets.length > 0 && (
        <div className="desktop:hidden">
          <TicketPanel tickets={data.tickets} onEdit={setEditingTicket} onDelete={setDeletingTicket} />
        </div>
      )}

      {/* 外層要拿掉（contents），標題（桌機）和天數那排才能一路黏在上方 */}
      <div className="contents">
        <div ref={headerMarkRef} />
        <header ref={dayHeaderRef} className={`day-header is-${headerState} relative flex items-end gap-5 sm:gap-8 pb-[23px] desktop:pb-[22.75px] mb-4 desktop:mb-0`}>
          {/* 底色和粗線。縮小時往上收，粗線停在 72px 的位置 */}
          <div aria-hidden="true" className="day-header-panel absolute inset-0 bg-page border-b-[3px] border-line-strong" />
          <div className="day-header-lead relative flex items-end gap-5 sm:gap-8 min-w-0 flex-1">
            {activeDay.number && (
              <span data-morph="number" aria-hidden="true" className="font-display text-figure desktop:text-[120px] font-black text-trip tracking-tighter pb-1.5">
                {dayNumber}
              </span>
            )}
            <div className="day-header-text relative min-w-0 flex-1">
              {/* 有日期的天，滑過標題出現底線，點一下直接編輯主題 */}
              <div
                className={`day-title relative ${activeDay.key ? 'group cursor-pointer' : ''}`}
                title={dayTitle}
                {...(activeDay.key && {
                  role: 'button',
                  tabIndex: 0,
                  'aria-label': `編輯${activeDay.label}的主題：${dayTitle}`,
                  onClick: () => setIsThemeOpen(true),
                  onKeyDown: (e: React.KeyboardEvent) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setIsThemeOpen(true);
                    }
                  },
                })}
              >
                <h2 data-morph="title" className={titleClass}>
                  {activeDay.number && <span className="sr-only">{activeDay.label}：</span>}
                  {dayTitle}
                </h2>
                {/* 標題有兩行時，上面只露出第一行，這份只露出第二行，兩行才能分開移動 */}
                <p data-morph="title-rest" aria-hidden="true" className={`absolute inset-x-0 top-0 ${titleClass}`}>{dayTitle}</p>
              <span aria-hidden="true" className="day-title-cut font-display font-black">…</span>
              </div>
              <div className="relative mt-2 flex items-center gap-1 text-small text-muted-foreground">
                <p className="day-header-date">{dayMeta}</p>
              </div>
            </div>
          </div>
          {dayTickets.length > 0 && (
            <div className="day-header-ticket relative hidden desktop:block shrink-0 self-end">
              <TicketStack tickets={dayTickets} dayLabel={activeDay.label} onEdit={setEditingTicket} onDelete={setDeletingTicket} />
            </div>
          )}
        </header>

        {/* 天數一直固定在上方：手機在頁首下面；桌機在小標題列下面，小標題列收起來時貼齊最上面 */}
        <div
          ref={pillsRef}
          className={`sticky top-(--app-header-h) z-[29] mt-3 mb-6 desktop:mt-0 desktop:pt-[16px] desktop:mb-[16px] bg-page border-b border-line ${stickyMotion} ${isBar ? 'desktop:top-[72px]' : 'desktop:top-0'}`}
        >
          <DayPills days={days} activeKey={activeDay.key} onSelect={setSelectedKey} />
        </div>
      </div>

      {/* 手機：清單、地圖、細節上下排；平板：清單和地圖左右排，細節在下面；
          桌機：地圖固定在左邊，右欄是清單和細節，跟著頁面捲 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-10 items-start desktop:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] desktop:gap-y-10">
      <RouteList day={activeDay} onSelectSpot={handleListSelect} action={addMenu} className="day-content desktop:col-start-2 desktop:row-start-1" />

      <GoogleMapsRouteMap
        ref={mapRef}
        day={activeDay}
        allSpots={data.spots}
        onSelectSpot={handleSelectSpot}
        className={`desktop:col-start-1 desktop:row-start-1 desktop:row-span-2 desktop:sticky ${stickyMotion} ${isBar ? 'desktop:top-[calc(var(--day-pills-h)+88px)]' : 'desktop:top-[calc(var(--day-pills-h)+16px)]'}`}
      />

      {/* 當天的行程細節 */}
      <section className="day-content mt-2 lg:col-span-2 desktop:col-span-1 desktop:col-start-2 desktop:row-start-2 desktop:mt-0">
        <SectionHeading title="行程細節" hasLine />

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

        <div className="scroll-line pt-6 border-t border-line">
          <SyncStatus isLoading={isLoading} onReload={onReload} />
        </div>
      </section>
      </div>

      {isThemeOpen && <ThemeFormModal day={activeDay} onClose={() => setIsThemeOpen(false)} onSave={handleSaveTheme} />}
      {editingTicket && (
        <TicketFormModal
          ticket={editingTicket === 'new' ? undefined : editingTicket}
          days={days}
          defaultDate={activeDay.key}
          onClose={() => setEditingTicket(null)}
          onSave={handleSaveTicket}
        />
      )}
      {deletingTicket && (
        <DeleteModal
          title="確定要刪除這張票券嗎？"
          name={`${deletingTicket.from} → ${deletingTicket.to}`}
          warning="試算表裡的資料也會一起刪除。"
          onClose={() => setDeletingTicket(null)}
          onDelete={() => handleDeleteTicket(deletingTicket)}
        />
      )}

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
          hasLinksColumn={data.spots.some((spot) => spot.links !== undefined)}
          onLocate={onLocate}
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

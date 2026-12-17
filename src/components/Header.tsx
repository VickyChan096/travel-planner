import React, { useRef, useEffect } from 'react';
import { NavigationTab } from '../types';
import { localTotal } from '../data/expenses';
import { TripData } from '../data/tripApi';
import { formatMoney, sortTickets, tripDates } from '../data/tripView';
import { TripCover } from './TripCover';
import { LayoutList, LogOut } from 'lucide-react';

const TABS: { id: NavigationTab; label: string }[] = [
  { id: 'itinerary', label: '行程' },
  { id: 'expenses', label: '記帳' },
  { id: 'todos', label: '事項' },
];

interface HeaderProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  data: TripData;
  isOwner: boolean;
  onLeave: () => void; // 主人回到旅行清單；旅伴離開這趟旅行
}

export const Header: React.FC<HeaderProps> = ({ currentTab, onSelectTab, data, isOwner, onLeave }) => {
  const navRef = useRef<HTMLElement>(null);
  const { trip, tickets, expenses } = data;
  const ticketNumbers = [...new Set(sortTickets(tickets).map((ticket) => ticket.number).filter(Boolean))].join(' / ');
  const localSum = localTotal(expenses, trip);
  const homeSum = formatMoney(trip.spent, trip.homeCurrency);

  // Smoothly scroll active tab into view only when tabs actually overflow the container
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    if (nav.scrollWidth > nav.clientWidth + 4) {
      const activeEl = document.getElementById(`header-tab-${currentTab}`);
      if (activeEl) {
        activeEl.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    } else {
      nav.scrollLeft = 0;
    }
  }, [currentTab]);

  const handleWheel = (e: React.WheelEvent<HTMLElement>) => {
    if (navRef.current && navRef.current.scrollWidth > navRef.current.clientWidth) {
      const delta = Math.abs(e.deltaY) > Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
      if (delta !== 0) {
        navRef.current.scrollLeft += delta;
      }
    }
  };

  return (
    <header className="sticky top-0 z-40 bg-page border-b border-line font-body text-ink">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-[72px] sm:h-20">
          <div className="flex items-center gap-3 min-w-0">
            <TripCover trip={trip} />
            <div className="min-w-0">
              <h1 className="font-display text-note font-black leading-tight truncate">{trip.name}</h1>
              <p className="text-small text-muted-foreground truncate">
                {[tripDates(trip), trip.destination].filter(Boolean).join(' ')}
                {ticketNumbers && <span className="hidden md:inline">，{ticketNumbers}</span>}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('expenses')}
              className="hidden sm:block px-3 py-1.5 text-right text-small hover:underline underline-offset-4 cursor-pointer"
              title="消費記帳"
            >
              <span className="block text-muted-foreground">總累計支出</span>
              <span className="block font-bold">
                {localSum === null ? (
                  homeSum
                ) : (
                  <>
                    {formatMoney(localSum, trip.currency)} <span className="text-muted-foreground font-normal">({homeSum})</span>
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={onLeave}
              className="w-11 h-11 rounded-button flex items-center justify-center hover:bg-subtle transition cursor-pointer shrink-0"
              title={isOwner ? '所有旅行' : '離開這趟旅行'}
              aria-label={isOwner ? '所有旅行' : '離開這趟旅行'}
            >
              {isOwner ? <LayoutList className="w-5 h-5" /> : <LogOut className="w-5 h-5" />}
            </button>
          </div>
        </div>

        <nav ref={navRef} onWheel={handleWheel} className="flex gap-7 overflow-x-auto scroll-smooth">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              id={`header-tab-${id}`}
              type="button"
              aria-current={currentTab === id ? 'page' : undefined}
              onClick={() => onSelectTab(id)}
              className={`min-h-[44px] text-body whitespace-nowrap border-b-[3px] cursor-pointer shrink-0 ${
                currentTab === id ? 'border-ink font-bold' : 'border-transparent text-muted-foreground hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
};

import React, { useRef, useEffect } from 'react';
import { NavigationTab } from '../types';
import { localTotal } from '../data/expenses';
import { TripData } from '../data/tripApi';
import { formatMoney, sortTickets, tripDates } from '../data/tripView';
import { TripCover } from './TripCover';
import {
  Ticket as TicketIcon,
  Calendar,
  Compass,
  LayoutList,
  LogOut,
  Wallet,
  CheckSquare,
} from 'lucide-react';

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
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-[72px] sm:h-20">
          {/* Brand & Trip Summary */}
          <div className="flex items-center space-x-2.5 sm:space-x-3 min-w-0">
            <TripCover trip={trip} />

            <div className="min-w-0">
              <div className="flex items-center space-x-2">
                <h1 className="text-[18px] font-bold text-slate-900 tracking-tight leading-none truncate">
                  {trip.name}
                </h1>
                {ticketNumbers && (
                  <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded-lg text-xs font-medium bg-[#1f7766]/10 text-[#1f7766] border border-[#1f7766]/20">
                    <TicketIcon className="w-3 h-3 mr-1 text-[#1f7766]" />
                    {ticketNumbers}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 mt-1 flex items-center truncate">
                <Calendar className="w-3.5 h-3.5 mr-1 text-slate-400 shrink-0" />
                <span className="truncate">{[tripDates(trip), trip.destination].filter(Boolean).join(' ')}</span>
              </p>
            </div>
          </div>

          {/* Quick Expense Pill */}
          <div className="flex items-center space-x-2 sm:space-x-3">

            {/* Quick Expense Indicator */}
            <button
              onClick={() => onSelectTab('expenses')}
              className="hidden sm:flex flex-col items-end px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 transition text-right cursor-pointer"
              title="消費記帳"
            >
              <span className="text-sm text-slate-500 font-medium">
                總累計支出
              </span>
              <span className="text-sm font-bold text-slate-900 font-mono">
                {localSum === null ? (
                  homeSum
                ) : (
                  <>
                    {formatMoney(localSum, trip.currency)} <span className="text-slate-500 font-normal">({homeSum})</span>
                  </>
                )}
              </span>
            </button>

            <button
              type="button"
              onClick={onLeave}
              className="w-10 h-10 rounded-full flex items-center justify-center text-slate-500 hover:text-[#1f7766] hover:bg-slate-100 transition cursor-pointer shrink-0"
              title={isOwner ? '所有旅行' : '離開這趟旅行'}
              aria-label={isOwner ? '所有旅行' : '離開這趟旅行'}
            >
              {isOwner ? <LayoutList className="w-5 h-5" /> : <LogOut className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="w-full border-t border-slate-100">
        <div className="max-w-7xl mx-auto px-0 sm:px-6 lg:px-8">
          <nav
            ref={navRef}
            onWheel={handleWheel}
            className="w-full flex justify-center items-center space-x-1 sm:space-x-1.5 overflow-x-auto py-1.5 sm:py-2 scroll-smooth px-1 sm:px-0"
          >
          {/* 1. 行程 (itinerary) */}
          <button
            id="header-tab-itinerary"
            onClick={() => onSelectTab('itinerary')}
            className={`flex items-center justify-center px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-base font-semibold transition whitespace-nowrap cursor-pointer shrink-0 ${
              currentTab === 'itinerary'
                ? 'bg-[#1f7766] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Compass className="w-4 h-4 mr-1 shrink-0" />
            <span>行程</span>
          </button>

          {/* 2. 記帳 (expenses) */}
          <button
            id="header-tab-expenses"
            onClick={() => onSelectTab('expenses')}
            className={`flex items-center justify-center px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-base font-semibold transition whitespace-nowrap cursor-pointer shrink-0 ${
              currentTab === 'expenses'
                ? 'bg-[#1f7766] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Wallet className="w-4 h-4 mr-1 shrink-0" />
            <span>記帳</span>
          </button>

          {/* 3. 事項 (todos) */}
          <button
            id="header-tab-todos"
            onClick={() => onSelectTab('todos')}
            className={`flex items-center justify-center px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-lg text-base font-semibold transition whitespace-nowrap cursor-pointer shrink-0 ${
              currentTab === 'todos'
                ? 'bg-[#1f7766] text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <CheckSquare className="w-4 h-4 mr-1 shrink-0" />
            <span>事項</span>
          </button>
        </nav>
        </div>
      </div>
    </header>
  );
};

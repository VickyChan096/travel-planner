import React, { useState } from "react";
import { NavigationTab } from "../types";
import { localTotal } from "../data/expenses";
import { TripData } from "../data/tripApi";
import { formatMoney, tripDates } from "../data/tripView";
import { Button } from "@/components/ui/button";
import { LayoutList, LogOut, Settings } from "lucide-react";

const TABS: { id: NavigationTab; label: string }[] = [
  { id: "itinerary", label: "行程" },
  { id: "expenses", label: "記帳" },
  { id: "todos", label: "事項" },
];

interface TripRailProps {
  data: TripData;
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  isOwner: boolean;
  onLeave: () => void;
  onEdit: () => void; // 編輯旅行資訊，只有主人可以
}

// 選中的底色：這趟旅行的主色，沒選主色時用和登入畫面一樣的鐵灰
/** 桌機版左欄：封面、旅行名稱、分頁、總支出。平板和手機改用頁首 Header。 */
export const TripRail: React.FC<TripRailProps> = ({
  data,
  currentTab,
  onSelectTab,
  isOwner,
  onLeave,
  onEdit,
}) => {
  const { trip, expenses } = data;
  const localSum = localTotal(expenses, trip);
  const homeSum = formatMoney(trip.spent, trip.homeCurrency);
  const [brokenCover, setBrokenCover] = useState("");

  return (
    <aside className="trip-desk-rail hidden desktop:flex desktop:row-span-2 flex-col sticky top-0 h-screen overflow-y-auto px-6 pt-4 pb-4">
      <div>
        {/* 旅行的封面照片；沒有封面或打不開先留白 */}
        <div className="h-[120px] overflow-hidden">
          {trip.cover && trip.cover !== brokenCover && (
            <img
              src={trip.cover}
              alt=""
              referrerPolicy="no-referrer"
              onError={() => setBrokenCover(trip.cover)}
              className="w-full h-full object-cover"
            />
          )}
        </div>
      </div>

      <h1 className="mt-6 font-display text-[32px] font-black leading-tight break-words">
        {trip.name}
      </h1>
      <p className="mt-2 text-small text-muted-foreground">
        {[tripDates(trip), trip.destination].filter(Boolean).join("・")}
      </p>

      <nav className="relative mt-7 border-t border-line">
        {/* 選到的那格底色：換分頁時滑過去 */}
        <div
          aria-hidden
          className="absolute inset-x-0 top-0 h-12 bg-(--trip-fill,var(--invert)) motion-safe:transition-transform motion-safe:duration-300 motion-safe:ease-[cubic-bezier(0.3,0,0.1,1)]"
          style={{ transform: `translateY(${Math.max(0, TABS.findIndex(({ id }) => id === currentTab)) * 100}%)` }}
        />
        {TABS.map(({ id, label }, index) => {
          const isActive = currentTab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={isActive ? "page" : undefined}
              onClick={() => onSelectTab(id)}
              className={`group relative w-full h-12 flex items-center gap-4 px-4 border-b border-line text-left text-body font-bold cursor-pointer transition-colors duration-300 ${
                isActive ? "text-white" : "hover:bg-subtle"
              }`}
            >
              <span
                className={`text-small font-medium transition-colors duration-300 ${isActive ? "text-white/70" : "text-muted-foreground group-hover:text-ink"}`}
              >
                {String(index + 1).padStart(2, "0")}
              </span>
              {/* 滑過時往右挪一點 */}
              <span className={`motion-safe:transition-transform motion-safe:duration-200 ${isActive ? "" : "group-hover:translate-x-1"}`}>{label}</span>
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={() => onSelectTab("expenses")}
        className="mt-auto pt-8 text-left text-small text-muted-foreground cursor-pointer hover:underline underline-offset-4" // 推到最下面，在頁尾上方
        title="消費記帳"
      >
        總累計支出
        <span className="block mt-1 font-display text-[26px] font-black text-ink leading-tight">
          {localSum === null ? homeSum : formatMoney(localSum, trip.currency)}
        </span>
        {localSum !== null && homeSum}
      </button>

      <div className="mt-3 pt-2 border-t border-line flex items-center justify-between gap-1">
        <p className="text-small text-muted-foreground whitespace-nowrap">
          Copyright © 2026 Vicky
        </p>
        <div className="flex -mr-2">
          {isOwner && (
            <Button
              type="button"
              onClick={onEdit}
              variant="ghost"
              size="icon"
              title="編輯旅行資訊"
              aria-label="編輯旅行資訊"
            >
              <Settings />
            </Button>
          )}
          <Button
            type="button"
            onClick={onLeave}
            variant="ghost"
            size="icon"
            title={isOwner ? "所有旅行" : "離開這趟旅行"}
            aria-label={isOwner ? "所有旅行" : "離開這趟旅行"}
          >
            {isOwner ? <LayoutList /> : <LogOut />}
          </Button>
        </div>
      </div>
    </aside>
  );
};

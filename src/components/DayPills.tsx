import React from 'react';
import { DayInfo } from '../data/tripView';

interface DayPillsProps {
  days: DayInfo[];
  activeKey: string | null; // null 代表沒有選任何一天
  onSelect: (key: string) => void;
}

export const DayPills: React.FC<DayPillsProps> = ({ days, activeKey, onSelect }) => (
  <div className="flex flex-wrap items-center gap-2">
    {days.map((day) => {
      const isActive = day.key === activeKey;
      return (
        <button
          key={day.key}
          type="button"
          aria-pressed={isActive}
          onClick={() => onSelect(day.key)}
          className={`flex-1 min-w-[90px] sm:min-w-[100px] py-2 px-2.5 rounded-lg text-sm font-bold transition cursor-pointer flex flex-col items-center justify-center border ${
            isActive ? 'bg-[#1f7766] border-[#1f7766] text-white' : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
          }`}
        >
          <span className="whitespace-nowrap">{day.label}</span>
          <span className={`font-normal whitespace-nowrap mt-0.5 ${isActive ? 'text-emerald-100' : 'text-slate-500'}`}>
            {day.dateStr}
          </span>
        </button>
      );
    })}
  </div>
);

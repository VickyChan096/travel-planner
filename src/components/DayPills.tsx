import React from 'react';
import { DayInfo } from '../data/tripView';

interface DayPillsProps {
  days: DayInfo[];
  activeKey: string | null; // null 代表沒有選任何一天
  onSelect: (key: string) => void;
}

export const DayPills: React.FC<DayPillsProps> = ({ days, activeKey, onSelect }) => (
  <div className="flex flex-wrap gap-x-6 gap-y-2 font-body">
    {days.map((day) => {
      const isActive = day.key === activeKey;
      return (
        <button
          key={day.key}
          type="button"
          aria-pressed={isActive}
          onClick={() => onSelect(day.key)}
          className={`min-h-[44px] pb-1 text-left whitespace-nowrap border-b-[3px] cursor-pointer ${
            isActive ? 'border-trip text-ink' : 'border-transparent text-muted-foreground hover:text-ink'
          }`}
        >
          <span className={`block text-body leading-snug ${isActive ? 'font-bold' : 'font-medium'}`}>{day.label}</span>
          <span className="block text-small leading-snug">{day.dateStr}</span>
        </button>
      );
    })}
  </div>
);

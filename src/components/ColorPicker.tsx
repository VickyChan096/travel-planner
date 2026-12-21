import React from 'react';
import { isTooLight, TRIP_COLORS } from '../data/tripColor';

const SWATCH =
  'block w-8 h-8 rounded-full border border-line-strong outline-offset-2 peer-checked:outline-2 peer-checked:outline-ink peer-focus-visible:outline-2 peer-focus-visible:outline-ink';

/** 選一個旅行代表色。空字串代表不選，用黑色。 */
export const ColorPicker: React.FC<{ value: string; onChange: (color: string) => void }> = ({ value, onChange }) => {
  const color = value.toLowerCase();
  const isCustom = Boolean(color) && TRIP_COLORS.every((option) => option.value !== color);
  return (
    <fieldset>
      <legend className="text-small text-muted-foreground">代表色</legend>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {[{ name: '黑色', value: '' }, ...TRIP_COLORS].map((option) => (
          <label key={option.value} className="cursor-pointer" title={option.name}>
            <input
              type="radio"
              name="trip-color"
              className="peer sr-only"
              checked={color === option.value}
              onChange={() => onChange(option.value)}
              aria-label={option.name}
            />
            <span className={SWATCH} style={{ backgroundColor: option.value || 'var(--ink)' }} />
          </label>
        ))}
        <label className="relative flex items-center gap-2 cursor-pointer text-small">
          <input
            type="color"
            className="peer absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            value={color || '#2e3135'}
            onChange={(e) => onChange(e.target.value)}
            aria-label="自訂顏色"
          />
          <span
            className={`${SWATCH} ${isCustom ? 'outline-2 outline-ink' : ''}`}
            style={{ background: isCustom ? color : 'conic-gradient(#d42c0c, #f8d602, #1f7a4d, #1567fb, #6d4bc3, #d42c0c)' }}
          />
          自訂
        </label>
      </div>
      {isCustom && isTooLight(color) && <p className="mt-2 text-small text-muted-foreground">這個顏色偏淺，在白底上可能看不清楚。</p>}
    </fieldset>
  );
};

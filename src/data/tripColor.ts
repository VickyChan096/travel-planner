import { Trip } from './tripApi';

/** 在白底上都清楚的代表色。沒選時是黑色。 */
export const TRIP_COLORS = [
  { name: '海藍', value: '#1567fb' },
  { name: '朱紅', value: '#d42c0c' },
  { name: '赭黃', value: '#a86b00' },
  { name: '松綠', value: '#1f7a4d' },
  { name: '湖青', value: '#0b7a83' },
  { name: '藤紫', value: '#6d4bc3' },
  { name: '莓紅', value: '#c2286b' },
  { name: '可可', value: '#7a4a2b' },
];

/** 試算表可以手動輸入，格式不對就當作沒選。 */
export const tripColor = ({ color = '' }: Trip) => (/^#[0-9a-f]{6}$/i.test(color) ? color : undefined);

/** 和白色的對比低於 3 倍，大數字會看不清楚。 */
export function isTooLight(color: string): boolean {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const value = parseInt(color.slice(i, i + 2), 16) / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05) < 3;
}

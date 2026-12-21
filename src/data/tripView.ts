import { BACKUP_STATUS, Spot, Ticket, Trip, TripData } from './tripApi';

export interface DayInfo {
  key: string; // YYYY-MM-DD；空字串代表還沒排日期
  number: number | null; // 第幾天；行程外或沒有日期時為 null
  label: string;
  dateStr: string; // 例如「12/4 (五)」
}

export interface TripDay extends DayInfo {
  theme: string;
  spots: Spot[];
  backups: Spot[];
}

const DAY_MS = 86_400_000;
const MAX_DAYS = 366; // 避免年份打錯時產生大量按鈕
const WEEKDAYS = '日一二三四五六';

const parseDate = (date: string) => Date.parse(`${date}T00:00:00Z`);

export function shortDate(date: string): string {
  const [, month, day] = date.split('-');
  return `${Number(month)}/${Number(day)}`;
}

export function tripDates({ startDate, endDate }: Trip): string {
  if (!startDate) return '日期未定';
  return endDate && endDate !== startDate ? `${shortDate(startDate)} - ${shortDate(endDate)}` : shortDate(startDate);
}

/** 選旅行清單用的完整日期，例如 2027/04/03 – 04/05；跨年時結束日也寫年份。 */
export function tripDateRange({ startDate, endDate }: Trip): string {
  if (!startDate) return '日期未定';
  const full = (date: string) => date.replaceAll('-', '/');
  if (!endDate || endDate === startDate) return full(startDate);
  return `${full(startDate)} – ${endDate.slice(0, 4) === startDate.slice(0, 4) ? full(endDate).slice(5) : full(endDate)}`;
}

function datesBetween(start: string, end: string): string[] {
  if (!start) return [];
  const count = Math.min(MAX_DAYS, Math.max(0, (parseDate(end || start) - parseDate(start)) / DAY_MS) + 1);
  return Array.from({ length: count }, (_, i) => new Date(parseDate(start) + i * DAY_MS).toISOString().slice(0, 10));
}

const byTime = (a: Spot, b: Spot) => (a.start || '99').localeCompare(b.start || '99');

/** 旅行期間的每一天，再加上資料裡出現的其他日期（包括沒填日期），確保每筆資料都看得到。 */
export function listDays(trip: Trip, usedDates: string[]): DayInfo[] {
  const planned = datesBetween(trip.startDate, trip.endDate);
  const dates = [...new Set([...planned, ...usedDates])].sort((a, b) => (a || '9999').localeCompare(b || '9999'));
  if (dates.length === 0) dates.push('');

  return dates.map((date) => {
    const number = planned.indexOf(date) + 1;
    return {
      key: date,
      number: number || null,
      label: number ? `第 ${number} 天` : date && planned.length ? '行程外' : date ? shortDate(date) : '未排日期',
      dateStr: date ? `${shortDate(date)} (${WEEKDAYS[new Date(parseDate(date)).getUTCDay()]})` : '待安排',
    };
  });
}

export function buildDays({ trip, days, spots, tickets }: TripData): TripDay[] {
  return listDays(trip, [...spots, ...tickets].map((item) => item.date)).map((info) => {
    const ofDay = spots.filter((spot) => spot.date === info.key).sort(byTime);
    return {
      ...info,
      theme: (info.key && days.find((day) => day.date === info.key)?.theme) || '',
      spots: ofDay.filter((spot) => spot.status !== BACKUP_STATUS),
      backups: ofDay.filter((spot) => spot.status === BACKUP_STATUS),
    };
  });
}

/** 旅行途中預設為當地的今天，其他時候不預設日期（例如出發前先付的錢）。 */
export function defaultDayKey(days: DayInfo[], timeZone: string): string {
  let today = '';
  try {
    today = new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
  } catch {
    today = new Intl.DateTimeFormat('en-CA').format(new Date()); // 試算表裡填的時區無法辨識
  }
  return days.some((day) => day.key === today) ? today : '';
}

/** 搭車的項目寫成「A站 → B站」，拆出起點和終點的名稱；其他項目回傳 null */
export function routeEnds({ category, name }: Pick<Spot, 'category' | 'name'>): [string, string] | null {
  if (category !== '交通' && category !== '航班') return null;
  const stops = name.split('→').map((stop) => stop.trim()).filter(Boolean);
  return stops.length > 1 ? [stops[0], stops[stops.length - 1]] : null;
}

export interface SpotPlace extends Pick<Spot, 'id' | 'name' | 'address' | 'mapUrl' | 'lat' | 'lng'> {
  role: '' | '起點' | '終點';
}

/** 一個項目在地圖上的位置：一般是一個，「A → B」有起點和終點兩個 */
export function placesOf(spot: Spot): SpotPlace[] {
  const { id, name, address, mapUrl, lat, lng, endPlace = '', endLat = null, endLng = null } = spot;
  const ends = routeEnds(spot);
  if (!ends) return [{ id, name, address, mapUrl, lat, lng, role: '' }];
  const isUrl = /^https?:/i.test(endPlace);
  return [
    { id, name: ends[0], address, mapUrl, lat, lng, role: '起點' },
    { id: `${id}-end`, name: ends[1], address: isUrl ? '' : endPlace, mapUrl: isUrl ? endPlace : '', lat: endLat, lng: endLng, role: '終點' },
  ];
}

export const timeSlot = ({ start, end }: Spot) => [start, end].filter(Boolean).join(' - ');

/** 由開始與結束時間算出停留時間；跨過午夜也可以。 */
export function stayText({ start, end }: Pick<Spot, 'start' | 'end'>): string {
  if (!start || !end) return '';
  const minutesOf = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3));
  const total = (minutesOf(end) - minutesOf(start) + 1440) % 1440;
  if (!total) return '';
  return [total >= 60 && `${Math.floor(total / 60)} 小時`, total % 60 && `${total % 60} 分鐘`].filter(Boolean).join(' ');
}

/** 沒填所需時間時由出發和抵達時間推算；飛機可能跨時區，所以不推算。 */
export const ticketDuration = ({ type, duration, departure, arrival }: Ticket) =>
  duration || (type === '飛機' ? '' : stayText({ start: departure, end: arrival }));

export const sortTickets = (tickets: Ticket[]) =>
  [...tickets].sort((a, b) =>
    `${a.date || '9999'} ${a.departure || '99'}`.localeCompare(`${b.date || '9999'} ${b.departure || '99'}`)
  );

/** 換算出來的金額四捨五入到整數；使用者輸入的金額有小數就照實顯示（例如 US$12.50）。 */
export function formatMoney(amount: number, currency: string, isExact = false): string {
  const maximumFractionDigits = isExact && !Number.isInteger(amount) ? 2 : 0;
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency, maximumFractionDigits }).format(amount);
  } catch {
    return `${Math.round(amount).toLocaleString()} ${currency}`; // 試算表裡填的不是標準幣別代碼
  }
}

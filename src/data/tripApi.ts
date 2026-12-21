// 和試算表腳本（apps-script/Code.gs）溝通的唯一出入口。

export interface Trip {
  id: string;
  version: string;
  name: string;
  startDate: string; // YYYY-MM-DD，未填為空字串
  endDate: string;
  destination: string;
  members: string[];
  currency: string;
  homeCurrency: string;
  timezone: string;
  cover: string;
  // 舊版腳本沒有下面四項
  location?: string; // 手動填的座標，例如 25.03, 121.56
  color?: string; // 代表色，例如 #1567fb
  lat?: number | null; // 用目的地查到的座標
  lng?: number | null;
  archived: boolean;
  spent: number; // 已換算成 homeCurrency
  inviteCode?: string; // 只有主人看得到
}

/** 可以在 App 裡編輯的旅行欄位；其他欄位由腳本補上預設值。 */
export type TripInput = Pick<Trip, 'name' | 'startDate' | 'endDate' | 'destination' | 'currency' | 'cover'> & {
  members: string; // 用逗號分隔
  location: string;
  color: string;
};

export const TICKET_TYPES = ['高鐵', '台鐵', '客運', '飛機', '出租車', '船', '其他']; // 要和 Code.gs 的選項一致
export const TICKET_KINDS = ['去程', '回程', '轉乘'];

export interface Ticket {
  id: string;
  version: string;
  date: string;
  type: string; // TICKET_TYPES
  kind: string; // TICKET_KINDS
  company: string;
  number: string; // 車次或航班號碼
  from: string;
  to: string;
  departure: string;
  arrival: string;
  duration: string;
}

export type TicketInput = Omit<Ticket, 'id' | 'version'>;

export interface DayTheme {
  id: string;
  version: string;
  date: string;
  theme: string;
}

export const MAX_THEME = 30; // 每日主題的字數，再長標題兩行放不下

export type DayThemeInput = Omit<DayTheme, 'id' | 'version'>;

export const SPOT_CATEGORIES = ['景點', '餐廳', '購物', '住宿', '交通', '航班', '其他'];
export const BACKUP_STATUS = '備案';

export interface Spot {
  id: string;
  version: string;
  date: string;
  start: string; // HH:mm
  end: string;
  name: string;
  category: string;
  status: string;
  address: string;
  mapUrl: string;
  endPlace?: string; // 「A → B」的終點：連結、地址或座標。舊版腳本沒有這三欄
  endLat?: number | null;
  endLng?: number | null;
  description: string;
  links?: string; // 相關連結，一行一個「名稱：網址」。舊版腳本沒有這欄
  image: string;
  lat: number | null; // 座標由腳本查詢，查不到時為 null
  lng: number | null;
}

/** 可以由 App 寫入的欄位。 */
export type SpotInput = Omit<Spot, 'id' | 'version' | 'lat' | 'lng' | 'endLat' | 'endLng'>;

/** 用連結、地址或座標查到的位置 */
export interface FoundPlace {
  lat: number;
  lng: number;
  address: string;
  name: string; // 只有完整的地點連結才有
  isExact: boolean; // false 代表只找到相近的位置
}

export const EXPENSE_CATEGORIES = ['餐飲', '交通', '購物', '門票', '住宿', '其他'];
export const PAYMENT_METHODS = ['現金', '信用卡', '交通卡', '行動支付'];

export interface Expense {
  id: string;
  version: string;
  date: string;
  item: string;
  amount: number | null;
  currency: string;
  rate: number | null;
  category: string;
  paidBy: string;
  splitWith: string;
  payment: string;
  note: string;
}

export type ExpenseInput = Omit<Expense, 'id' | 'version'>;

export const TODO = '待辦';
export const PACKING = '行李';

export interface ChecklistEntry {
  id: string;
  version: string;
  kind: string;
  title: string;
  category: string;
  owner: string;
  dueDate: string;
  important: boolean;
  done: boolean;
}

export type ChecklistInput = Omit<ChecklistEntry, 'id' | 'version' | 'done'>;

export interface TripLink {
  id: string;
  version: string;
  title: string;
  url: string;
  kind: string;
}

export interface TripData {
  trip: Trip;
  tickets: Ticket[];
  days: DayTheme[];
  spots: Spot[];
  expenses: Expense[];
  checklist: ChecklistEntry[];
  links: TripLink[];
}

/** 一次套用多筆修改。update 只帶有改變的欄位。 */
export interface TableChanges {
  add: Record<string, unknown>[];
  update: { id: string; version: string; item: Record<string, unknown> }[];
  remove: { id: string; version: string }[];
}

export type TripImportTable = 'days' | 'spots' | 'tickets';

export interface TripImport {
  trip?: Record<string, string>;
  version?: string; // 修改現有旅行的資料時需要
  changes: Partial<Record<TripImportTable, TableChanges>>;
}

export interface Connection {
  url: string;
  passcode: string;
}

export interface TripList {
  version?: number; // 腳本版本，第 7 版開始提供
  role: 'owner' | 'guest';
  trips: Trip[];
}

const SCRIPT_URL = /^https:\/\/script\.google\.com\/(a\/)?macros\/([^/]+\/)?s\/[\w-]+\/exec$/;

export const isScriptUrl = (url: string) => SCRIPT_URL.test(url);

export interface Invite {
  url: string;
  code: string; // 舊的邀請連結沒有邀請碼，要自己輸入
}

/** 邀請資料放在 # 後面，瀏覽器不會把它送到網站伺服器。 */
export const inviteLink = ({ url, code }: Invite) =>
  `${location.origin}${location.pathname}#${new URLSearchParams({ trip: url, code })}`;

export function readInvite(): Invite | null {
  const params = new URLSearchParams(location.hash.slice(1));
  const url = params.get('trip') || '';
  return isScriptUrl(url) ? { url, code: params.get('code') || '' } : null;
}

/** 和腳本的規則一樣：不分大小寫，也忽略符號。 */
export const isSameCode = (a: string, b: string) => {
  const clean = (text: string) => text.toUpperCase().replace(/[^0-9A-Z]/g, '');
  return clean(a) === clean(b);
};

export class TripApiError extends Error {
  constructor(public code: string, message: string) {
    super(message);
  }
}

export const outdatedError = () =>
  new TripApiError('OUTDATED', '試算表裡的腳本是舊版，請更新腳本並部署新版本後再試');

/** 確認資料是目前版本的格式，避免舊腳本或舊暫存讓畫面出錯。 */
export const isCurrentFormat = (data: TripData) => Array.isArray(data.tickets);

export async function callScript<T>(
  { url, passcode }: Connection,
  action: string,
  params: Record<string, unknown> = {}
): Promise<T> {
  let body: { ok: true; data: T } | { ok: false; code: string; message: string };
  try {
    const res = await fetch(url, {
      method: 'POST',
      // text/plain 可避免瀏覽器先送 OPTIONS 請求（Apps Script 不支援）
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ ...params, action, passcode }),
    });
    body = await res.json();
  } catch {
    throw new TripApiError('OFFLINE', '連不上試算表，請檢查網路或腳本網址');
  }
  if (body.ok === false && body.message === '不支援的操作') throw outdatedError();
  if (body.ok === false) throw new TripApiError(body.code, body.message);
  return body.data;
}

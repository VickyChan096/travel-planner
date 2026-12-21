// 把一趟旅行的行程和交通票券轉成文字檔，讓 AI 或人修改，再比對出哪些地方改了。
// 記帳和清單刻意不放進來，避免 AI 改到，也不會把花費交給它。
import { LineCounter, parseDocument, stringify, visit } from 'yaml';
import {
  MAX_THEME,
  BACKUP_STATUS,
  SPOT_CATEGORIES,
  TICKET_KINDS,
  TICKET_TYPES,
  TableChanges,
  TripData,
  TripImport,
  TripImportTable,
} from './tripApi';
import { buildDays } from './tripView';

type Value = string | number;
type Values = Record<string, Value>;
type Entry = { id: string; version: string };

interface FieldDef {
  key: string;
  label: string;
  type?: 'number' | 'date' | 'time' | 'url'; // 沒寫代表文字
  options?: string[];
  required?: boolean;
}

const ID = '編號';
const ID_LENGTH = 8; // 完整編號太長，檔案裡只放開頭
const TIME = '時間';
const DAYS = '每日行程';
const SPOTS = '地點';
const UNDATED = '未定';

const TRIP_FIELDS: FieldDef[] = [
  { key: 'name', label: '名稱', required: true },
  { key: 'startDate', label: '開始日期', type: 'date' },
  { key: 'endDate', label: '結束日期', type: 'date' },
  { key: 'destination', label: '目的地' },
  { key: 'members', label: '成員' },
  { key: 'currency', label: '當地幣別' },
  { key: 'timezone', label: '當地時區' },
  { key: 'cover', label: '封面圖片', type: 'url' },
];

const SPOT_FIELDS: FieldDef[] = [
  { key: 'name', label: '名稱', required: true },
  { key: 'category', label: '類別', options: SPOT_CATEGORIES },
  { key: 'status', label: '狀態', options: ['確定', BACKUP_STATUS] },
  { key: 'address', label: '地址' },
  { key: 'mapUrl', label: '地圖連結', type: 'url' },
  { key: 'endPlace', label: '終點位置' },
  { key: 'description', label: '說明' },
  { key: 'links', label: '相關連結' },
  { key: 'image', label: '圖片', type: 'url' },
];

interface Section {
  table: 'spots' | 'tickets';
  title: string;
  fields: FieldDef[];
  nameOf: (item: Values) => Value;
  matchBy: string[]; // 沒有編號時，用這些欄位找出同一筆
}

const TICKETS: Section = {
  table: 'tickets',
  title: '交通票券',
  fields: [
    { key: 'date', label: '日期', type: 'date' },
    { key: 'type', label: '交通工具', options: TICKET_TYPES },
    { key: 'kind', label: '行程', options: TICKET_KINDS },
    { key: 'company', label: '公司' },
    { key: 'number', label: '車次或航班' },
    { key: 'from', label: '出發地', required: true },
    { key: 'to', label: '目的地' },
    { key: 'departure', label: '出發', type: 'time' },
    { key: 'arrival', label: '抵達', type: 'time' },
    { key: 'duration', label: '所需時間' },
  ],
  nameOf: (item) => `${item.from} → ${item.to}`,
  matchBy: ['date', 'from', 'to'],
};

const SPOT_SECTION: Section = {
  table: 'spots',
  title: SPOTS,
  fields: [
    { key: 'date', label: '日期', type: 'date' },
    { key: 'start', label: '開始', type: 'time' },
    { key: 'end', label: '結束', type: 'time' },
    ...SPOT_FIELDS,
  ],
  nameOf: (item) => item.name,
  matchBy: ['date', 'name'],
};

// ---------- 匯出 ----------

const RULES = `這是旅行 App 的行程檔，可以交給 AI 修改，也可以自己編輯。改好後貼回 App，確認差異才會存檔。

給 AI 的規則：
1. 回覆時用同樣的 YAML 格式，放在一個程式碼區塊裡，欄位名稱不要改。只要輸出有改到的日子，其他天可以省略。
2. 有輸出的日子，要列出當天全部的地點。沒改的地點只寫編號就好；要刪除的地點不要列出來。交通票券也是一樣。
3. 「${ID}」用來辨認原本的資料：請保留，移到別天時也一起帶走，並輸出原本那天和新的那天。新增的項目不要寫編號。
4. 欄位沒寫代表維持原樣，要清空請寫 ""。
5. 日期寫 2026-04-01，時間寫 09:00 - 10:30（24 小時制，也可以只寫開始時間）。每天的主題最多 ${MAX_THEME} 個字。
6. 類別只能是：${SPOT_CATEGORIES.join('、')}。狀態只能是：確定、${BACKUP_STATUS}。搭車寫成一個地點，名稱是「A站 → B站」、類別是交通，地址寫 A 站，終點位置寫 B 站的地址。
7. 時間要合理：留意營業時間、交通時間，同一天的地點不要重疊。不確定的資訊請告訴我，不要自己編。
8. 文字裡有冒號或 # 時，請用雙引號包起來。`;

const EXAMPLE = {
  旅行: { 名稱: '台南兩日遊', 開始日期: '2027-01-09', 結束日期: '2027-01-10', 目的地: '台南', 成員: '小明、小華', 當地幣別: 'TWD', 當地時區: 'Asia/Taipei' },
  [DAYS]: [
    {
      日期: '2027-01-09',
      主題: '古蹟與小吃',
      [SPOTS]: [
        {
          [TIME]: '10:00 - 11:30',
          名稱: '赤崁樓',
          類別: '景點',
          地址: '台南市中西區民族路二段212號',
          說明: '從火車站搭公車。先看古蹟，再去附近吃小吃',
        },
        { 名稱: '神農街', 類別: '景點', 狀態: BACKUP_STATUS },
      ],
    },
  ],
  交通票券: [{ 日期: '2027-01-09', 交通工具: '高鐵', 行程: '去程', 出發地: '台北', 目的地: '台南', 出發: '07:30', 抵達: '09:15' }],
};

const toYaml = (content: unknown, intro = RULES) =>
  `${intro.split('\n').map((line) => `# ${line}`.trim()).join('\n')}\n\n${stringify(content, { lineWidth: 0 })}`;

const isEmpty = (value: unknown) => value === '' || value === null || value === undefined;

const exportItem = (item: object, fields: FieldDef[]) =>
  Object.fromEntries(
    fields.map(({ key, label }) => [label, (item as Values)[key]]).filter(([, value]) => !isEmpty(value))
  );

const exportId = (item: Entry) => ({ [ID]: item.id.slice(0, ID_LENGTH) });

export function exportTrip(data: TripData): string {
  return toYaml({
    旅行: exportItem({ ...data.trip, members: data.trip.members.join('、') }, TRIP_FIELDS),
    [DAYS]: buildDays(data).map((day) => ({
      日期: day.key || UNDATED,
      ...(day.theme && { 主題: day.theme }),
      [SPOTS]: [...day.spots, ...day.backups].map((spot) => ({
        ...exportId(spot),
        ...(spot.start && { [TIME]: spot.end ? `${spot.start} - ${spot.end}` : spot.start }),
        ...exportItem({ ...spot, status: spot.status === BACKUP_STATUS ? BACKUP_STATUS : '' }, SPOT_FIELDS),
      })),
    })),
    ...(data.tickets.length && {
      [TICKETS.title]: data.tickets.map((ticket) => ({ ...exportId(ticket), ...exportItem(ticket, TICKETS.fields) })),
    }),
  });
}

/** 還沒有旅行時，讓 AI 依照這個範例規劃一趟新的。 */
export const exportTemplate = () => toYaml(EXAMPLE, `${RULES}\n\n下面是格式範例，請換成新的行程：`);

// ---------- 讀取 ----------

interface ParsedItem {
  id: string;
  values: Values; // 只有檔案裡寫到的欄位
}

export interface ParsedFile {
  trip: Values;
  themes: { date: string; theme: string }[];
  dates: string[]; // 檔案裡有哪幾天；其他天不會被當成要刪除
  tables: Partial<Record<Section['table'], ParsedItem[]>>; // 檔案裡沒有的部分不會出現，也就不會被更動
  ignored: string[];
}

export class TripFileError extends Error {}

function throwIfAny(errors: string[]) {
  if (!errors.length) return;
  const more = errors.length > 5 ? `\n…還有 ${errors.length - 5} 個問題` : '';
  throw new TripFileError(errors.slice(0, 5).join('\n') + more);
}

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function isRealDate(text: string): boolean {
  const date = new Date(`${text}T00:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(date.getTime()) && date.toISOString().startsWith(text);
}

function readDate(text: string): string | null {
  const match = text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
  const date = match ? `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}` : '';
  return isRealDate(date) ? date : null;
}

function readTime(text: string): string | null {
  const match = text.match(/^(\d{1,2}):(\d{2})$/);
  const time = match ? `${match[1].padStart(2, '0')}:${match[2]}` : '';
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : null;
}

/** 取出 AI 回覆裡的程式碼區塊；沒有的話就當作整段都是檔案內容。 */
function extractYaml(text: string): string {
  const blocks = [...text.matchAll(/^[ \t]*```[^\n]*\n([\s\S]*?)^[ \t]*```/gm)].map((match) => match[1]);
  return blocks.sort((a, b) => b.length - a.length)[0] ?? text;
}

export function parseTripFile(text: string): ParsedFile {
  const lineCounter = new LineCounter();
  const doc = parseDocument(extractYaml(text), { lineCounter });
  if (doc.errors.length) {
    const { line } = lineCounter.linePos(doc.errors[0].pos[0]);
    throw new TripFileError(`第 ${line} 行附近的格式有誤。可以把這句話貼給 AI，請它修正後重新輸出。`);
  }
  // 保留原本的寫法，避免沒加引號的車次 0803 變成 803
  visit(doc, {
    Scalar: (_key, node) => {
      if (typeof node.value === 'number' && node.source) node.value = node.source;
    },
  });
  const root: unknown = doc.toJS();
  const errors: string[] = [];
  const ignored = new Set<string>();
  const result: ParsedFile = { trip: {}, themes: [], dates: [], tables: {}, ignored: [] };

  const readValue = ({ label, type, options, required }: FieldDef, raw: unknown, where: string): Value => {
    const value = raw === null || raw === undefined ? '' : Array.isArray(raw) ? raw.join('、') : raw;
    const fail = (reason: string) => {
      errors.push(`${where}的「${label}」${reason}`);
      return '';
    };
    if (typeof value === 'object') return fail('格式有誤');
    const content = String(value).trim();
    if (!content) return required ? fail('不能空白') : '';
    if (type === 'number') {
      const number = Number(content);
      return Number.isFinite(number) && number >= 0 ? number : fail('必須是 0 以上的數字');
    }
    if (type === 'date') return readDate(content) ?? fail(`「${content}」不是正確的日期`);
    if (type === 'time') return readTime(content) ?? fail(`「${content}」不是正確的時間`);
    if (options && !options.includes(content)) return fail(`只能是：${options.join('、')}`);
    return content;
  };

  const readItem = (raw: unknown, fields: FieldDef[], where: string, extraKeys: string[] = []): Values => {
    if (!isObject(raw)) {
      errors.push(`${where}格式有誤`);
      return {};
    }
    Object.keys(raw)
      .filter((key) => ![ID, ...extraKeys].includes(key) && !fields.some((field) => field.label === key))
      .forEach((key) => ignored.add(key));
    return Object.fromEntries(
      fields.filter(({ label }) => label in raw).map((field) => [field.key, readValue(field, raw[field.label], where)])
    );
  };

  const readList = (raw: unknown, title: string): unknown[] => {
    if (raw === null || raw === undefined) return [];
    if (Array.isArray(raw)) return raw;
    errors.push(`「${title}」應該是清單`);
    return [];
  };

  const idOf = (raw: unknown) => (isObject(raw) ? String(raw[ID] ?? '').trim() : '');
  const titles = ['旅行', DAYS, TICKETS.title];
  if (!isObject(root) || !titles.some((title) => title in root)) {
    throw new TripFileError('這不是行程檔。請貼上 AI 回覆的完整內容，或選擇從這裡下載的檔案。');
  }
  Object.keys(root).filter((key) => !titles.includes(key)).forEach((key) => ignored.add(key));

  if (root.旅行) result.trip = readItem(root.旅行, TRIP_FIELDS, '旅行');

  if (DAYS in root) {
    result.tables.spots = [];
    readList(root[DAYS], DAYS).forEach((day, dayIndex) => {
      const where = `第 ${dayIndex + 1} 天`;
      if (!isObject(day)) {
        errors.push(`${where}格式有誤`);
        return;
      }
      const dateText = String(day.日期 ?? '').trim();
      const date = dateText === UNDATED ? '' : readDate(dateText);
      if (date === null) {
        errors.push(`${where}的日期「${dateText}」有誤`);
        return;
      }
      if (SPOTS in day) result.dates.push(date);
      readItem(day, [], where, ['日期', '主題', SPOTS]);
      if (date && '主題' in day) result.themes.push({ date, theme: String(day.主題 ?? '').trim() });
      readList(day[SPOTS], SPOTS).forEach((raw, index) => {
        const spotWhere = `${date || UNDATED} 第 ${index + 1} 個地點`;
        const values: Values = { date, ...readItem(raw, SPOT_FIELDS, spotWhere, [TIME]) };
        if (isObject(raw) && TIME in raw) {
          const timeText = String(raw[TIME] ?? '').trim();
          const times = timeText ? timeText.split(/\s*[-–—~～到]\s*/).map(readTime) : ['', ''];
          if (times.length > 2 || times.includes(null)) errors.push(`${spotWhere}的時間「${timeText}」有誤`);
          values.start = times[0] || '';
          values.end = times[1] || '';
        }
        result.tables.spots!.push({ id: idOf(raw), values });
      });
    });
  }

  if (TICKETS.title in root) {
    result.tables.tickets = readList(root[TICKETS.title], TICKETS.title).map((raw, index) => ({
      id: idOf(raw),
      values: readItem(raw, TICKETS.fields, `${TICKETS.title}第 ${index + 1} 項`),
    }));
  }

  throwIfAny(errors);
  result.ignored = [...ignored];
  return result;
}

// ---------- 比對差異 ----------

export interface ChangeLine {
  title: string;
  details: string[];
}

export interface TripDiff {
  content: TripImport;
  added: ChangeLine[];
  updated: ChangeLine[];
  removed: ChangeLine[]; // 檔案裡沒有的項目，由使用者決定要不要刪除
  removals: TripImport['changes'];
}

const normalize = (value: unknown): Value => (value === null || value === undefined ? '' : (value as Value));
const shown = (value: Value) => {
  const text = String(value);
  return !text ? '（空白）' : text.length > 24 ? `${text.slice(0, 24)}…` : text;
};

const emptyChanges = (): TableChanges => ({ add: [], update: [], remove: [] });

/**
 * 找出檔案裡每一筆對應的現有資料：先看編號，再看內容，最後才看名稱（例如移到別天）。
 * 檔案沒列出的日子（isListed 為 false）不比對名稱，避免新增同名地點時把那天的搬走。
 */
function matchItems(
  parsed: ParsedItem[],
  current: Entry[],
  { matchBy, nameOf }: Section,
  isListed: (entry: Entry) => boolean
): Map<ParsedItem, Entry> {
  const matches = new Map<ParsedItem, Entry>();
  const free = new Set(current);
  const link = (item: ParsedItem, found?: Entry) => {
    if (!found) return;
    matches.set(item, found);
    free.delete(found);
  };
  const unmatched = () => parsed.filter((item) => !matches.has(item));
  const asValues = (entry: Entry) => entry as unknown as Values;

  parsed.forEach((item) => {
    if (item.id.length >= ID_LENGTH) link(item, [...free].find((entry) => entry.id.startsWith(item.id)));
  });
  unmatched().forEach((item) =>
    link(item, [...free].find((entry) => matchBy.every((key) => normalize(item.values[key]) === normalize(asValues(entry)[key]))))
  );
  unmatched().forEach((item) => {
    const name = nameOf(item.values);
    const sameName = [...free].filter((entry) => isListed(entry) && nameOf(asValues(entry)) === name);
    const isOnlyOne = unmatched().filter((other) => nameOf(other.values) === name).length === 1;
    if (sameName.length === 1 && isOnlyOne) link(item, sameName[0]);
  });
  return matches;
}

/** data 沒有值代表建立新的旅行。旅伴不能修改旅行資料，所以 canEditTrip 為 false 時會略過那部分。 */
export function diffTrip(file: ParsedFile, data: TripData | undefined, canEditTrip: boolean): TripDiff {
  const diff: TripDiff = { content: { changes: {} }, added: [], updated: [], removed: [], removals: {} };
  const changesOf = (table: TripImportTable) => (diff.content.changes[table] ??= emptyChanges());

  // 只檢查要寫入的網址；試算表裡原本就有的不擋
  const urlErrors: string[] = [];
  const checkUrls = (values: Values, fields: FieldDef[], title: string) =>
    fields.forEach(({ key, label, type }) => {
      const value = values[key];
      if (type === 'url' && value && !/^https:\/\//i.test(String(value))) {
        urlErrors.push(`「${title}」的「${label}」必須以 https:// 開頭`);
      }
    });

  const compare = (values: Values, current: Values, fields: FieldDef[]) => {
    const changed = fields.filter(({ key }) => key in values && normalize(current[key]) !== values[key]);
    return {
      item: Object.fromEntries(changed.map(({ key }) => [key, values[key]])),
      details: changed.map(({ key, label }) => `${label}：${shown(normalize(current[key]))} → ${shown(values[key])}`),
    };
  };

  if (canEditTrip) {
    const current = data ? { ...data.trip, members: data.trip.members.join('、') } : {};
    const { item, details } = compare(file.trip, current as unknown as Values, TRIP_FIELDS);
    if (details.length) {
      checkUrls(item, TRIP_FIELDS, '旅行');
      diff.content.trip = item as Record<string, string>;
      diff.content.version = data?.trip.version;
      diff[data ? 'updated' : 'added'].push({ title: `旅行「${file.trip.name || data?.trip.name}」`, details: data ? details : [] });
    }
  }

  file.themes.forEach(({ date, theme }) => {
    const current = data?.days.find((day) => day.date === date);
    if ((current?.theme || '') === theme) return;
    if (current) changesOf('days').update.push({ id: current.id, version: current.version, item: { theme } });
    else changesOf('days').add.push({ date, theme });
    diff[current ? 'updated' : 'added'].push({ title: `${date} 的主題`, details: [shown(theme)] });
  });

  [SPOT_SECTION, TICKETS].forEach((section) => {
    const parsed = file.tables[section.table];
    if (!parsed) return;
    const current = (data?.[section.table] || []) as Entry[];
    const isListed = (entry: Entry) =>
      section !== SPOT_SECTION || file.dates.includes((entry as unknown as Values).date as string);
    const matches = matchItems(parsed, current, section, isListed);
    const titleOf = (item: Values) =>
      [section === SPOT_SECTION ? '' : section.title, item.date, section.nameOf(item)].filter(Boolean).join(' ');

    parsed.forEach((item) => {
      const entry = matches.get(item);
      if (!entry) {
        const missing = section.fields.find(({ key, required }) => required && isEmpty(item.values[key]));
        if (missing) throw new TripFileError(`新增的「${titleOf(item.values) || section.title}」少了「${missing.label}」`);
        checkUrls(item.values, section.fields, titleOf(item.values));
        changesOf(section.table).add.push(item.values);
        diff.added.push({ title: titleOf(item.values), details: [] });
        return;
      }
      const existing = entry as unknown as Values;
      const { item: changed, details } = compare(item.values, existing, section.fields);
      if (!details.length) return;
      checkUrls(changed, section.fields, titleOf(existing));
      changesOf(section.table).update.push({ id: entry.id, version: entry.version, item: changed });
      diff.updated.push({ title: titleOf(existing), details });
    });

    const kept = new Set(matches.values());
    const missing = current.filter((entry) => !kept.has(entry) && isListed(entry));
    if (missing.length) {
      diff.removals[section.table] = { ...emptyChanges(), remove: missing.map(({ id, version }) => ({ id, version })) };
      diff.removed.push(...missing.map((entry) => ({ title: titleOf(entry as unknown as Values), details: [] })));
    }
  });
  throwIfAny(urlErrors);
  return diff;
}

/** 把使用者同意的刪除併入要送出的內容。 */
export function withRemovals({ content, removals }: TripDiff): TripImport {
  const changes = { ...content.changes };
  (Object.keys(removals) as TripImportTable[]).forEach((table) => {
    changes[table] = { ...(changes[table] || emptyChanges()), remove: removals[table]!.remove };
  });
  return { ...content, changes };
}

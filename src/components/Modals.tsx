import React, { useState } from 'react';
import { BACKUP_STATUS, FoundPlace, MAX_THEME, Spot, SPOT_CATEGORIES, SpotInput, Ticket, TICKET_KINDS, TICKET_TYPES, TicketInput, Trip, TripInput } from '../data/tripApi';
import { parsePoint } from '../data/destination';
import { MAX_LINKS, readNotes, SpotLink, writeNotes } from '../data/spotLinks';
import { placesOf, routeEnds, TripDay } from '../data/tripView';
import { ColorPicker } from './ColorPicker';
import { PlaceField, toPlaceFields, urlIn } from './PlaceField';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Plus, RefreshCw, Trash2, X } from 'lucide-react';

interface ModalProps {
  title: string;
  maxWidth: string;
  isBusy: boolean; // 儲存途中不能關閉，避免以為已取消
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode; // 固定在下面的按鈕列，不跟著捲動
}

// 桌機畫面寬，每種彈窗都再大一級
const DESKTOP_WIDTH: Record<string, string> = {
  'max-w-sm': 'desktop:max-w-md',
  'max-w-md': 'desktop:max-w-xl',
  'max-w-lg': 'desktop:max-w-2xl',
  'max-w-xl': 'desktop:max-w-3xl',
};

export const Modal: React.FC<ModalProps> = ({ title, maxWidth, isBusy, onClose, children, footer }) => (
  <Dialog open onOpenChange={(isOpen) => !isOpen && !isBusy && onClose()}>
    {/* 標題和關閉鈕固定在上面、按鈕列固定在下面，只有中間捲動 */}
    <DialogContent className={`${maxWidth} ${DESKTOP_WIDTH[maxWidth] ?? ''} flex flex-col overflow-hidden`}>
      <DialogTitle className="shrink-0 font-display text-place font-black mb-5 pr-10">{title}</DialogTitle>
      {/* 左右各多留一點再往外推回去，欄位的外框和焦點光暈才不會被捲動區切掉 */}
      <div className="min-h-0 -mx-5 px-5 sm:-mx-6 sm:px-6 overflow-y-auto overscroll-contain">{children}</div>
      {footer}
      {/* 放在最後，打開視窗時才會先選到第一個欄位 */}
      <DialogClose
        disabled={isBusy}
        render={<Button variant="ghost" size="icon" className="absolute top-3 right-3" aria-label="關閉" />}
      >
        <X />
      </DialogClose>
    </DialogContent>
  </Dialog>
);

/** 執行存檔或刪除，並記錄進行中與錯誤狀態。成功後由外層關閉視窗。 */
export function useSubmit() {
  const [isBusy, setIsBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (work: () => Promise<void>) => {
    setIsBusy(true);
    setError('');
    try {
      await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : '儲存失敗，請稍後再試');
      setIsBusy(false);
    }
  };
  return { isBusy, error, submit };
}

const ErrorText: React.FC<{ message: string }> = ({ message }) =>
  message ? (
    <p role="alert" className="alert-text">
      {message}
    </p>
  ) : null;

export const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode }> = ({ label, required, children }) => (
  <label className="block">
    <span className="block text-small text-muted-foreground">
      {label}
      {required && <span className="text-ink font-bold">*</span>}
    </span>
    {children}
  </label>
);

// 放在捲動區外面（Modal 的 footer），用 form 屬性送出對應的表單；放在捲動區裡黏住的話，Chrome 會讓欄位文字從按鈕列下面漏出來
export const FormActions: React.FC<{ formId: string; isBusy: boolean; error: string; onClose: () => void }> = ({ formId, isBusy, error, onClose }) => (
  <div className="shrink-0 -mx-5 px-5 sm:-mx-6 sm:px-6 pt-4 space-y-3 border-t border-line">
    <ErrorText message={error} />
    <div className="flex items-center justify-end space-x-2">
      <Button
        type="button"
        onClick={onClose}
        disabled={isBusy}
        variant="outline"
      >
        取消
      </Button>
      <Button
        type="submit"
        form={formId}
        disabled={isBusy}
      >
        {isBusy && <RefreshCw className="animate-spin" />}
        {isBusy ? '儲存中…' : '儲存'}
      </Button>
    </div>
  </div>
);

const CURRENCIES = [
  ['TWD', '台幣'], ['JPY', '日圓'], ['KRW', '韓元'], ['HKD', '港幣'], ['CNY', '人民幣'], ['THB', '泰銖'], ['VND', '越南盾'],
  ['SGD', '新加坡幣'], ['MYR', '馬來西亞令吉'], ['USD', '美元'], ['EUR', '歐元'], ['GBP', '英鎊'], ['AUD', '澳幣'],
];

interface PickerProps {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  className?: string;
  'aria-label'?: string;
}

/** 下拉選單。 */
export const Picker: React.FC<PickerProps> = ({ value, onChange, options, ...props }) => (
  <Select items={options} value={value} onValueChange={(next) => onChange(next ?? '')}>
    <SelectTrigger {...props} />
    <SelectContent>
      {options.map((option) => (
        <SelectItem key={option.value} value={option.value}>
          {option.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

/** 選項的文字和值相同時使用。 */
export const toOptions = (names: string[]) => names.map((name) => ({ value: name, label: name }));

export const CurrencySelect: React.FC<{ value: string; onChange: (currency: string) => void }> = ({ value, onChange }) => {
  const options = CURRENCIES.map(([code, name]) => ({ value: code, label: `${name} ${code}` }));
  const isListed = options.some((option) => option.value === value);
  return <Picker value={value} onChange={onChange} options={isListed ? options : [{ value, label: value }, ...options]} />;
};

interface TripFormModalProps {
  trip?: Trip; // 沒有代表新增
  canSetPlace: boolean; // 舊版腳本沒有座標和代表色
  onClose: () => void;
  onSave: (trip: TripInput) => Promise<void>;
}

export const TripFormModal: React.FC<TripFormModalProps> = ({ trip, canSetPlace, onClose, onSave }) => {
  const { isBusy, error, submit } = useSubmit();
  const [form, setForm] = useState<TripInput>(() => ({
    name: trip?.name || '',
    startDate: trip?.startDate || '',
    endDate: trip?.endDate || '',
    destination: trip?.destination || '',
    members: trip?.members.join('、') || '',
    currency: trip?.currency || 'TWD',
    cover: trip?.cover || '',
    location: trip?.location || '',
    color: trip?.color || '',
  }));
  const bind = (key: keyof TripInput) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value })),
  });

  return (
    <Modal title={trip ? '編輯旅行' : '新增旅行'} maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose} footer={<FormActions formId="trip-form" isBusy={isBusy} error={error} onClose={onClose} />}>
      <form
        id="trip-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(async () => {
            if (form.location.trim() && !parsePoint(form.location)) throw new Error('座標格式應為「緯度, 經度」，例如 25.03, 121.56');
            await onSave({ ...form, name: form.name.trim() });
          });
        }}
        className="space-y-4"
      >
        <Field label="旅行名稱" required>
          <Input type="text" required pattern=".*\S.*" placeholder="如：桃園兩日遊" {...bind('name')} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="開始日期">
            <Input type="date" {...bind('startDate')} />
          </Field>
          <Field label="結束日期">
            <Input type="date" min={form.startDate} {...bind('endDate')} />
          </Field>
          <Field label="目的地">
            <Input type="text" {...bind('destination')} />
          </Field>
          <Field label="當地幣別">
            <CurrencySelect value={form.currency} onChange={(currency) => setForm((prev) => ({ ...prev, currency }))} />
          </Field>
        </div>
        <Field label="成員（包含自己，用逗號分隔）">
          <Input type="text" {...bind('members')} />
        </Field>
        <Field label="封面圖片網址">
          <Input type="url" pattern="https://.*" placeholder="https://" {...bind('cover')} />
        </Field>
        {canSetPlace ? (
          <>
            <Field label="座標（選填，沒填會依行程或目的地自動決定）">
              <Input type="text" placeholder="從 Google 地圖複製，如：25.03, 121.56" {...bind('location')} />
            </Field>
            <ColorPicker value={form.color} onChange={(color) => setForm((prev) => ({ ...prev, color }))} />
          </>
        ) : (
          <p className="text-small text-muted-foreground">想設定座標和代表色，請先更新試算表裡的腳本，再重新載入。</p>
        )}
        {isBusy && !trip && <p className="text-small text-muted-foreground">正在試算表建立這趟旅行的分頁，需要等一下…</p>}
      </form>
    </Modal>
  );
};

const dayOptions = (days: TripDay[]) => [
  ...days.map((day) => ({ value: day.key, label: day.key ? `${day.label} - ${day.dateStr}` : '未排日期' })),
  ...(days.every((day) => day.key) ? [{ value: '', label: '未排日期' }] : []),
];

interface SpotFormModalProps {
  spot?: Spot; // 沒有代表新增
  days: TripDay[];
  defaultDate: string;
  hasLinksColumn: boolean; // 舊版腳本沒有「相關連結」欄位
  onLocate: (text: string) => Promise<FoundPlace | null>;
  onClose: () => void;
  onSave: (item: SpotInput) => Promise<void>;
}

const EMPTY_LINK: SpotLink = { name: '', url: '' };

/** 名稱和網址一列一個，第一列旁邊的 + 可以再加，最多三個 */
const LinksField: React.FC<{ links: SpotLink[]; onChange: (links: SpotLink[]) => void }> = ({ links, onChange }) => {
  const setLink = (index: number, change: Partial<SpotLink>) => onChange(links.map((link, i) => (i === index ? { ...link, ...change } : link)));
  return (
    <div role="group" aria-label="相關連結">
      <span className="block text-small text-muted-foreground">相關連結（最多 {MAX_LINKS} 個）</span>
      {links.map(({ name, url }, index) => (
        <div key={index} className="mb-2 grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] items-center gap-3">
          <Input type="text" aria-label={`第 ${index + 1} 個連結的名稱`} placeholder="名稱" value={name} onChange={(e) => setLink(index, { name: e.target.value })} />
          <Input
            type="url"
            pattern="https?://.*"
            required={Boolean(name.trim())}
            aria-label={`第 ${index + 1} 個連結的網址`}
            placeholder="https://"
            value={url}
            onChange={(e) => setLink(index, { url: e.target.value })}
          />
          {index === 0 ? (
            <Button type="button" variant="ghost" size="icon" title="再加一個連結" aria-label="再加一個連結" disabled={links.length >= MAX_LINKS} onClick={() => onChange([...links, EMPTY_LINK])}>
              <Plus />
            </Button>
          ) : (
            <Button type="button" variant="ghost" size="icon" title="移除這個連結" aria-label={`移除第 ${index + 1} 個連結`} onClick={() => onChange(links.filter((_, i) => i !== index))}>
              <X />
            </Button>
          )}
        </div>
      ))}
    </div>
  );
};

export const SpotFormModal: React.FC<SpotFormModalProps> = ({ spot, days, defaultDate, hasLinksColumn, onLocate, onClose, onSave }) => {
  const { isBusy, error, submit } = useSubmit();
  const [notes] = useState(() => readNotes(spot || { description: '' }));
  const [links, setLinks] = useState<SpotLink[]>(notes.links.length ? notes.links : [EMPTY_LINK]);
  const [form, setForm] = useState<SpotInput>(() => ({
    date: spot ? spot.date : defaultDate,
    start: spot?.start || '',
    end: spot?.end || '',
    name: spot?.name || '',
    category: spot?.category || SPOT_CATEGORIES[0],
    status: spot?.status || '確定',
    address: spot?.address || '',
    mapUrl: spot?.mapUrl || '',
    endPlace: spot?.endPlace || '',
    description: notes.text,
    image: spot?.image || '',
  }));

  const set = (key: keyof SpotInput, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const bind = (key: keyof SpotInput) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set(key, e.target.value),
  });

  const ends = routeEnds(form);
  const saved = spot ? placesOf(spot) : [];
  /** 沒填位置時是用名稱找的，名稱改了就不能再用舊的位置 */
  const savedPoint = (index: number, name: string) => {
    const place = saved[index];
    if (!place || place.lat === null || place.lng === null) return null;
    return place.address || place.mapUrl || place.name === name ? { lat: place.lat, lng: place.lng } : null;
  };

  return (
    <Modal title={spot ? '編輯行程' : '新增行程'} maxWidth="max-w-lg desktop:max-w-3xl" isBusy={isBusy} onClose={onClose} footer={<FormActions formId="spot-form" isBusy={isBusy} error={error} onClose={onClose} />}>
      <form
        id="spot-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(() => onSave({ ...form, ...writeNotes(form.description.trim(), links, hasLinksColumn), name: form.name.trim(), endPlace: ends ? form.endPlace : '' }));
        }}
        className="space-y-4"
      >
        <Field label="地點或活動" required>
          <Input
            type="text"
            required
            pattern=".*\S.*"
            placeholder="如：大溪老街；搭車寫 台北車站 → 台南站"
            value={form.name}
            onChange={(e) => {
              const name = e.target.value.replace(/[-=]>/g, '→'); // 箭頭不好打，也接受 ->
              // 剛寫成「A → B」時順便換成交通，之後仍可自己改
              setForm((prev) => ({ ...prev, name, category: name.includes('→') && !prev.name.includes('→') && prev.category !== '航班' ? '交通' : prev.category }));
            }}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="日期">
            <Picker
              value={form.date}
              onChange={(date) => set('date', date)}
              options={dayOptions(days)}
            />
          </Field>
          <Field label="狀態">
            <Picker
              value={form.status}
              onChange={(status) => set('status', status)}
              options={[
                { value: '確定', label: '確定' },
                { value: BACKUP_STATUS, label: '備案（有空再去）' },
              ]}
            />
          </Field>
          <Field label="開始時間">
            <Input type="time" {...bind('start')} />
          </Field>
          <Field label="結束時間">
            <Input type="time" {...bind('end')} />
          </Field>
          <Field label="類別">
            <Picker value={form.category} onChange={(category) => set('category', category)} options={toOptions(SPOT_CATEGORIES)} />
          </Field>
        </div>

        <PlaceField
          label={ends ? `起點位置（${ends[0]}）` : '地點位置'}
          defaultText={spot?.mapUrl || spot?.address || ''}
          savedPoint={savedPoint(0, ends ? ends[0] : form.name.trim())}
          savedAddress={spot?.address || ''}
          onLocate={onLocate}
          onChange={(text, place) =>
            setForm((prev) => ({ ...prev, ...toPlaceFields(text, place), name: prev.name.trim() ? prev.name : place?.name || '' }))
          }
        />
        {ends && (
          <PlaceField
            label={`終點位置（${ends[1]}）`}
            defaultText={form.endPlace || ''}
            savedPoint={savedPoint(1, ends[1])}
            savedAddress={saved[1]?.address || ''}
            onLocate={onLocate}
            onChange={(text) => set('endPlace', urlIn(text) || text.trim())}
          />
        )}
        <Field label="說明">
          <Textarea rows={3} {...bind('description')} />
        </Field>
        <LinksField links={links} onChange={setLinks} />
        <Field label="圖片網址">
          <Input type="url" pattern="https://.*" placeholder="https://" {...bind('image')} />
        </Field>

      </form>
    </Modal>
  );
};

interface TicketFormModalProps {
  ticket?: Ticket; // 沒有代表新增
  days: TripDay[];
  defaultDate: string;
  onClose: () => void;
  onSave: (item: TicketInput) => Promise<void>;
}

export const TicketFormModal: React.FC<TicketFormModalProps> = ({ ticket, days, defaultDate, onClose, onSave }) => {
  const { isBusy, error, submit } = useSubmit();
  const [form, setForm] = useState<TicketInput>(() => ({
    date: ticket ? ticket.date : defaultDate,
    type: ticket?.type || TICKET_TYPES[0],
    kind: ticket?.kind || TICKET_KINDS[0],
    company: ticket?.company || '',
    number: ticket?.number || '',
    from: ticket?.from || '',
    to: ticket?.to || '',
    departure: ticket?.departure || '',
    arrival: ticket?.arrival || '',
    duration: ticket?.duration || '',
  }));

  const set = (key: keyof TicketInput, value: string) => setForm((prev) => ({ ...prev, [key]: value }));
  const bind = (key: keyof TicketInput) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => set(key, e.target.value),
  });

  return (
    <Modal title={ticket ? '編輯交通票券' : '新增交通票券'} maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose} footer={<FormActions formId="ticket-form" isBusy={isBusy} error={error} onClose={onClose} />}>
      <form
        id="ticket-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(() => onSave({ ...form, from: form.from.trim(), to: form.to.trim() }));
        }}
        className="space-y-4"
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="交通工具">
            <Picker value={form.type} onChange={(type) => set('type', type)} options={toOptions(TICKET_TYPES)} />
          </Field>
          <Field label="行程">
            <Picker value={form.kind} onChange={(kind) => set('kind', kind)} options={toOptions(TICKET_KINDS)} />
          </Field>
          <Field label="出發地" required>
            <Input type="text" required pattern=".*\S.*" placeholder="如：台北" {...bind('from')} />
          </Field>
          <Field label="目的地" required>
            <Input type="text" required pattern=".*\S.*" placeholder="如：台南" {...bind('to')} />
          </Field>
          <Field label="出發時間">
            <Input type="time" {...bind('departure')} />
          </Field>
          <Field label="抵達時間">
            <Input type="time" {...bind('arrival')} />
          </Field>
        </div>

        <Field label="日期">
          <Picker value={form.date} onChange={(date) => set('date', date)} options={dayOptions(days)} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="公司">
            <Input type="text" {...bind('company')} />
          </Field>
          <Field label="車次或航班號碼">
            <Input type="text" {...bind('number')} />
          </Field>
        </div>
        <Field label="所需時間">
          <Input type="text" placeholder={form.type === '飛機' ? '如：3 小時 10 分鐘' : '不填會自動計算'} {...bind('duration')} />
        </Field>

      </form>
    </Modal>
  );
};

interface ThemeFormModalProps {
  day: TripDay;
  onClose: () => void;
  onSave: (theme: string) => Promise<void>;
}

export const ThemeFormModal: React.FC<ThemeFormModalProps> = ({ day, onClose, onSave }) => {
  const { isBusy, error, submit } = useSubmit();
  const [theme, setTheme] = useState(day.theme);

  return (
    <Modal title={`編輯${day.label}的主題`} maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose} footer={<FormActions formId="theme-form" isBusy={isBusy} error={error} onClose={onClose} />}>
      <form
        id="theme-form"
        onSubmit={(e) => {
          e.preventDefault();
          submit(() => onSave(theme.replace(/\s*\n\s*/g, ' ').trim())); // 標題只有一行，換行改成空格
        }}
        className="space-y-4"
      >
        <Field label={`主題（最多 ${MAX_THEME} 字，留空會顯示目的地）`}>
          <Textarea rows={3} maxLength={MAX_THEME} placeholder="如：淺草散步、晴空塔夜景" value={theme} onChange={(e) => setTheme(e.target.value)} />
          <span className="block mt-1 text-right text-small text-muted-foreground">
            {theme.length > MAX_THEME && '太長了，請刪短一點　'}
            {theme.length} / {MAX_THEME}
          </span>
        </Field>
      </form>
    </Modal>
  );
};

export const LeaveModal: React.FC<{ onClose: () => void; onLeave: () => void }> = ({ onClose, onLeave }) => (
  <Modal title="要離開這趟旅行嗎？" maxWidth="max-w-sm" isBusy={false} onClose={onClose}>
    <p className="text-body">這台裝置會忘記這趟旅行，試算表裡的資料不會刪除。想再回來時，重新打開邀請連結就可以了。</p>
    <div className="mt-5 flex justify-end gap-2">
      <Button type="button" onClick={onClose} variant="outline">
        取消
      </Button>
      <Button type="button" onClick={onLeave}>
        離開
      </Button>
    </div>
  </Modal>
);

interface DeleteModalProps {
  title: string;
  name: string;
  warning: string;
  mustTypeName?: boolean; // 影響範圍大的刪除，要先輸入名稱才能按
  onClose: () => void;
  onDelete: () => Promise<void>;
}

export const DeleteModal: React.FC<DeleteModalProps> = ({ title, name, warning, mustTypeName, onClose, onDelete }) => {
  const { isBusy, error, submit } = useSubmit();
  const [typedName, setTypedName] = useState('');
  const canDelete = !mustTypeName || typedName.trim() === name.trim();

  return (
    <Modal title={title} maxWidth="max-w-sm" isBusy={isBusy} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canDelete && !isBusy) submit(onDelete);
        }}
        className="space-y-4"
      >
        <p className="text-body break-words">
          即將刪除「<span className="font-bold">{name}</span>」。{warning}
        </p>
        {mustTypeName && (
          <label className="block">
            <span className="block text-small text-muted-foreground break-words">
              請輸入「<span className="font-bold text-ink">{name}</span>」來確認刪除
            </span>
            <Input
              type="text"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              disabled={isBusy}
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
            />
          </label>
        )}
        <ErrorText message={error} />
        <div className="flex items-center justify-end space-x-2">
          <Button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            variant="outline"
          >
            取消
          </Button>
          <Button
            type="submit"
            disabled={isBusy || !canDelete}
          >
            {isBusy ? <RefreshCw className="animate-spin" /> : <Trash2 />}
            <span>{isBusy ? '刪除中…' : '確認刪除'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
};

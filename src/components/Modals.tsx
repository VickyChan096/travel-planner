import React, { useState } from 'react';
import { BACKUP_STATUS, Spot, SPOT_CATEGORIES, SpotInput, Trip, TripInput } from '../data/tripApi';
import { parsePoint } from '../data/destination';
import { TripDay } from '../data/tripView';
import { ColorPicker } from './ColorPicker';
import { Button } from '@/components/ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { RefreshCw, Trash2, X } from 'lucide-react';

interface ModalProps {
  title: string;
  maxWidth: string;
  isBusy: boolean; // 儲存途中不能關閉，避免以為已取消
  onClose: () => void;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ title, maxWidth, isBusy, onClose, children }) => (
  <Dialog open onOpenChange={(isOpen) => !isOpen && !isBusy && onClose()}>
    <DialogContent className={maxWidth}>
      <DialogTitle className="font-display text-place font-black mb-5 pr-10">{title}</DialogTitle>
      {children}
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

export const FormActions: React.FC<{ isBusy: boolean; error: string; onClose: () => void }> = ({ isBusy, error, onClose }) => (
  <>
    <ErrorText message={error} />
    <div className="flex items-center justify-end space-x-2 pt-2">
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
        disabled={isBusy}
      >
        {isBusy && <RefreshCw className="animate-spin" />}
        {isBusy ? '儲存中…' : '儲存'}
      </Button>
    </div>
  </>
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
    <Modal title={trip ? '編輯旅行' : '新增旅行'} maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose}>
      <form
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
        <FormActions isBusy={isBusy} error={error} onClose={onClose} />
      </form>
    </Modal>
  );
};

interface SpotFormModalProps {
  spot?: Spot; // 沒有代表新增
  days: TripDay[];
  defaultDate: string;
  onClose: () => void;
  onSave: (item: SpotInput) => Promise<void>;
}

export const SpotFormModal: React.FC<SpotFormModalProps> = ({ spot, days, defaultDate, onClose, onSave }) => {
  const { isBusy, error, submit } = useSubmit();
  const [form, setForm] = useState<SpotInput>(() => ({
    date: spot ? spot.date : defaultDate,
    start: spot?.start || '',
    end: spot?.end || '',
    name: spot?.name || '',
    category: spot?.category || SPOT_CATEGORIES[0],
    status: spot?.status || '確定',
    address: spot?.address || '',
    mapUrl: spot?.mapUrl || '',
    transport: spot?.transport || '',
    travelMinutes: spot?.travelMinutes ?? '',
    description: spot?.description || '',
    image: spot?.image || '',
  }));

  const set = (key: keyof SpotInput, value: string | number) => setForm((prev) => ({ ...prev, [key]: value }));
  const bind = (key: Exclude<keyof SpotInput, 'travelMinutes'>) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      set(key, e.target.value),
  });

  return (
    <Modal title={spot ? '編輯行程' : '新增行程'} maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(() => onSave({ ...form, name: form.name.trim() }));
        }}
        className="space-y-4"
      >
        <Field label="地點或活動" required>
          <Input type="text" required pattern=".*\S.*" placeholder="如：大溪老街" {...bind('name')} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="日期">
            <Picker
              value={form.date}
              onChange={(date) => set('date', date)}
              options={[
                ...days.map((day) => ({ value: day.key, label: day.key ? `${day.label} - ${day.dateStr}` : '未排日期' })),
                ...(days.every((day) => day.key) ? [{ value: '', label: '未排日期' }] : []),
              ]}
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
          <Field label="到下一站（分鐘）">
            <Input
              type="number"
              min="0"
              value={form.travelMinutes}
              onChange={(e) => set('travelMinutes', e.target.value === '' ? '' : Number(e.target.value))}
            />
          </Field>
        </div>

        <Field label="地址">
          <Input type="text" placeholder="填了地址，地圖上的位置會更準" {...bind('address')} />
        </Field>
        <Field label="Google Maps 連結">
          <Input type="url" pattern="https://.*" placeholder="https://" {...bind('mapUrl')} />
        </Field>
        <Field label="說明">
          <Textarea rows={3} {...bind('description')} />
        </Field>
        <Field label="交通建議">
          <Input type="text" {...bind('transport')} />
        </Field>
        <Field label="圖片網址">
          <Input type="url" pattern="https://.*" placeholder="https://" {...bind('image')} />
        </Field>

        <FormActions isBusy={isBusy} error={error} onClose={onClose} />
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

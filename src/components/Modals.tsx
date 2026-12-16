import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { BACKUP_STATUS, Spot, SPOT_CATEGORIES, SpotInput, Trip, TripInput } from '../data/tripApi';
import { TripDay } from '../data/tripView';
import { RefreshCw, Trash2, X } from 'lucide-react';

export const FIELD_CLASS =
  'w-full px-3.5 py-2 text-sm border border-slate-300 rounded-lg focus:ring-2 focus:ring-[#1f7766] outline-none bg-white text-slate-800';

interface ModalProps {
  title: string;
  maxWidth: string;
  isBusy: boolean; // 儲存途中不能關閉，避免以為已取消
  onClose: () => void;
  children: React.ReactNode;
}

export const Modal: React.FC<ModalProps> = ({ title, maxWidth, isBusy, onClose, children }) =>
  createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[9999] bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-[20px] dialog-backdrop-container overflow-y-auto"
    >
      <div className="fixed inset-0" onClick={() => !isBusy && onClose()} aria-hidden="true" />
      <div
        className={`bg-white rounded-lg border border-slate-200 ${maxWidth} w-full p-5 sm:p-6 relative max-h-[90vh] overflow-y-auto my-auto dialog-modal-card z-10`}
      >
        <button
          type="button"
          onClick={onClose}
          disabled={isBusy}
          className="absolute top-4 right-4 w-7 h-7 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer disabled:opacity-50"
          aria-label="關閉"
        >
          <X className="w-4 h-4" />
        </button>
        <h3 className="text-lg font-bold text-slate-900 mb-4 pr-8">{title}</h3>
        {children}
      </div>
    </div>,
    document.body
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
    <p role="alert" className="text-sm text-red-600">
      {message}
    </p>
  ) : null;

export const Field: React.FC<{ label: string; required?: boolean; children: React.ReactNode }> = ({ label, required, children }) => (
  <label className="block">
    <span className="block text-sm font-semibold text-slate-700 mb-1">
      {label}
      {required && <span className="text-red-500">*</span>}
    </span>
    {children}
  </label>
);

export const FormActions: React.FC<{ isBusy: boolean; error: string; onClose: () => void }> = ({ isBusy, error, onClose }) => (
  <>
    <ErrorText message={error} />
    <div className="flex items-center justify-end space-x-2 pt-2">
      <button
        type="button"
        onClick={onClose}
        disabled={isBusy}
        className="px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 rounded-lg cursor-pointer disabled:opacity-50"
      >
        取消
      </button>
      <button
        type="submit"
        disabled={isBusy}
        className="px-5 py-2 text-sm font-bold bg-[#1f7766] hover:bg-[#175d50] text-white rounded-lg transition cursor-pointer disabled:opacity-60 flex items-center gap-1.5"
      >
        {isBusy && <RefreshCw className="w-4 h-4 animate-spin" />}
        {isBusy ? '儲存中…' : '儲存'}
      </button>
    </div>
  </>
);

const CURRENCIES = [
  ['TWD', '台幣'], ['JPY', '日圓'], ['KRW', '韓元'], ['HKD', '港幣'], ['CNY', '人民幣'], ['THB', '泰銖'], ['VND', '越南盾'],
  ['SGD', '新加坡幣'], ['MYR', '馬來西亞令吉'], ['USD', '美元'], ['EUR', '歐元'], ['GBP', '英鎊'], ['AUD', '澳幣'],
];

export const CurrencySelect: React.FC<{ value: string; onChange: (currency: string) => void }> = ({ value, onChange }) => (
  <select value={value} onChange={(e) => onChange(e.target.value)} className={FIELD_CLASS}>
    {CURRENCIES.every(([code]) => code !== value) && <option value={value}>{value}</option>}
    {CURRENCIES.map(([code, name]) => (
      <option key={code} value={code}>
        {name} {code}
      </option>
    ))}
  </select>
);

interface TripFormModalProps {
  trip?: Trip; // 沒有代表新增
  onClose: () => void;
  onSave: (trip: TripInput) => Promise<void>;
}

export const TripFormModal: React.FC<TripFormModalProps> = ({ trip, onClose, onSave }) => {
  const { isBusy, error, submit } = useSubmit();
  const [form, setForm] = useState<TripInput>(() => ({
    name: trip?.name || '',
    startDate: trip?.startDate || '',
    endDate: trip?.endDate || '',
    destination: trip?.destination || '',
    members: trip?.members.join('、') || '',
    currency: trip?.currency || 'TWD',
    cover: trip?.cover || '',
  }));
  const bind = (key: keyof TripInput) => ({
    value: form[key],
    className: FIELD_CLASS,
    onChange: (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((prev) => ({ ...prev, [key]: e.target.value })),
  });

  return (
    <Modal title={trip ? '編輯旅行' : '新增旅行'} maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(() => onSave({ ...form, name: form.name.trim() }));
        }}
        className="space-y-4"
      >
        <Field label="旅行名稱" required>
          <input type="text" required pattern=".*\S.*" placeholder="如：桃園兩日遊" {...bind('name')} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="開始日期">
            <input type="date" {...bind('startDate')} />
          </Field>
          <Field label="結束日期">
            <input type="date" min={form.startDate} {...bind('endDate')} />
          </Field>
          <Field label="目的地">
            <input type="text" {...bind('destination')} />
          </Field>
          <Field label="當地幣別">
            <CurrencySelect value={form.currency} onChange={(currency) => setForm((prev) => ({ ...prev, currency }))} />
          </Field>
        </div>
        <Field label="成員（包含自己，用逗號分隔）">
          <input type="text" {...bind('members')} />
        </Field>
        <Field label="封面圖片網址">
          <input type="url" pattern="https://.*" placeholder="https://" {...bind('cover')} />
        </Field>
        {isBusy && !trip && <p className="text-sm text-slate-500">正在試算表建立這趟旅行的分頁，需要等一下…</p>}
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
    className: FIELD_CLASS,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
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
          <input type="text" required pattern=".*\S.*" placeholder="如：大溪老街" {...bind('name')} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="日期">
            <select {...bind('date')}>
              {days.map((day) => (
                <option key={day.key} value={day.key}>
                  {day.key ? `${day.label} - ${day.dateStr}` : '未排日期'}
                </option>
              ))}
              {days.every((day) => day.key) && <option value="">未排日期</option>}
            </select>
          </Field>
          <Field label="狀態">
            <select {...bind('status')}>
              <option value="確定">確定</option>
              <option value={BACKUP_STATUS}>備案（有空再去）</option>
            </select>
          </Field>
          <Field label="開始時間">
            <input type="time" {...bind('start')} />
          </Field>
          <Field label="結束時間">
            <input type="time" {...bind('end')} />
          </Field>
          <Field label="類別">
            <select {...bind('category')}>
              {SPOT_CATEGORIES.map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </Field>
          <Field label="到下一站（分鐘）">
            <input
              type="number"
              min="0"
              value={form.travelMinutes}
              onChange={(e) => set('travelMinutes', e.target.value === '' ? '' : Number(e.target.value))}
              className={FIELD_CLASS}
            />
          </Field>
        </div>

        <Field label="地址">
          <input type="text" placeholder="填了地址，地圖上的位置會更準" {...bind('address')} />
        </Field>
        <Field label="Google Maps 連結">
          <input type="url" pattern="https://.*" placeholder="https://" {...bind('mapUrl')} />
        </Field>
        <Field label="說明">
          <textarea rows={3} {...bind('description')} />
        </Field>
        <Field label="交通建議">
          <input type="text" {...bind('transport')} />
        </Field>
        <Field label="圖片網址">
          <input type="url" pattern="https://.*" placeholder="https://" {...bind('image')} />
        </Field>

        <FormActions isBusy={isBusy} error={error} onClose={onClose} />
      </form>
    </Modal>
  );
};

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
        <p className="text-sm text-slate-600 leading-relaxed break-words">
          即將刪除「<span className="font-semibold text-slate-800">{name}</span>」。{warning}
        </p>
        {mustTypeName && (
          <label className="block">
            <span className="block text-sm text-slate-700 mb-1 break-words">
              請輸入「<span className="font-semibold">{name}</span>」來確認刪除
            </span>
            <input
              type="text"
              autoFocus
              autoComplete="off"
              spellCheck={false}
              disabled={isBusy}
              value={typedName}
              onChange={(e) => setTypedName(e.target.value)}
              className={FIELD_CLASS}
            />
          </label>
        )}
        <ErrorText message={error} />
        <div className="flex items-center justify-end space-x-2">
          <button
            type="button"
            disabled={isBusy}
            onClick={onClose}
            className="px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 rounded-lg transition cursor-pointer disabled:opacity-50"
          >
            取消
          </button>
          <button
            type="submit"
            disabled={isBusy || !canDelete}
            className="px-4 py-2 text-sm font-bold bg-red-600 hover:bg-red-700 text-white rounded-lg transition cursor-pointer flex items-center space-x-1.5 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-red-600"
          >
            {isBusy ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
            <span>{isBusy ? '刪除中…' : '確認刪除'}</span>
          </button>
        </div>
      </form>
    </Modal>
  );
};

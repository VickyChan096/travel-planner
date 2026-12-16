import React, { useMemo, useState } from 'react';
import { homeAmount, localTotal, peopleOf, settle, splitNames, totalSpent } from '../data/expenses';
import { Expense, EXPENSE_CATEGORIES, ExpenseInput, TripData } from '../data/tripApi';
import { defaultDayKey, formatMoney, listDays } from '../data/tripView';
import { DayPills } from './DayPills';
import { ExpenseFormModal } from './ExpenseFormModal';
import { DeleteModal } from './Modals';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { ArrowRight, Banknote, CreditCard, Edit3, LucideIcon, PieChart, Plus, Smartphone, Trash2, Users } from 'lucide-react';

const PAYMENT_ICONS: Record<string, LucideIcon> = { 信用卡: CreditCard, 交通卡: Smartphone, 行動支付: Smartphone };
const OTHER_DAY = { label: '其他', dateStr: '未填日期' };

interface ExpenseTrackerProps {
  data: TripData;
  isLoading: boolean;
  onReload: () => void;
  onSave: (item: ExpenseInput, existing?: Expense) => Promise<void>;
  onDelete: (expense: Expense) => Promise<void>;
}

export const ExpenseTracker: React.FC<ExpenseTrackerProps> = ({ data, isLoading, onReload, onSave, onDelete }) => {
  const { trip, expenses } = data;
  const { homeCurrency } = trip;
  const days = useMemo(
    () => listDays(trip, expenses.map((item) => item.date)).map((day) => (day.key ? day : { ...day, ...OTHER_DAY })),
    [trip, expenses]
  );
  const transfers = useMemo(() => settle(data), [data]);
  const [filterDay, setFilterDay] = useState<string | null>(null);
  const [filterCategory, setFilterCategory] = useState('');
  const [editing, setEditing] = useState<Expense | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [toast, showToast] = useToast();

  const visibleExpenses = expenses
    .filter((item) => (filterDay === null || item.date === filterDay) && (!filterCategory || item.category === filterCategory))
    .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
  const isFiltered = filterDay !== null || filterCategory !== '';
  const localSum = localTotal(expenses, trip);
  const withoutPayer = expenses.filter((item) => !item.paidBy).length;
  const canSplit = peopleOf(data).length > 1 && withoutPayer < expenses.length;

  const handleSave = async (item: ExpenseInput) => {
    const existing = editing === 'new' || !editing ? undefined : editing;
    await onSave(item, existing);
    setEditing(null);
    showToast(existing ? '已儲存修改' : `已新增「${item.item}」`);
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-lg border border-slate-200 p-5 sm:p-6 space-y-4">
        <div className="flex items-center space-x-2.5">
          <div className="w-9 h-9 rounded-lg bg-[#1f7766]/10 text-[#1f7766] flex items-center justify-center shrink-0">
            <PieChart className="w-5 h-5" />
          </div>
          <h2 className="text-base font-bold text-slate-900">總累計支出</h2>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            {localSum !== null && (
              <p className="text-xl text-[#1f7766] font-semibold font-mono">{formatMoney(totalSpent(expenses), homeCurrency)}</p>
            )}
            <p className="text-sm text-slate-400">已記錄 {expenses.length} 筆消費</p>
          </div>
          <p className="text-4xl font-extrabold text-slate-900 font-mono leading-none">
            {localSum !== null ? formatMoney(localSum, trip.currency) : formatMoney(totalSpent(expenses), homeCurrency)}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setEditing('new')}
          className="w-full flex items-center justify-center py-3.5 px-4 rounded-lg bg-[#1f7766] hover:bg-[#175d50] text-white text-base sm:text-lg font-bold transition cursor-pointer"
        >
          <Plus className="w-5 h-5 mr-1.5" />
          新增支出
        </button>
        <SyncStatus isLoading={isLoading} onReload={onReload} />
      </div>

      {canSplit && (
        <div className="bg-white rounded-lg border border-slate-200 p-5 sm:p-6 space-y-3">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-lg bg-[#1f7766]/10 text-[#1f7766] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <h2 className="text-base font-bold text-slate-900">分帳結算</h2>
          </div>
          {transfers.length === 0 && <p className="text-sm text-slate-500">目前打平了，不用互相給錢。</p>}
          {transfers.map(({ from, to, amount }) => (
            <p key={`${from}-${to}`} className="flex items-center gap-2 text-base">
              <span className="font-bold break-all">{from}</span>
              <span className="text-sm text-slate-500 shrink-0">要給</span>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="font-bold break-all">{to}</span>
              <span className="ml-auto font-bold font-mono text-[#1f7766] shrink-0">{formatMoney(amount, homeCurrency)}</span>
            </p>
          ))}
          {withoutPayer > 0 && <p className="text-sm text-slate-400">有 {withoutPayer} 筆沒填付款人，沒有算進來。</p>}
        </div>
      )}

      <DayPills days={days} activeKey={filterDay} onSelect={(key) => setFilterDay(key === filterDay ? null : key)} />

      <div className="flex items-center justify-between gap-3">
        <p className="text-sm text-slate-500 font-medium">
          顯示{filterDay === null ? '全部' : ` ${days.find((day) => day.key === filterDay)?.label || ''} `}明細
        </p>
        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          aria-label="類別"
          className="bg-white border border-slate-300 rounded-lg text-sm font-semibold text-slate-700 px-3 py-1.5 outline-none cursor-pointer shrink-0"
        >
          <option value="">全類別</option>
          {EXPENSE_CATEGORIES.map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </div>

      <div className="bg-white rounded-lg border border-slate-200 overflow-hidden divide-y divide-slate-100">
        {visibleExpenses.length === 0 && (
          <p className="p-10 text-center text-sm text-slate-400">
            {isFiltered ? '沒有符合的支出' : '還沒有支出，點上面的按鈕開始記帳'}
          </p>
        )}

        {visibleExpenses.map((expense) => {
          const PaymentIcon = PAYMENT_ICONS[expense.payment] || Banknote;
          const sharers = splitNames(expense.splitWith);
          return (
            <div key={expense.id} className="p-3.5 sm:p-4 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-0.5 rounded-lg bg-[#1f7766]/10 text-[#1f7766] font-bold text-xs border border-[#1f7766]/20 shrink-0">
                    {days.find((day) => day.key === expense.date)?.label}
                  </span>
                  <h3 className="font-bold text-slate-900 text-base sm:text-lg truncate">{expense.item}</h3>
                </div>
                <div className="flex items-center shrink-0">
                  <button
                    type="button"
                    onClick={() => setEditing(expense)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
                    title="編輯"
                    aria-label={`編輯${expense.item}`}
                  >
                    <Edit3 className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(expense)}
                    className="w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 transition cursor-pointer"
                    title="刪除"
                    aria-label={`刪除${expense.item}`}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-1.5 text-sm text-slate-500">
                <PaymentIcon className="w-4 h-4 text-[#1f7766] shrink-0" />
                <span>{[expense.payment, expense.category].filter(Boolean).join('・')}</span>
              </div>
              {expense.paidBy && (
                <p className="text-sm text-slate-500 break-words">
                  {expense.paidBy} 付款，{sharers.length ? `${sharers.join('、')} 分攤` : '大家平分'}
                </p>
              )}
              {expense.note && <p className="text-sm text-slate-500 break-words whitespace-pre-wrap">{expense.note}</p>}

              <div className="flex items-baseline justify-end gap-2 text-right">
                {expense.currency !== homeCurrency && (
                  <span className="text-sm text-slate-400 font-mono">
                    {expense.rate ? formatMoney(homeAmount(expense), homeCurrency) : '沒填匯率'}
                  </span>
                )}
                <span className="text-2xl sm:text-3xl font-extrabold font-mono text-slate-900 leading-none">
                  {formatMoney(expense.amount || 0, expense.currency || homeCurrency, true)}
                </span>
              </div>
            </div>
          );
        })}

        {visibleExpenses.length > 0 && isFiltered && (
          <p className="px-4 py-2.5 bg-slate-50/60 text-right text-sm text-slate-500 font-mono">
            合計 {formatMoney(totalSpent(visibleExpenses), homeCurrency)}
          </p>
        )}
      </div>

      {editing && (
        <ExpenseFormModal
          data={data}
          expense={editing === 'new' ? undefined : editing}
          days={days}
          defaultDate={filterDay ?? defaultDayKey(days, trip.timezone)}
          onClose={() => setEditing(null)}
          onSave={handleSave}
        />
      )}
      {deleting && (
        <DeleteModal
          title="確定要刪除這筆支出嗎？"
          name={deleting.item}
          warning="試算表裡的資料也會一起刪除。"
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            await onDelete(deleting);
            setDeleting(null);
            showToast(`已刪除「${deleting.item}」`);
          }}
        />
      )}
      {toast}
    </div>
  );
};

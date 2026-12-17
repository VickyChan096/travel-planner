import React, { useMemo, useState } from 'react';
import { homeAmount, localTotal, peopleOf, settle, splitNames, totalSpent } from '../data/expenses';
import { Expense, EXPENSE_CATEGORIES, ExpenseInput, TripData } from '../data/tripApi';
import { defaultDayKey, formatMoney, listDays } from '../data/tripView';
import { DayPills } from './DayPills';
import { ExpenseFormModal } from './ExpenseFormModal';
import { DeleteModal } from './Modals';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { ArrowRight, Banknote, CreditCard, Edit3, LucideIcon, Plus, Smartphone, Trash2 } from 'lucide-react';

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
    <div className="space-y-8">
      <section>
        <header className="pb-5 mb-5 border-b-[3px] border-line-strong">
          <h2 className="text-small text-muted-foreground">總累計支出</h2>
          <p className="font-display text-title font-black tabular-nums break-words">
            {localSum !== null ? formatMoney(localSum, trip.currency) : formatMoney(totalSpent(expenses), homeCurrency)}
          </p>
          <p className="mt-1 text-small text-muted-foreground tabular-nums">
            {localSum !== null && `約 ${formatMoney(totalSpent(expenses), homeCurrency)}，`}已記錄 {expenses.length} 筆消費
          </p>
        </header>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button type="button" onClick={() => setEditing('new')} className="btn btn-primary">
            <Plus className="w-5 h-5" />
            新增支出
          </button>
          <SyncStatus isLoading={isLoading} onReload={onReload} />
        </div>
      </section>

      {canSplit && (
        <section className="pt-5 border-t-[3px] border-line-strong">
          <h3 className="font-display text-section font-black">分帳結算</h3>
          {transfers.length === 0 && <p className="mt-2 text-muted-foreground">目前打平了，不用互相給錢。</p>}
          <div className="mt-2 divide-y divide-line">
            {transfers.map(({ from, to, amount }) => (
              <p key={`${from}-${to}`} className="py-3 flex items-center gap-2 text-body">
                <span className="font-bold break-all">{from}</span>
                <span className="text-small text-muted-foreground shrink-0">要給</span>
                <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="font-bold break-all">{to}</span>
                <span className="ml-auto font-bold tabular-nums shrink-0">{formatMoney(amount, homeCurrency)}</span>
              </p>
            ))}
          </div>
          {withoutPayer > 0 && <p className="mt-2 text-small text-muted-foreground">有 {withoutPayer} 筆沒填付款人，沒有算進來。</p>}
        </section>
      )}

      <section className="pt-5 border-t-[3px] border-line-strong">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="font-display text-section font-black">
            {filterDay === null ? '全部' : days.find((day) => day.key === filterDay)?.label}明細
          </h3>
          <select
            value={filterCategory}
            onChange={(e) => setFilterCategory(e.target.value)}
            aria-label="類別"
            className="min-h-[44px] bg-page text-ink font-medium border-b border-line-strong rounded-box cursor-pointer shrink-0"
          >
            <option value="">全類別</option>
            {EXPENSE_CATEGORIES.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </div>

        <DayPills days={days} activeKey={filterDay} onSelect={(key) => setFilterDay(key === filterDay ? null : key)} />

        <div className="mt-4 border-y border-line divide-y divide-line">
          {visibleExpenses.length === 0 && (
            <p className="py-8 text-muted-foreground">{isFiltered ? '沒有符合的支出' : '還沒有支出，點上面的按鈕開始記帳'}</p>
          )}

          {visibleExpenses.map((expense) => {
            const PaymentIcon = PAYMENT_ICONS[expense.payment] || Banknote;
            const sharers = splitNames(expense.splitWith);
            return (
              <div key={expense.id} className="pt-4 pb-3">
                <div className="flex items-start justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-small text-muted-foreground">{days.find((day) => day.key === expense.date)?.label}</p>
                    <h4 className="font-display text-note leading-snug font-bold break-words">{expense.item}</h4>
                  </div>
                  <div className="shrink-0 text-right tabular-nums">
                    <p className="text-small text-muted-foreground">
                      {expense.currency !== homeCurrency
                        ? expense.rate
                          ? `約 ${formatMoney(homeAmount(expense), homeCurrency)}`
                          : '沒填匯率'
                        : '\u00a0'}
                    </p>
                    <p className="font-display text-note leading-snug font-black">
                      {formatMoney(expense.amount || 0, expense.currency || homeCurrency, true)}
                    </p>
                  </div>
                </div>

                {expense.note && <p className="mt-1 text-body break-words whitespace-pre-wrap">{expense.note}</p>}

                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 text-small text-muted-foreground">
                    <p className="flex items-center gap-1.5">
                      <PaymentIcon className="w-4 h-4 shrink-0" />
                      <span>{[expense.payment, expense.category].filter(Boolean).join('・')}</span>
                    </p>
                    {expense.paidBy && (
                      <p className="break-words">
                        {expense.paidBy} 付款，{sharers.length ? `${sharers.join('、')} 分攤` : '大家平分'}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center shrink-0 -mr-3">
                    <button
                      type="button"
                      onClick={() => setEditing(expense)}
                      className="w-11 h-11 rounded-button flex items-center justify-center hover:bg-subtle cursor-pointer"
                      title="編輯"
                      aria-label={`編輯${expense.item}`}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleting(expense)}
                      className="w-11 h-11 rounded-button flex items-center justify-center hover:bg-subtle cursor-pointer"
                      title="刪除"
                      aria-label={`刪除${expense.item}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}

          {visibleExpenses.length > 0 && isFiltered && (
            <p className="py-3 text-right font-bold tabular-nums">合計 {formatMoney(totalSpent(visibleExpenses), homeCurrency)}</p>
          )}
        </div>
      </section>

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

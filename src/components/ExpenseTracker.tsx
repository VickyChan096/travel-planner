import React, { useMemo, useState } from 'react';
import { homeAmount, localTotal, peopleOf, settle, splitNames, totalSpent } from '../data/expenses';
import { Expense, EXPENSE_CATEGORIES, ExpenseInput, TripData } from '../data/tripApi';
import { defaultDayKey, formatMoney, listDays } from '../data/tripView';
import { DayPills } from './DayPills';
import { SectionHeading } from './SectionHeading';
import { ExpenseFormModal } from './ExpenseFormModal';
import { DeleteModal, Picker, toOptions } from './Modals';
import { SyncStatus } from './SyncStatus';
import { useToast } from './Toast';
import { Button } from '@/components/ui/button';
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

  const moneyOf = (items: Expense[]) => {
    const local = localTotal(items, trip);
    return local !== null ? formatMoney(local, trip.currency) : formatMoney(totalSpent(items, homeCurrency), homeCurrency);
  };
  const groups = days
    .map((day) => ({ day, items: visibleExpenses.filter((item) => item.date === day.key) }))
    .filter(({ items }) => items.length > 0);

  return (
    <div className="space-y-8">
      {/* 帳本的封面：總支出，旁邊是誰要給誰多少 */}
      <header data-reveal className="grid gap-6 tablet:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] tablet:items-start">
        <div>
          <h2 className="text-small text-muted-foreground">總累計支出</h2>
          <p className="font-display text-title font-black tabular-nums break-words">{moneyOf(expenses)}</p>
          <p className="mt-1 text-small text-muted-foreground tabular-nums">
            {localSum !== null && `約 ${formatMoney(totalSpent(expenses, homeCurrency), homeCurrency)}，`}已記錄 {expenses.length} 筆消費
          </p>
        </div>

        {canSplit && (
          <section className="pt-4 border-t border-line tablet:pt-0 tablet:pl-6 tablet:border-t-0 tablet:border-l">
            <h3 className="text-small text-muted-foreground">分帳結算</h3>
            {transfers.length === 0 && <p className="mt-1">目前打平了，不用互相給錢。</p>}
            <ul className="mt-1 divide-y divide-line">
              {transfers.map(({ from, to, amount }) => (
                <li key={`${from}-${to}`} className="py-2 flex items-center gap-2">
                  <span className="font-bold break-all">{from}</span>
                  <span className="text-small text-muted-foreground shrink-0">要給</span>
                  <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="font-bold break-all">{to}</span>
                  <span className="ml-auto font-bold tabular-nums shrink-0">{formatMoney(amount, homeCurrency)}</span>
                </li>
              ))}
            </ul>
            {withoutPayer > 0 && <p className="mt-1 text-small text-muted-foreground">有 {withoutPayer} 筆沒填付款人，沒有算進來。</p>}
          </section>
        )}
      </header>

      <section>
        <SectionHeading
          title={`${filterDay === null ? '全部' : days.find((day) => day.key === filterDay)?.label}明細`}
          hasLine
          isActionNear
          className="mb-4"
          action={
            <>
              <Button type="button" onClick={() => setEditing('new')} variant="ghost" size="icon" title="新增支出" aria-label="新增支出" className="shrink-0 text-ink">
                <Plus className="size-6" />
              </Button>
              <Picker
                aria-label="類別"
                value={filterCategory}
                onChange={setFilterCategory}
                options={[{ value: '', label: '全類別' }, ...toOptions(EXPENSE_CATEGORIES)]}
                className="ml-auto w-auto shrink-0"
              />
            </>
          }
        />

        <DayPills days={days} activeKey={filterDay} onSelect={(key) => setFilterDay(key === filterDay ? null : key)} />

        {visibleExpenses.length === 0 ? (
          <p className="mt-4 py-8 border-y border-line text-muted-foreground">{isFiltered ? '沒有符合的支出' : '還沒有支出，點標題旁的 + 開始記帳'}</p>
        ) : (
          /* 帳本：一天一段，每段最後一列是小計，最下面雙線後是合計 */
          <table className="ledger mt-4 w-full border-collapse tabular-nums">
            <thead className="text-small text-muted-foreground">
              <tr className="border-b border-line-strong">
                <th scope="col" className="py-2 text-left font-normal">項目</th>
                <th scope="col" className="hidden tablet:table-cell py-2 pl-4 text-left font-normal w-24">類別</th>
                <th scope="col" className="hidden tablet:table-cell py-2 pl-4 text-left font-normal">付款</th>
                <th scope="col" className="py-2 pl-4 text-right font-normal">金額</th>
                <th scope="col" className="w-0 py-2"><span className="sr-only">編輯或刪除</span></th>
              </tr>
            </thead>
            {groups.map(({ day, items }) => (
              <tbody key={day.key} data-reveal>
                <tr className={`border-b border-line ${filterDay === null ? '' : 'sr-only'}`}>
                  <th scope="colgroup" colSpan={5} className="pt-5 pb-2 text-left font-bold">
                    {day.label}
                    <span className="ml-2 text-small font-normal text-muted-foreground">{day.dateStr}</span>
                  </th>
                </tr>
                {items.map((expense) => {
                  const PaymentIcon = PAYMENT_ICONS[expense.payment] || Banknote;
                  const sharers = splitNames(expense.splitWith);
                  const payer = expense.paidBy && `${expense.paidBy} 付，${sharers.length ? `${sharers.join('、')} 分攤` : '大家平分'}`;
                  return (
                    <tr key={expense.id} className="border-b border-line align-top">
                      <td className="py-3">
                        <span className="block font-bold break-words">{expense.item}</span>
                        {expense.note && <span className="block text-small break-words whitespace-pre-wrap">{expense.note}</span>}
                        {/* 手機沒有類別和付款兩欄，寫在項目下面 */}
                        <span className="tablet:hidden block text-small text-muted-foreground break-words">
                          {[expense.category, expense.payment, payer].filter(Boolean).join('・')}
                        </span>
                      </td>
                      <td className="hidden tablet:table-cell py-3 pl-4">{expense.category}</td>
                      <td className="hidden tablet:table-cell py-3 pl-4">
                        <span className="flex items-center gap-1.5">
                          <PaymentIcon className="w-4 h-4 shrink-0 text-muted-foreground" />
                          {expense.payment}
                        </span>
                        {payer && <span className="block text-small text-muted-foreground break-words">{payer}</span>}
                      </td>
                      <td className="py-3 pl-4 text-right whitespace-nowrap">
                        <span className="block font-bold">{formatMoney(expense.amount || 0, expense.currency || homeCurrency, true)}</span>
                        {expense.currency !== homeCurrency && (
                          <span className="block text-small text-muted-foreground">
                            {expense.rate ? `約 ${formatMoney(homeAmount(expense, homeCurrency), homeCurrency)}` : '沒填匯率'}
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 pl-2 tablet:pl-4">
                        <span className="flex -mr-[12px] desktop:-mr-[8px]">
                          <Button type="button" onClick={() => setEditing(expense)} variant="ghost" size="icon" title="編輯" aria-label={`編輯${expense.item}`}>
                            <Edit3 />
                          </Button>
                          <Button type="button" onClick={() => setDeleting(expense)} variant="ghost" size="icon" title="刪除" aria-label={`刪除${expense.item}`}>
                            <Trash2 />
                          </Button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
                {groups.length > 1 && (
                  <tr className="text-small text-muted-foreground">
                    <td className="py-2 text-right tablet:hidden">小計</td>
                    <td colSpan={3} className="hidden tablet:table-cell py-2 text-right">小計</td>
                    <td className="py-2 pl-4 text-right whitespace-nowrap">{moneyOf(items)}</td>
                    <td />
                  </tr>
                )}
              </tbody>
            ))}
            <tfoot>
              <tr className="border-t-[3px] border-double border-line-strong font-bold">
                <th scope="row" className="tablet:hidden py-3 text-right">{isFiltered ? '篩選合計' : '合計'}</th>
                <th scope="row" colSpan={3} className="hidden tablet:table-cell py-3 text-right">{isFiltered ? '篩選合計' : '合計'}</th>
                <td className="py-3 pl-4 text-right whitespace-nowrap">{moneyOf(visibleExpenses)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        )}

        <div className="pt-6">
          <SyncStatus isLoading={isLoading} onReload={onReload} />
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

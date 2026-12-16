import React, { useEffect, useState } from 'react';
import { fetchRate } from '../data/exchangeRate';
import { peopleOf, splitNames } from '../data/expenses';
import { Expense, EXPENSE_CATEGORIES, ExpenseInput, PAYMENT_METHODS, TripData } from '../data/tripApi';
import { DayInfo, formatMoney } from '../data/tripView';
import { CurrencySelect, Field, FIELD_CLASS, FormActions, Modal, useSubmit } from './Modals';

interface ExpenseFormModalProps {
  data: TripData;
  expense?: Expense; // 沒有代表新增
  days: DayInfo[];
  defaultDate: string;
  onClose: () => void;
  onSave: (item: ExpenseInput) => Promise<void>;
}

const Chips: React.FC<{ names: string[]; selected: string[]; onToggle: (name: string) => void }> = ({
  names,
  selected,
  onToggle,
}) => (
  <div className="flex flex-wrap gap-2">
    {names.map((name) => {
      const isSelected = selected.includes(name);
      return (
        <button
          key={name}
          type="button"
          aria-pressed={isSelected}
          onClick={() => onToggle(name)}
          className={`px-3.5 py-2 rounded-lg text-sm border transition cursor-pointer ${
            isSelected
              ? 'border-[#1f7766] bg-[#1f7766]/10 text-[#1f7766] font-bold'
              : 'border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          {name}
        </button>
      );
    })}
  </div>
);

const ChipGroup: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div role="group" aria-label={label}>
    <p className="text-sm font-semibold text-slate-700 mb-1">{label}</p>
    {children}
  </div>
);

export const ExpenseFormModal: React.FC<ExpenseFormModalProps> = ({ data, expense, days, defaultDate, onClose, onSave }) => {
  const { homeCurrency } = data.trip;
  const { isBusy, error, submit } = useSubmit();
  const [people] = useState(() => peopleOf(data));
  const [item, setItem] = useState(expense?.item || '');
  const [amount, setAmount] = useState(expense?.amount != null ? String(expense.amount) : '');
  const [currency, setCurrency] = useState(expense?.currency || data.trip.currency);
  const [rate, setRate] = useState(expense?.rate != null ? String(expense.rate) : '');
  const [isRateEdited, setIsRateEdited] = useState(expense?.rate != null); // 已存的或自己填的匯率不要被線上匯率蓋掉
  const [date, setDate] = useState(expense ? expense.date : defaultDate);
  const [category, setCategory] = useState(expense?.category || EXPENSE_CATEGORIES[0]);
  const [payment, setPayment] = useState(expense?.payment || PAYMENT_METHODS[0]);
  const [paidBy, setPaidBy] = useState(expense?.paidBy || '');
  const [sharers, setSharers] = useState(() => {
    const names = splitNames(expense?.splitWith || '');
    return names.length ? names : people;
  });
  const [note, setNote] = useState(expense?.note || '');

  const isForeign = currency !== homeCurrency;

  useEffect(() => {
    if (!isForeign || isRateEdited) return;
    let isCurrent = true;
    fetchRate(currency, homeCurrency).then((found) => {
      const lastUsed = data.expenses.filter((other) => other.currency === currency && other.rate).pop()?.rate;
      const next = found ?? lastUsed;
      if (isCurrent && next) setRate(String(next));
    });
    return () => {
      isCurrent = false;
    };
  }, [currency, homeCurrency, isForeign, isRateEdited, data.expenses]);

  const changeCurrency = (next: string) => {
    setCurrency(next);
    setRate('');
    setIsRateEdited(false);
  };

  const toggleSharer = (name: string) =>
    setSharers((prev) => {
      const next = people.filter((person) => (person === name ? !prev.includes(name) : prev.includes(person)));
      return next.length ? next : prev; // 至少要留一個人
    });

  const homeValue = Number(amount) * (isForeign ? Number(rate) : 1);

  return (
    <Modal title={expense ? '編輯支出' : '新增支出'} maxWidth="max-w-lg" isBusy={isBusy} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          submit(() =>
            onSave({
              date,
              item: item.trim(),
              amount: Number(amount),
              currency,
              rate: isForeign ? Number(rate) : 1,
              category,
              paidBy,
              splitWith: paidBy ? sharers.join('、') : '',
              payment,
              note,
            })
          );
        }}
        className="space-y-4"
      >
        <Field label="項目" required>
          <input
            type="text"
            required
            pattern=".*\S.*"
            placeholder="如：晚餐"
            value={item}
            onChange={(e) => setItem(e.target.value)}
            className={FIELD_CLASS}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="金額" required>
            <input
              type="number"
              inputMode="decimal"
              required
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className={FIELD_CLASS}
            />
          </Field>
          <Field label="幣別">
            <CurrencySelect value={currency} onChange={changeCurrency} />
          </Field>
        </div>

        {isForeign && (
          <div>
            <Field label={`匯率（1 ${currency} 等於多少 ${homeCurrency}）`} required>
              <input
                type="number"
                inputMode="decimal"
                required
                min="0.000001"
                step="any"
                value={rate}
                onChange={(e) => {
                  setRate(e.target.value);
                  setIsRateEdited(true);
                }}
                className={FIELD_CLASS}
              />
            </Field>
            <p className="mt-1 text-sm text-slate-500 flex flex-wrap justify-between gap-x-3">
              <span>{homeValue > 0 ? `約 ${formatMoney(homeValue, homeCurrency)}` : '會自動帶入今天的匯率，也可以自己改'}</span>
              <a
                href="https://www.exchangerate-api.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-slate-400 hover:underline"
              >
                匯率來源 Exchange Rate API
              </a>
            </p>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <Field label="日期">
            <select value={date} onChange={(e) => setDate(e.target.value)} className={FIELD_CLASS}>
              {days.map((day) => (
                <option key={day.key} value={day.key}>
                  {day.label} - {day.dateStr}
                </option>
              ))}
              {days.every((day) => day.key) && <option value="">其他 - 出發前或未填</option>}
            </select>
          </Field>
          <Field label="類別">
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={FIELD_CLASS}>
              {EXPENSE_CATEGORIES.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </Field>
        </div>

        <ChipGroup label="支付方式">
          <Chips names={PAYMENT_METHODS} selected={[payment]} onToggle={setPayment} />
        </ChipGroup>

        {people.length > 0 ? (
          <ChipGroup label="誰付的">
            <Chips names={people} selected={[paidBy]} onToggle={(name) => setPaidBy(name === paidBy ? '' : name)} />
          </ChipGroup>
        ) : (
          <p className="text-sm text-slate-500">在「編輯旅行」填上成員，就能記錄誰付錢並自動分帳。</p>
        )}
        {paidBy && people.length > 1 && (
          <ChipGroup label="誰要分攤">
            <Chips names={people} selected={sharers} onToggle={toggleSharer} />
          </ChipGroup>
        )}

        <Field label="備註">
          <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className={FIELD_CLASS} />
        </Field>

        <FormActions isBusy={isBusy} error={error} onClose={onClose} />
      </form>
    </Modal>
  );
};

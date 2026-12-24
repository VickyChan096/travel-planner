import { Expense, TripData } from './tripApi';

/** 換成自己的幣別。用自己的幣別記帳、匯率留空時當作 1；外幣沒填匯率就算不出來，當作 0 */
export const homeAmount = ({ amount, rate, currency }: Expense, homeCurrency: string) =>
  (amount || 0) * (rate || (!currency || currency === homeCurrency ? 1 : 0));

export const totalSpent = (expenses: Expense[], homeCurrency: string) =>
  expenses.reduce((sum, item) => sum + homeAmount(item, homeCurrency), 0);

/** 當地幣別的總額。只有全部支出都用當地幣別記帳時才有意義，否則回傳 null。 */
export function localTotal(expenses: Expense[], { currency, homeCurrency }: TripData['trip']): number | null {
  if (currency === homeCurrency || !expenses.length || expenses.some((item) => item.currency !== currency)) return null;
  return expenses.reduce((sum, item) => sum + (item.amount || 0), 0);
}

export const splitNames = (text: string) => [...new Set(text.split(/[,，、]/).map((name) => name.trim()).filter(Boolean))];

/** 參與記帳的人：旅行成員，再加上記帳裡出現過的名字。 */
export const peopleOf = ({ trip, expenses }: TripData) => [
  ...new Set([...trip.members, ...expenses.flatMap((item) => [item.paidBy, ...splitNames(item.splitWith)])].filter(Boolean)),
];

export interface Transfer {
  from: string;
  to: string;
  amount: number;
}

/** 算出誰該給誰多少錢（自己的幣別）。沒填分攤的人代表大家平分；沒填付款人的支出無法計算，會略過。 */
export function settle(data: TripData): Transfer[] {
  const people = peopleOf(data);
  const balance = new Map(people.map((name) => [name, 0]));
  for (const item of data.expenses) {
    if (!item.paidBy) continue;
    const amount = homeAmount(item, data.trip.homeCurrency);
    const sharers = splitNames(item.splitWith);
    const split = sharers.length ? sharers : people;
    balance.set(item.paidBy, balance.get(item.paidBy)! + amount);
    split.forEach((name) => balance.set(name, balance.get(name)! - amount / split.length));
  }

  // 每次都讓欠最多的人還給該收最多的人，轉帳次數會比較少
  const transfers: Transfer[] = [];
  for (;;) {
    const sorted = [...balance].sort((a, b) => a[1] - b[1]);
    const [debtor, creditor] = [sorted[0], sorted[sorted.length - 1]];
    const amount = debtor ? Math.min(-debtor[1], creditor[1]) : 0;
    if (amount < 0.5) return transfers; // 四捨五入後是 0 元
    transfers.push({ from: debtor[0], to: creditor[0], amount: Math.round(amount) });
    balance.set(debtor[0], debtor[1] + amount);
    balance.set(creditor[0], creditor[1] - amount);
  }
}

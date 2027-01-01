import { addDays, addMonths, monthEnd, monthStart } from '../../shared/utils/date';
import { toBase } from '../currency/fx';
import { decimalsOf, Money } from '../currency/money';
import { installmentSchedule } from '../debts/debt';
import { projectRecurring } from '../recurring/engine';
import { signedAmount, type Transaction } from '../transactions/transaction';
import type { FinancialState } from './metrics';

export interface Alert {
  key: string;
  kind: 'planned' | 'recurring' | 'installment';
  title: string;
  date: string;
  amount: number;
  currency: string;
  level: 'overdue' | 'soon' | 'upcoming';
}

/** تنبيهات فقط: لا تدخل في الرصيد الفعلي. */
export function upcomingAlerts(s: FinancialState, today: string, days: number): Alert[] {
  const until = addDays(today, days);
  const level = (date: string): Alert['level'] =>
    date < today ? 'overdue' : date <= addDays(today, 3) ? 'soon' : 'upcoming';
  const make = (
    key: string,
    kind: Alert['kind'],
    title: string,
    date: string,
    amount: number,
    currency: string,
  ): Alert => ({ key, kind, title, date, amount, currency, level: level(date) });
  return [
    ...s.plannedExpenses
      .filter((p) => p.status === 'pending' && p.due_date <= until)
      .map((p) => make(p.id, 'planned', p.title, p.due_date, p.amount, p.currency)),
    ...projectRecurring(s.recurringRules, s.transactions, '1900-01-01', until)
      .filter(
        (o) => o.price && s.categories.find((c) => c.id === o.rule.category_id)?.kind === 'expense',
      )
      .map((o) =>
        make(o.id, 'recurring', o.rule.title, o.date, o.price!.amount, o.price!.currency),
      ),
    ...s.debts
      .filter((d) => d.status === 'active')
      .flatMap((d) =>
        installmentSchedule(d, s.debtPayments)
          .filter((i) => i.unpaid > 0 && i.date <= until)
          .map((i) =>
            make(`${d.id}:${i.date}`, 'installment', d.creditor, i.date, i.unpaid, d.currency),
          ),
      ),
  ].sort((a, b) => a.date.localeCompare(b.date));
}

/** للعرض في الرسوم فقط. */
export const toMajor = (m: Money) => Number(m.minor) / 10 ** decimalsOf(m.currency);
const historic = (t: Transaction, base: string) =>
  toBase(Money.ofMinor(signedAmount(t), t.currency), t.exchange_rate_to_base, base);

export function monthlySeries(s: FinancialState, today: string, count = 6) {
  const base = s.baseCurrency;
  const sum = (xs: Money[]) => xs.reduce((a, b) => a.add(b), Money.zero(base));
  return Array.from({ length: count }, (_, i) => {
    const start = addMonths(monthStart(today), i - count + 1, 1);
    const end = i === count - 1 ? today : monthEnd(start);
    const inMonth = s.transactions.filter((t) => t.date >= start && t.date <= end);
    const income = sum(inMonth.filter((t) => t.type === 'income').map((t) => historic(t, base)));
    const expense = Money.zero(base).subtract(
      sum(inMonth.filter((t) => t.type !== 'income').map((t) => historic(t, base))),
    );
    const balance = sum([
      ...s.accounts.map((a) =>
        toBase(
          Money.ofMinor(a.opening_balance, a.currency),
          a.opening_balance_exchange_rate_to_base,
          base,
        ),
      ),
      ...s.transactions.filter((t) => t.date <= end).map((t) => historic(t, base)),
    ]);
    return {
      month: start.slice(0, 7),
      income: toMajor(income),
      expense: toMajor(expense),
      net: toMajor(income.subtract(expense)),
      balance: toMajor(balance),
    };
  });
}
export function expenseByCategory(s: FinancialState, today: string) {
  const totals = new Map<string, Money>();
  for (const t of s.transactions) {
    if (t.type === 'income' || t.date < monthStart(today) || t.date > today) continue;
    const name = s.categories.find((c) => c.id === t.category_id)?.name ?? 'سداد ديون';
    totals.set(
      name,
      (totals.get(name) ?? Money.zero(s.baseCurrency)).subtract(historic(t, s.baseCurrency)),
    );
  }
  return [...totals]
    .map(([name, m]) => ({ name, value: toMajor(m) }))
    .filter((x) => x.value > 0)
    .sort((a, b) => b.value - a.value);
}

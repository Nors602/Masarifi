import { monthEnd, monthStart } from '../../shared/utils/date';
import type { Account } from '../accounts/account';
import type { Category } from '../categories/category';
import { toBase } from '../currency/fx';
import { Money } from '../currency/money';
import { debtSummary, installmentSchedule, type Debt, type DebtPayment } from '../debts/debt';
import type { PlannedExpense } from '../planned-expenses/plannedExpense';
import { projectRecurring } from '../recurring/engine';
import type { RecurringRule } from '../recurring/rule';
import { signedAmount, type Transaction } from '../transactions/transaction';

export interface FinancialState {
  baseCurrency: string;
  /** للتقديرات المستقبلية فقط، لا تمس السجلات التاريخية. */
  currentRates: Readonly<Record<string, string>>;
  accounts: readonly Account[];
  categories: readonly Category[];
  transactions: readonly Transaction[];
  recurringRules: readonly RecurringRule[];
  plannedExpenses: readonly PlannedExpense[];
  debts: readonly Debt[];
  debtPayments: readonly DebtPayment[];
}
export function computeDashboardMetrics(state: FinancialState, referenceDate: string) {
  const base = state.baseCurrency;
  const end = monthEnd(referenceDate);
  const sum = (xs: Money[]) => xs.reduce((a, b) => a.add(b), Money.zero(base));
  const now = (amount: number, currency: string) => {
    const r = currency === base ? '1' : state.currentRates[currency];
    if (!r) throw new Error(`Missing current rate: ${currency}`);
    return toBase(Money.ofMinor(amount, currency), r, base);
  };
  const historic = (t: Transaction) => {
    if (state.accounts.find((a) => a.id === t.account_id)?.currency !== t.currency)
      throw new Error(`Account/transaction mismatch: ${t.id}`);
    return toBase(Money.ofMinor(signedAmount(t), t.currency), t.exchange_rate_to_base, base);
  };
  const actualBalance = sum([
    ...state.accounts.map((a) =>
      toBase(
        Money.ofMinor(a.opening_balance, a.currency),
        a.opening_balance_exchange_rate_to_base,
        base,
      ),
    ),
    ...state.transactions.filter((t) => t.date <= referenceDate).map(historic),
  ]);
  const scheduled = sum(
    state.transactions.filter((t) => t.date > referenceDate && t.date <= end).map(historic),
  );
  const active = state.debts.filter((d) => d.status !== 'cancelled');
  const remainingDebt = sum(
    active.map((d) => now(debtSummary(d, state.debtPayments, referenceDate).remaining, d.currency)),
  );
  // دفعات مسجلة بتاريخ لاحق تغطي الأقساط أيضاً، فلا تُحسب مرتين.
  const debtInstallmentsDueThisMonth = sum(
    active.flatMap((d) =>
      installmentSchedule(d, state.debtPayments, end)
        .filter((i) => i.date <= end)
        .map((i) => now(i.unpaid, d.currency)),
    ),
  );
  const pendingPlannedThisMonth = sum(
    state.plannedExpenses
      .filter((p) => p.status === 'pending' && !p.linked_transaction_id && p.due_date <= end)
      .map((p) => now(p.amount, p.currency)),
  );
  const expense: Money[] = [],
    income: Money[] = [],
    missingPrices: string[] = [];
  for (const o of projectRecurring(
    state.recurringRules,
    state.transactions,
    monthStart(referenceDate),
    end,
  )) {
    const kind = state.categories.find((c) => c.id === o.rule.category_id)?.kind;
    if (!kind) throw new Error(`Unknown category: ${o.rule.category_id}`);
    if (!o.price) missingPrices.push(o.id);
    else (kind === 'income' ? income : expense).push(now(o.price.amount, o.price.currency));
  }
  const pendingRecurringThisMonth = sum(expense);
  const pendingRecurringIncomeThisMonth = sum(income);
  const projectedEndOfMonth = actualBalance
    .add(scheduled)
    .add(pendingRecurringIncomeThisMonth)
    .subtract(pendingPlannedThisMonth)
    .subtract(pendingRecurringThisMonth)
    .subtract(debtInstallmentsDueThisMonth);
  return {
    actualBalance,
    remainingDebt,
    pendingPlannedThisMonth,
    pendingRecurringThisMonth,
    pendingRecurringIncomeThisMonth,
    debtInstallmentsDueThisMonth,
    projectedEndOfMonth,
    missingPrices,
    isComplete: missingPrices.length === 0,
  };
}

import { describe, expect, test } from 'vitest';
import { toBase } from '../../../src/domain/currency/fx';
import { Money } from '../../../src/domain/currency/money';
import {
  computeDashboardMetrics,
  type FinancialState,
} from '../../../src/domain/dashboard/metrics';
import {
  createDebtPayment,
  debtSummary,
  installmentSchedule,
  reverseDebtPayment,
  type Debt,
} from '../../../src/domain/debts/debt';
import {
  addPriceVersion,
  generateOccurrences,
  materialize,
  pauseRule,
  projectRecurring,
  resolvePriceAt,
  resumeRule,
} from '../../../src/domain/recurring/engine';
import type { RecurringRule } from '../../../src/domain/recurring/rule';
import { correctTransaction, signedAmount } from '../../../src/domain/transactions/transaction';

const now = '2027-01-01T00:00:00Z';
const price = (from: string, amount: number) => ({
  id: `p${from}`,
  recurring_rule_id: 'r',
  amount,
  currency: 'USD',
  effective_from: from,
});
const rule = (over: Partial<RecurringRule> = {}): RecurringRule => ({
  id: 'r',
  title: 'إيجار',
  category_id: 'c',
  account_id: 'a',
  frequency: 'monthly',
  interval: 1,
  start_date: '2027-01-31',
  status: 'active',
  auto_materialize: false,
  created_at: now,
  updated_at: now,
  pauses: [],
  price_versions: [price('2027-01-01', 1000)],
  ...over,
});
const dates = (r: RecurringRule, to = '2027-05-31') =>
  generateOccurrences(r, '2027-01-01', to).map((o) => o.date);
const usd = { rate: '1', base: 'USD' };

describe('money', () => {
  test('exact arithmetic, rounding, precision', () => {
    expect(Money.parse('0.1', 'USD').add(Money.parse('0.2', 'USD')).minor).toBe(30n);
    expect(Money.ofMinor(5, 'USD').divide('2').minor).toBe(3n);
    expect(Money.ofMinor(-5, 'USD').multiply('0.5').minor).toBe(-3n);
    expect(Money.parse('1.2345', 'KWD').format()).toBe('1.235 KWD');
    expect(Money.ofMinor(1234567, 'JPY').format()).toBe('1,234,567 JPY');
    expect(() => Money.zero('USD').add(Money.zero('EUR'))).toThrow();
    expect(() => Money.zero('USD').divide('0')).toThrow();
  });
  test('fx across decimal precisions', () => {
    expect(toBase(Money.ofMinor(1000, 'JPY'), '0.0067', 'USD').minor).toBe(670n);
    expect(() => toBase(Money.zero('USD'), '2', 'USD')).toThrow();
  });
});
describe('recurring', () => {
  test('month-end clamping keeps intended day', () => {
    expect(dates(rule())).toEqual([
      '2027-01-31',
      '2027-02-28',
      '2027-03-31',
      '2027-04-30',
      '2027-05-31',
    ]);
  });
  test('leap years, intervals, daily and weekly, end date', () => {
    expect(dates(rule({ frequency: 'yearly', start_date: '2028-02-29' }), '2032-03-01')).toEqual([
      '2028-02-29',
      '2029-02-28',
      '2030-02-28',
      '2031-02-28',
      '2032-02-29',
    ]);
    expect(
      dates(
        rule({ frequency: 'daily', interval: 2, start_date: '2027-01-30', end_date: '2027-02-03' }),
      ),
    ).toEqual(['2027-01-30', '2027-02-01', '2027-02-03']);
    expect(
      dates(rule({ frequency: 'weekly', interval: 2, start_date: '2027-01-01' }), '2027-01-29'),
    ).toEqual(['2027-01-01', '2027-01-15', '2027-01-29']);
  });
  test('pause history survives resume', () => {
    const r = resumeRule(pauseRule(rule(), '2027-02-01', []), '2027-04-30');
    expect(dates(r)).toEqual(['2027-01-31', '2027-04-30', '2027-05-31']);
  });
  test('price changes, missing price, immutability, idempotency', () => {
    const r = rule({ price_versions: [price('2027-03-01', 1500)] });
    expect(resolvePriceAt(r, '2027-02-28')).toBeNull();
    expect(resolvePriceAt(r, '2027-03-01')?.amount).toBe(1500);
    const o = generateOccurrences(rule(), '2027-01-01', '2027-01-31')[0]!;
    const tx = materialize(o, [], 'expense', usd, 't', now);
    expect(() => materialize(o, [tx], 'expense', usd, 't2', now)).toThrow('Already');
    expect(projectRecurring([rule()], [tx], '2027-01-01', '2027-01-31')).toEqual([]);
    expect(() => addPriceVersion(rule(), price('2027-01-15', 1), [tx])).toThrow('Retroactive');
    expect(() => addPriceVersion(rule(), price('2027-01-01', 1), [])).toThrow('immutable');
    const [rev, rep] = correctTransaction(
      tx,
      [tx],
      { amount: 900 },
      { reversal: 'x', replacement: 'y' },
      now,
    );
    expect([tx, rev, rep].reduce((s, t) => s + signedAmount(t), 0)).toBe(-900);
    expect(() =>
      correctTransaction(tx, [tx, rev], {}, { reversal: 'z', replacement: 'w' }, now),
    ).toThrow();
  });
});
const debt: Debt = {
  id: 'd',
  creditor: 'x',
  principal_amount: 1000,
  currency: 'USD',
  start_date: '2026-12-31',
  installment_amount: 400,
  installment_frequency: 'monthly',
  status: 'active',
};
const pay = (amount: number) => ({
  id: 'dp',
  transaction_id: 'dt',
  amount,
  date: '2027-01-01',
  account_id: 'a',
  now,
  ...usd,
});

describe('debts', () => {
  test('schedule, partial, full, overpayment, reversal', () => {
    expect(installmentSchedule(debt, []).map((i) => [i.date, i.amount])).toEqual([
      ['2027-01-31', 400],
      ['2027-02-28', 400],
      ['2027-03-31', 200],
    ]);
    const { payment, transaction } = createDebtPayment(debt, [], pay(500));
    expect(debtSummary(debt, [payment])).toMatchObject({
      paid: 500,
      remaining: 500,
      progress: 5000,
      settled: false,
    });
    expect(installmentSchedule(debt, [payment]).map((i) => i.unpaid)).toEqual([0, 300, 200]);
    expect(() => createDebtPayment(debt, [payment], pay(501))).toThrow('Overpayment');
    expect(debtSummary(debt, [createDebtPayment(debt, [], pay(1000)).payment]).settled).toBe(true);
    const rev = reverseDebtPayment(
      payment,
      [payment],
      transaction,
      { payment: 'r1', transaction: 'r2' },
      now,
    );
    expect(debtSummary(debt, [payment, rev.payment]).paid).toBe(0);
  });
});
describe('dashboard', () => {
  const state: FinancialState = {
    baseCurrency: 'USD',
    currentRates: { EUR: '1.2' },
    accounts: [
      {
        id: 'a',
        name: 'نقد',
        currency: 'USD',
        opening_balance: 10000,
        opening_balance_exchange_rate_to_base: '1',
        is_archived: false,
      },
      {
        id: 'e',
        name: 'يورو',
        currency: 'EUR',
        opening_balance: 1000,
        opening_balance_exchange_rate_to_base: '1.1',
        is_archived: false,
      },
    ],
    categories: [{ id: 'c', name: 'سكن', kind: 'expense', is_archived: false }],
    transactions: [],
    recurringRules: [rule()],
    debts: [debt],
    debtPayments: [],
    plannedExpenses: [
      {
        id: 'pe',
        title: 't',
        amount: 100,
        currency: 'EUR',
        category_id: 'c',
        account_id: 'e',
        due_date: '2027-01-20',
        status: 'pending',
      },
    ],
  };
  test('metrics, historical fx lock, deterministic', () => {
    const m = computeDashboardMetrics(state, '2027-01-10');
    expect([
      m.actualBalance.minor,
      m.pendingPlannedThisMonth.minor,
      m.pendingRecurringThisMonth.minor,
      m.debtInstallmentsDueThisMonth.minor,
      m.projectedEndOfMonth.minor,
    ]).toEqual([11100n, 120n, 1000n, 400n, 9580n]);
    expect(
      computeDashboardMetrics({ ...state, currentRates: { EUR: '9' } }, '2027-01-10').actualBalance
        .minor,
    ).toBe(11100n);
    expect(computeDashboardMetrics(state, '2027-01-10')).toEqual(m);
  });
  test('month transition and missing price', () => {
    const feb = computeDashboardMetrics(
      { ...state, recurringRules: [rule({ price_versions: [] })] },
      '2027-02-01',
    );
    expect(feb.missingPrices).toEqual(['r:2027-02-28']);
    expect(feb.isComplete).toBe(false);
    expect(feb.debtInstallmentsDueThisMonth.minor).toBe(800n);
  });
});

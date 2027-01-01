import { expect, test } from 'vitest';
import { Money } from '../../../src/domain/currency/money';
import {
  expenseByCategory,
  expenseTotalsByCategory,
  monthlySeries,
  reportRange,
  transactionTotals,
  upcomingAlerts,
} from '../../../src/domain/dashboard/insights';
import type { FinancialState } from '../../../src/domain/dashboard/metrics';

const s: FinancialState = {
  baseCurrency: 'USD',
  currentRates: {},
  categories: [{ id: 'c', name: 'طعام', kind: 'expense', is_archived: false }],
  recurringRules: [],
  debtPayments: [],
  accounts: [
    {
      id: 'a',
      name: 'n',
      currency: 'USD',
      opening_balance: 1000,
      opening_balance_exchange_rate_to_base: '1',
      is_archived: false,
    },
  ],
  transactions: [
    {
      id: 't',
      type: 'expense',
      amount: 300,
      currency: 'USD',
      exchange_rate_to_base: '1',
      category_id: 'c',
      account_id: 'a',
      date: '2027-01-02',
      payee_or_source: '',
      note: '',
      created_at: '2027-01-02T00:00:00Z',
      updated_at: '2027-01-02T00:00:00Z',
    },
  ],
  plannedExpenses: [
    {
      id: 'p',
      title: 'x',
      amount: 1,
      currency: 'USD',
      category_id: 'c',
      account_id: 'a',
      due_date: '2027-01-01',
      status: 'pending',
    },
  ],
  debts: [
    {
      id: 'd',
      creditor: 'y',
      principal_amount: 100,
      currency: 'USD',
      start_date: '2027-01-01',
      due_date: '2027-01-20',
      status: 'active',
    },
  ],
};
test('alerts levels and window', () => {
  expect(upcomingAlerts(s, '2027-01-03', 7).map((a) => a.level)).toEqual(['overdue']);
  expect(upcomingAlerts(s, '2027-01-18', 7).map((a) => [a.kind, a.level])).toEqual([
    ['planned', 'overdue'],
    ['installment', 'soon'],
  ]);
});
test('series', () => {
  expect(monthlySeries(s, '2027-01-10', 2)).toEqual([
    { month: '2026-12', income: 0, expense: 0, net: 0, balance: 10 },
    { month: '2027-01', income: 0, expense: 3, net: -3, balance: 7 },
  ]);
  expect(expenseByCategory(s, '2027-01-10')).toEqual([{ name: 'طعام', value: 3 }]);
});

test('report periods use calendar boundaries and weeks start on Monday', () => {
  expect(reportRange('2027-01-03', 'day')).toEqual({ from: '2027-01-03', to: '2027-01-03' });
  expect(reportRange('2027-01-03', 'week')).toEqual({
    from: '2026-12-28',
    to: '2027-01-03',
  });
  expect(reportRange('2027-02-10', 'month')).toEqual({
    from: '2027-02-01',
    to: '2027-02-28',
  });
  expect(reportRange('2027-02-10', 'year')).toEqual({
    from: '2027-01-01',
    to: '2027-12-31',
  });
});

test('period totals include reversals and preserve historical exchange rates', () => {
  const state: FinancialState = {
    ...s,
    accounts: [
      ...s.accounts,
      {
        id: 'eur-account',
        name: 'Euro account',
        currency: 'EUR',
        opening_balance: 0,
        opening_balance_exchange_rate_to_base: '2',
        is_archived: false,
      },
    ],
    transactions: [
      ...s.transactions,
      {
        ...s.transactions[0]!,
        id: 'income',
        type: 'income',
        amount: 10000,
        category_id: null,
        date: '2027-01-03',
      },
      {
        ...s.transactions[0]!,
        id: 'expense',
        amount: 2000,
        date: '2027-01-04',
      },
      {
        ...s.transactions[0]!,
        id: 'reversal',
        amount: 1000,
        date: '2027-01-05',
        reverses_id: 'expense',
      },
      {
        ...s.transactions[0]!,
        id: 'outside-period',
        amount: 5000,
        date: '2027-02-01',
      },
      {
        ...s.transactions[0]!,
        id: 'foreign-expense',
        amount: 100,
        currency: 'EUR',
        exchange_rate_to_base: '2',
        account_id: 'eur-account',
        date: '2027-01-06',
      },
    ],
  };

  expect(transactionTotals(state, '2027-01-01', '2027-01-31')).toEqual({
    income: Money.ofMinor(10000, 'USD'),
    expense: Money.ofMinor(1500, 'USD'),
    net: Money.ofMinor(8500, 'USD'),
    transactionCount: 5,
  });
  expect(expenseTotalsByCategory(state, '2027-01-01', '2027-01-31')[0]?.amount).toEqual(
    Money.ofMinor(1500, 'USD'),
  );
});

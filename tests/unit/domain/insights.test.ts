import { expect, test } from 'vitest';
import {
  expenseByCategory,
  monthlySeries,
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

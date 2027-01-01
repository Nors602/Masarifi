// @vitest-environment node
import 'fake-indexeddb/auto';
import { beforeEach, expect, test } from 'vitest';
import { createDb, MIGRATIONS } from '../../src/infrastructure/database/db';
import { createRepositories } from '../../src/infrastructure/repositories/repositories';

const now = '2027-01-01T00:00:00Z';
const fx = { rate: '1', base: 'USD', now };
let n = 0,
  name = '',
  repos: ReturnType<typeof createRepositories>,
  db: ReturnType<typeof createDb>;
const account = {
  id: 'a',
  name: 'نقد',
  currency: 'USD',
  opening_balance: 0,
  opening_balance_exchange_rate_to_base: '1',
  is_archived: false,
};
const planned = {
  id: 'p',
  title: 'كهرباء',
  amount: 100,
  currency: 'USD',
  category_id: 'c',
  account_id: 'a',
  due_date: '2027-01-05',
  status: 'pending' as const,
};
const settle = (op: string, tx: string) =>
  repos.operations.settle({
    ...fx,
    opId: op,
    transaction_id: tx,
    planned_id: 'p',
    amount: 120,
    date: '2027-01-05',
  });
const pay = (op: string, amount: number) =>
  repos.operations.payDebt({
    ...fx,
    opId: op,
    id: `dp${op}`,
    transaction_id: `t${op}`,
    debt_id: 'd',
    account_id: 'a',
    amount,
    date: '2027-01-02',
  });
const ids = { transaction: 'u1', replacement: 'u2', payment: 'u3' };

beforeEach(async () => {
  name = `db${n++}`;
  db = createDb(name);
  repos = createRepositories(db);
  await repos.accounts.create(account);
  await repos.categories.create({ id: 'c', name: 'فواتير', kind: 'expense', is_archived: false });
  await repos.plannedExpenses.create(planned);
  await repos.debts.create({
    id: 'd',
    creditor: 'x',
    principal_amount: 500,
    currency: 'USD',
    start_date: '2027-01-01',
    status: 'active',
  });
});

test('CRUD survives reopening', async () => {
  await repos.accounts.update('a', { name: 'صندوق' });
  db.close();
  expect((await createRepositories(createDb(name)).accounts.getById('a'))?.name).toBe('صندوق');
});
test('referential integrity and locks', async () => {
  await expect(
    repos.plannedExpenses.create({ ...planned, id: 'q', account_id: 'zz' }),
  ).rejects.toThrow('Missing');
  await expect(repos.accounts.delete('a')).rejects.toThrow('in use');
  await expect(repos.accounts.update('a', { currency: 'EUR' })).rejects.toThrow('Locked');
  await expect(
    repos.plannedExpenses.bulkCreate([{ ...planned, id: 'q' }, planned]),
  ).rejects.toThrow();
  expect(await repos.plannedExpenses.getAll()).toHaveLength(1);
});
test('concurrent settlement commits once, then undo restores', async () => {
  const results = await Promise.allSettled([settle('o1', 't1'), settle('o2', 't2')]);
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  expect(await repos.transactions.getAll()).toHaveLength(1);
  const [op] = await repos.operationLogs.getAll();
  await repos.operations.undo(op!.id, ids, now);
  expect((await repos.plannedExpenses.getById('p'))?.status).toBe('pending');
  await expect(repos.operations.undo(op!.id, ids, now)).rejects.toThrow('Already');
});
test('rollback leaves nothing behind', async () => {
  await repos.settings.create({ id: 's', value: '1' });
  await pay('o1', 100);
  await expect(settle('o1', 't9')).rejects.toThrow();
  expect((await repos.plannedExpenses.getById('p'))?.status).toBe('pending');
  expect(await repos.transactions.getById('t9')).toBeUndefined();
});
test('debt payment: duplicate, settle, undo', async () => {
  await pay('o1', 500);
  await expect(pay('o1', 500)).rejects.toThrow();
  expect((await repos.debts.getById('d'))?.status).toBe('settled');
  await repos.operations.undo('o1', ids, now);
  expect((await repos.debts.getById('d'))?.status).toBe('active');
  expect(await repos.debtPayments.getAll()).toHaveLength(2);
});
test('occurrence is unique and price history immutable', async () => {
  const price = {
    id: 'v',
    recurring_rule_id: 'r',
    amount: 50,
    currency: 'USD',
    effective_from: '2027-01-01',
  };
  await repos.recurring.create({
    id: 'r',
    title: 'نت',
    category_id: 'c',
    account_id: 'a',
    frequency: 'monthly',
    interval: 1,
    start_date: '2027-01-01',
    status: 'active',
    auto_materialize: false,
    created_at: now,
    updated_at: now,
    pauses: [],
    price_versions: [price],
  });
  const run = (op: string) =>
    repos.operations.materialize({
      ...fx,
      opId: op,
      transaction_id: op,
      rule_id: 'r',
      date: '2027-01-01',
    });
  await run('m1');
  await expect(run('m2')).rejects.toThrow('Already');
  await expect(repos.recurring.addPrice({ ...price, id: 'v2' })).rejects.toThrow('immutable');
  await repos.operations.correct('m1', { amount: 60 }, { reversal: 'x', replacement: 'y' }, now);
  const original = (await repos.transactions.getById('m1'))!;
  await expect(
    db.table('transactions').add({ ...original, id: 'dup', occurrence_key: 'r:2027-01-01' }),
  ).rejects.toThrow();
  await expect(repos.transactions.update('m1', { exchange_rate_to_base: '2' })).rejects.toThrow();
});
test('migration preserves data; failed migration changes nothing', async () => {
  db.close();
  const bad = createDb(name, [
    ...MIGRATIONS,
    {
      version: 2,
      stores: {},
      upgrade: async () => {
        throw new Error('boom');
      },
    },
  ]);
  await expect(bad.open()).rejects.toThrow();
  bad.close();
  const good = createDb(name, [
    ...MIGRATIONS,
    { version: 2, stores: { accounts: 'id, currency' } },
  ]);
  expect(await good.table('accounts').count()).toBe(1);
  expect(good.verno).toBe(2);
});
test('paid planned expense is protected', async () => {
  await expect(repos.plannedExpenses.update('p', { status: 'paid' })).rejects.toThrow('settle');
  await settle('o1', 't1');
  await expect(repos.plannedExpenses.delete('p')).rejects.toThrow('Paid');
});

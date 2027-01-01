import type Dexie from 'dexie';
import { z } from 'zod';
import { accountSchema } from '../../domain/accounts/account';
import { categorySchema } from '../../domain/categories/category';
import { assertRate } from '../../domain/currency/fx';
import { debtPaymentSchema, debtSchema, debtSummary } from '../../domain/debts/debt';
import { plannedExpenseSchema } from '../../domain/planned-expenses/plannedExpense';
import { priceVersionSchema, recurringRuleSchema } from '../../domain/recurring/rule';
import { transactionSchema } from '../../domain/transactions/transaction';
import { isoDate } from '../../shared/utils/date';

export const BACKUP_VERSION = 1;
const id = z.string().min(1);
const SCHEMAS = {
  accounts: accountSchema,
  categories: categorySchema,
  transactions: transactionSchema,
  recurring_rules: recurringRuleSchema.omit({ pauses: true, price_versions: true }),
  price_versions: priceVersionSchema,
  planned_expenses: plannedExpenseSchema,
  debts: debtSchema,
  debt_payments: debtPaymentSchema,
  recurrence_events: z.object({ id, recurring_rule_id: id, from: isoDate, to: isoDate.optional() }),
  settings: z.object({ id, value: z.string() }),
  operation_logs: z.object({
    id,
    kind: z.enum(['settlement', 'materialization', 'debt_payment']),
    target: id,
    transaction_id: id,
    created_at: z.string(),
    undone: z.boolean(),
  }),
};
type Tables = { [K in keyof typeof SCHEMAS]: z.infer<(typeof SCHEMAS)[K]>[] };
const NAMES = Object.keys(SCHEMAS) as (keyof Tables)[];

export async function exportBackup(db: Dexie, now: string) {
  const data = await db.transaction('r', db.tables, async () => {
    const out: Record<string, unknown[]> = {};
    for (const name of NAMES) out[name] = await db.table(name).orderBy(':id').toArray();
    return out;
  });
  return JSON.stringify(
    { app: 'masarifi', appVersion: '0.1.0', schemaVersion: BACKUP_VERSION, exportedAt: now, data },
    null,
    2,
  );
}

/** يتحقق من الملف كاملاً قبل أي كتابة. يرمي عند أول خلل. */
export function parseBackup(text: string): Tables {
  const file = z
    .object({
      app: z.literal('masarifi'),
      schemaVersion: z.number(),
      data: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
    })
    .parse(JSON.parse(text));
  if (file.schemaVersion !== BACKUP_VERSION) throw new Error('Unsupported version');
  const fail = (why: string): never => {
    throw new Error(`Invalid backup: ${why}`);
  };
  const out = {} as Record<string, unknown[]>;
  for (const name of NAMES) {
    const rows = file.data[name] ?? fail(`missing ${name}`);
    out[name] = rows.map((row) => {
      const parsed = (SCHEMAS[name] as z.ZodType<object>).parse(row);
      return row.occurrence_key === undefined
        ? parsed
        : { ...parsed, occurrence_key: row.occurrence_key };
    });
    if (new Set(rows.map((r) => r.id)).size !== rows.length) fail(`duplicate id in ${name}`);
  }
  const t = out as unknown as Tables;
  const index = <T extends { id: string }>(rows: T[]) => new Map(rows.map((r) => [r.id, r]));
  const accounts = index(t.accounts),
    categories = index(t.categories),
    rules = index(t.recurring_rules),
    debts = index(t.debts),
    txs = index(t.transactions);
  const need = <T>(map: Map<string, T>, key: string): T =>
    map.get(key) ?? fail(`missing reference ${key}`);
  const base = t.settings.find((s) => s.id === 'baseCurrency')?.value ?? 'SYP';
  const unique = (keys: unknown[]) => {
    if (new Set(keys).size !== keys.length) fail('duplicate key');
  };

  for (const a of t.accounts) assertRate(a.currency, base, a.opening_balance_exchange_rate_to_base);
  for (const x of t.transactions) {
    if (need(accounts, x.account_id).currency !== x.currency) fail('account currency');
    if (x.category_id && need(categories, x.category_id).kind !== x.type) fail('category kind');
    if (x.recurring_rule_id) need(rules, x.recurring_rule_id);
    if (x.debt_id) need(debts, x.debt_id);
    if (x.reverses_id) need(txs, x.reverses_id);
    const key = (x as { occurrence_key?: unknown }).occurrence_key;
    if (key !== undefined && key !== `${x.recurring_rule_id}:${x.recurring_occurrence_date}`)
      fail('occurrence key');
    assertRate(x.currency, base, x.exchange_rate_to_base);
  }
  unique(t.transactions.map((x) => (x as { occurrence_key?: string }).occurrence_key ?? x.id));
  for (const r of t.recurring_rules) {
    need(accounts, r.account_id);
    need(categories, r.category_id);
  }
  for (const v of t.price_versions)
    if (need(accounts, need(rules, v.recurring_rule_id).account_id).currency !== v.currency)
      fail('price currency');
  unique(t.price_versions.map((v) => `${v.recurring_rule_id}:${v.effective_from}`));
  for (const e of t.recurrence_events) need(rules, e.recurring_rule_id);
  for (const p of t.planned_expenses) {
    need(categories, p.category_id);
    if (need(accounts, p.account_id).currency !== p.currency) fail('planned currency');
    if (p.status === 'paid') need(txs, p.linked_transaction_id ?? '');
  }
  for (const p of t.debt_payments) {
    need(debts, p.debt_id);
    need(accounts, p.account_id);
    const x = need(txs, p.linked_transaction_id);
    if (x.amount !== p.amount || x.currency !== p.currency || x.debt_payment_id !== p.id)
      fail('payment link');
  }
  unique(t.transactions.map((x) => x.debt_payment_id ?? x.id));
  for (const d of t.debts) {
    const s = debtSummary(d, t.debt_payments);
    if (
      s.remaining < 0 ||
      s.paid < 0 ||
      (d.status !== 'cancelled' && (d.status === 'settled') !== s.settled)
    )
      fail('debt balance');
  }
  return t;
}
export async function importBackup(db: Dexie, tables: Tables) {
  await db.transaction('rw', db.tables, async () => {
    for (const name of NAMES) {
      await db.table(name).clear();
      await db.table(name).bulkAdd(tables[name]);
    }
  });
}

/** بيانات تجريبية بمعرّفات تبدأ بـ seed- حتى لا تختلط ببياناتك. */
export async function addSeed(db: Dexie, today: string) {
  await db.transaction('rw', db.tables, async () => {
    const base =
      ((await db.table('settings').get('baseCurrency')) as { value: string } | undefined)?.value ??
      'SYP';
    const stamp = new Date().toISOString();
    await db.table('accounts').add({
      id: 'seed-account',
      name: 'حساب (تجريبي)',
      currency: base,
      opening_balance: 10000000,
      opening_balance_exchange_rate_to_base: '1',
      is_archived: false,
    });
    await db.table('categories').bulkAdd([
      { id: 'seed-food', name: 'طعام (تجريبي)', kind: 'expense', is_archived: false },
      { id: 'seed-salary', name: 'راتب (تجريبي)', kind: 'income', is_archived: false },
    ]);
    const tx = (tid: string, type: string, amount: number, category_id: string) => ({
      id: tid,
      type,
      amount,
      currency: base,
      exchange_rate_to_base: '1',
      category_id,
      account_id: 'seed-account',
      date: today,
      payee_or_source: 'بيانات تجريبية',
      note: '',
      created_at: stamp,
      updated_at: stamp,
    });
    await db
      .table('transactions')
      .bulkAdd([
        tx('seed-t1', 'income', 5000000, 'seed-salary'),
        tx('seed-t2', 'expense', 750000, 'seed-food'),
      ]);
  });
}
export async function removeSeed(db: Dexie) {
  await db.transaction('rw', db.tables, async () => {
    type Row = { id: string; account_id?: string; category_id?: string; reverses_id?: string };
    for (const name of NAMES) {
      const mixed = await db
        .table(name)
        .filter(
          (r: Row) =>
            !r.id.startsWith('seed-') &&
            [r.account_id, r.category_id, r.reverses_id].some((v) => v?.startsWith('seed-')),
        )
        .count();
      if (mixed) throw new Error('Seed in use');
    }
    for (const name of ['transactions', 'accounts', 'categories'])
      await db.table(name).where('id').startsWith('seed-').delete();
  });
}

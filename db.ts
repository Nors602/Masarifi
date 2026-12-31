import Dexie, { type Transaction as DbTx } from 'dexie';
export interface Migration {
  version: number;
  stores: Record<string, string>;
  upgrade?: (tx: DbTx) => Promise<void>;
}
/** لا تعدّل إصداراً منشوراً؛ أضف إصداراً جديداً. */
export const MIGRATIONS: readonly Migration[] = [
  {
    version: 1,
    stores: {
      accounts: 'id',
      categories: 'id, kind',
      transactions:
        'id, date, type, account_id, category_id, debt_id, reverses_id, &debt_payment_id, &occurrence_key',
      recurring_rules: 'id, account_id, category_id',
      price_versions: 'id, recurring_rule_id, &[recurring_rule_id+effective_from]',
      planned_expenses: 'id, due_date, status, account_id, category_id',
      debts: 'id, status',
      debt_payments: 'id, debt_id, account_id, date',
      recurrence_events: 'id, recurring_rule_id',
      settings: 'id',
      operation_logs: 'id, created_at',
    },
  },
];
export function createDb(name = 'masarifi', migrations: readonly Migration[] = MIGRATIONS) {
  const db = new Dexie(name);
  for (const m of migrations) {
    const v = db.version(m.version).stores(m.stores);
    if (m.upgrade) v.upgrade(m.upgrade);
  }
  return db;
}

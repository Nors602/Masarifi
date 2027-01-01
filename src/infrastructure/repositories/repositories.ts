import type Dexie from 'dexie';
import { z } from 'zod';
import type { Repository } from '../../application/interfaces/repository';
import { accountSchema, type Account } from '../../domain/accounts/account';
import { categorySchema, type Category } from '../../domain/categories/category';
import {
  debtSchema,
  createDebtPayment,
  debtSummary,
  reverseDebtPayment,
  type Debt,
  type DebtPayment,
} from '../../domain/debts/debt';
import {
  plannedExpenseSchema,
  type PlannedExpense,
} from '../../domain/planned-expenses/plannedExpense';
import {
  addPriceVersion,
  generateOccurrences,
  materialize,
  pauseRule,
  resumeRule,
} from '../../domain/recurring/engine';
import {
  recurringRuleSchema,
  type PriceVersion,
  type RecurringRule,
} from '../../domain/recurring/rule';
import {
  correctTransaction,
  transactionSchema,
  type Transaction,
} from '../../domain/transactions/transaction';

type RuleRow = Omit<RecurringRule, 'price_versions' | 'pauses'>;
type Row = Record<string, unknown> & { id: string };
export interface OperationLog {
  id: string;
  kind: 'settlement' | 'materialization' | 'debt_payment';
  target: string;
  transaction_id: string;
  created_at: string;
  undone: boolean;
}
export interface Setting {
  id: string;
  value: string;
}
export interface FxInput {
  rate: string;
  base: string;
}

/** من يشير إلى من، لمنع حذف سجل مستخدم. */
const REFERENCES: Record<string, [string, string][]> = {
  accounts: [
    ['transactions', 'account_id'],
    ['recurring_rules', 'account_id'],
    ['planned_expenses', 'account_id'],
    ['debt_payments', 'account_id'],
  ],
  categories: [
    ['transactions', 'category_id'],
    ['recurring_rules', 'category_id'],
    ['planned_expenses', 'category_id'],
  ],
  recurring_rules: [
    ['transactions', 'recurring_rule_id'],
    ['price_versions', 'recurring_rule_id'],
  ],
  debts: [['debt_payments', 'debt_id']],
};
const withKey = (t: Transaction) =>
  t.recurring_rule_id && !t.reverses_id
    ? { ...t, occurrence_key: `${t.recurring_rule_id}:${t.recurring_occurrence_date}` }
    : t;
const clean = <T>(row: T): T => {
  if (!row) return row;
  const copy = { ...row } as T & { occurrence_key?: string };
  delete copy.occurrence_key;
  return copy;
};

export function createRepositories(db: Dexie) {
  const atomic = <R>(work: () => Promise<R>) =>
    db.transaction('rw', db.tables, async () => await work());
  const get = async <T>(table: string, id: string): Promise<T> => {
    const row = (await db.table(table).get(id)) as T | undefined;
    if (!row) throw new Error(`Missing ${table}: ${id}`);
    return clean(row);
  };
  const usedBy = async (table: string, id: string) => {
    for (const [t, field] of REFERENCES[table] ?? [])
      if (
        await db
          .table(t)
          .filter((r: Row) => r[field] === id)
          .count()
      )
        return true;
    return false;
  };
  /** الحساب موجود وعملته مطابقة، والتصنيف من النوع المطلوب. */
  const checkLinks = async (
    x: { account_id: string; currency?: string; category_id?: string | null },
    kind?: string,
  ) => {
    const account = await get<Account>('accounts', x.account_id);
    if (x.currency && account.currency !== x.currency) throw new Error('Account currency mismatch');
    if (x.category_id) {
      const category = await get<Category>('categories', x.category_id);
      if (kind && category.kind !== kind) throw new Error('Incompatible category');
    }
  };

  function repo<T extends { id: string }>(
    table: string,
    schema: z.ZodType<T>,
    opts: {
      check?: (e: T) => Promise<void>;
      locked?: string[];
      toRow?: (e: T) => object;
    } = {},
  ): Repository<T> {
    const t = () => db.table(table);
    const insert = async (e: T) => {
      const parsed = schema.parse(e);
      await opts.check?.(parsed);
      await t().add(opts.toRow ? opts.toRow(parsed) : parsed);
    };
    return {
      create: (e) => atomic(() => insert(e)),
      bulkCreate: (es) =>
        atomic(async () => {
          for (const e of es) await insert(e);
        }),
      getById: async (id) => clean((await t().get(id)) as T | undefined),
      getAll: async () => ((await t().toArray()) as T[]).map(clean),
      query: async (p) => ((await t().toArray()) as T[]).map(clean).filter(p),
      update: (id, changes) =>
        atomic(async () => {
          const old = await get<T>(table, id);
          const next = schema.parse({ ...old, ...changes, id });
          const status = [(old as Row).status, (next as Row).status];
          if (table === 'debts' && status[0] !== status[1] && status.includes('settled'))
            throw new Error('Debt status follows payments');
          if (
            table === 'planned_expenses' &&
            ((old as Row).status === 'paid' || (next as Row).status === 'paid')
          )
            throw new Error('Use settle or undo');
          const changed = (opts.locked ?? []).filter((f) => (old as Row)[f] !== (next as Row)[f]);
          if (changed.length && (table === 'transactions' || (await usedBy(table, id))))
            throw new Error(`Locked fields: ${changed.join()}`);
          await opts.check?.(next);
          await t().put(opts.toRow ? opts.toRow(next) : next);
        }),
      delete: (id) =>
        atomic(async () => {
          const row = await get<Row>(table, id);
          if (table === 'planned_expenses' && row.status === 'paid')
            throw new Error('Paid expense cannot be deleted');
          if (
            table === 'transactions' &&
            (row.recurring_rule_id ||
              row.debt_id ||
              row.reverses_id ||
              (await db
                .table('operation_logs')
                .filter((l: OperationLog) => l.transaction_id === id)
                .count()) ||
              (await t().where('reverses_id').equals(id).count()))
          )
            throw new Error('Linked transaction cannot be deleted');
          if (await usedBy(table, id)) throw new Error('Record is in use; archive it instead');
          await t().delete(id);
        }),
    };
  }

  const loadRule = async (id: string): Promise<RecurringRule> => {
    const row = await get<RuleRow>('recurring_rules', id);
    const price_versions = (await db
      .table('price_versions')
      .where('recurring_rule_id')
      .equals(id)
      .toArray()) as PriceVersion[];
    const events = (await db
      .table('recurrence_events')
      .where('recurring_rule_id')
      .equals(id)
      .toArray()) as { from: string; to?: string }[];
    return {
      ...row,
      price_versions,
      pauses: events.map(({ from, to }) => (to ? { from, to } : { from })),
    };
  };
  const ruleTxs = async (id: string) =>
    ((await db.table('transactions').toArray()) as Transaction[]).filter(
      (t) => t.recurring_rule_id === id,
    );
  /** المفتاح الأساسي في السجل يرفض تكرار الإرسال. */
  const log = (
    id: string,
    kind: OperationLog['kind'],
    target: string,
    transaction_id: string,
    now: string,
  ) =>
    db.table('operation_logs').add({
      id,
      kind,
      target,
      transaction_id,
      created_at: now,
      undone: false,
    } satisfies OperationLog);
  const addTx = (t: Transaction) => db.table('transactions').add(withKey(t));
  const paymentsOf = async (debtId: string) =>
    (await db.table('debt_payments').where('debt_id').equals(debtId).toArray()) as DebtPayment[];
  const syncDebt = async (debt: Debt) =>
    db.table('debts').update(debt.id, {
      status: debtSummary(debt, await paymentsOf(debt.id)).settled ? 'settled' : 'active',
    });

  const transactions = repo<Transaction>('transactions', transactionSchema, {
    locked: [
      'type',
      'amount',
      'currency',
      'exchange_rate_to_base',
      'account_id',
      'date',
      'recurring_rule_id',
      'recurring_occurrence_date',
      'debt_id',
      'debt_payment_id',
      'reverses_id',
    ],
    check: (t) => checkLinks(t, t.type === 'debt_payment' ? undefined : t.type),
    toRow: withKey,
  });

  return {
    accounts: repo<Account>('accounts', accountSchema, {
      locked: ['currency', 'opening_balance', 'opening_balance_exchange_rate_to_base'],
    }),
    categories: repo<Category>('categories', categorySchema, { locked: ['kind'] }),
    transactions,
    plannedExpenses: repo<PlannedExpense>('planned_expenses', plannedExpenseSchema, {
      check: (p) => checkLinks(p, 'expense'),
    }),
    debts: repo<Debt>('debts', debtSchema, {
      locked: ['currency', 'principal_amount', 'start_date'],
    }),
    settings: repo<Setting>('settings', z.object({ id: z.string().min(1), value: z.string() })),
    /** قراءة فقط: الدفعات والأسعار والسجل لا تُعدّل ولا تُحذف. */
    debtPayments: {
      getAll: () => db.table('debt_payments').toArray() as Promise<DebtPayment[]>,
      getByDebt: paymentsOf,
    },
    operationLogs: {
      getAll: () => db.table('operation_logs').toArray() as Promise<OperationLog[]>,
    },

    recurring: {
      get: loadRule,
      getAll: () =>
        atomic(async () =>
          Promise.all(
            (await db.table('recurring_rules').toCollection().primaryKeys()).map((k) =>
              loadRule(String(k)),
            ),
          ),
        ),
      create: (rule: RecurringRule) =>
        atomic(async () => {
          const { price_versions, pauses, ...row } = recurringRuleSchema.parse(rule);
          await checkLinks(row);
          const { currency } = await get<Account>('accounts', row.account_id);
          if (price_versions.some((v) => v.currency !== currency || v.recurring_rule_id !== row.id))
            throw new Error('Invalid price version');
          if (pauses.length || row.status !== 'active') throw new Error('New rules must be active');
          await db.table('recurring_rules').add(row);
          await db.table('price_versions').bulkAdd(price_versions);
        }),
      delete: (id: string) => repo<RuleRow>('recurring_rules', z.any()).delete(id),
      /** الحقول المسموح تعديلها فقط؛ الجدولة ثابتة بعد الإنشاء. */
      update: (
        id: string,
        changes: Partial<Pick<RecurringRule, 'title' | 'category_id'>>,
        now: string,
      ) =>
        atomic(async () => {
          const row = await get<RuleRow>('recurring_rules', id);
          const { kind } = await get<Category>('categories', row.category_id);
          const next = {
            ...row,
            title: changes.title ?? row.title,
            category_id: changes.category_id ?? row.category_id,
            updated_at: now,
          };
          await checkLinks(next, kind);
          await db.table('recurring_rules').put(next);
        }),
      addPrice: (v: PriceVersion) =>
        atomic(async () => {
          const rule = await loadRule(v.recurring_rule_id);
          if (v.currency !== (await get<Account>('accounts', rule.account_id)).currency)
            throw new Error('Account currency mismatch');
          addPriceVersion(rule, v, await ruleTxs(rule.id));
          await db.table('price_versions').add(v);
        }),
      pause: (id: string, from: string) =>
        atomic(async () => {
          pauseRule(await loadRule(id), from, await ruleTxs(id));
          await db
            .table('recurrence_events')
            .add({ id: `${id}:${from}`, recurring_rule_id: id, from });
          await db.table('recurring_rules').update(id, { status: 'paused' });
        }),
      resume: (id: string, on: string) =>
        atomic(async () => {
          const rule = await loadRule(id);
          resumeRule(rule, on);
          await db
            .table('recurrence_events')
            .where('recurring_rule_id')
            .equals(id)
            .filter((e) => !e.to)
            .modify({ to: on });
          await db.table('recurring_rules').update(id, { status: 'active' });
        }),
      end: (id: string, end_date: string) =>
        atomic(async () => {
          if ((await ruleTxs(id)).some((t) => t.recurring_occurrence_date! > end_date))
            throw new Error('Retroactive end date');
          await get('recurring_rules', id);
          await db.table('recurring_rules').update(id, { status: 'ended', end_date });
        }),
    },

    operations: {
      settle: (
        i: FxInput & {
          opId: string;
          transaction_id: string;
          planned_id: string;
          amount: number;
          date: string;
          now: string;
        },
      ) =>
        atomic(async () => {
          const p = await get<PlannedExpense>('planned_expenses', i.planned_id);
          if (p.status !== 'pending') throw new Error('Already settled or cancelled');
          await transactions.create(
            transactionSchema.parse({
              id: i.transaction_id,
              type: 'expense',
              amount: i.amount,
              currency: p.currency,
              exchange_rate_to_base: i.rate,
              category_id: p.category_id,
              account_id: p.account_id,
              date: i.date,
              payee_or_source: p.title,
              note: p.note ?? '',
              created_at: i.now,
              updated_at: i.now,
            }),
          );
          await db
            .table('planned_expenses')
            .update(p.id, { status: 'paid', linked_transaction_id: i.transaction_id });
          await log(i.opId, 'settlement', p.id, i.transaction_id, i.now);
        }),
      materialize: (
        i: FxInput & {
          opId: string;
          transaction_id: string;
          rule_id: string;
          date: string;
          now: string;
        },
      ) =>
        atomic(async () => {
          const rule = await loadRule(i.rule_id);
          const occurrence = generateOccurrences(rule, i.date, i.date)[0];
          if (!occurrence) throw new Error('No occurrence on this date');
          const { kind } = await get<Category>('categories', rule.category_id);
          const tx = materialize(
            occurrence,
            await ruleTxs(rule.id),
            kind,
            i,
            i.transaction_id,
            i.now,
          );
          await checkLinks(tx, kind);
          await addTx(tx);
          await log(i.opId, 'materialization', rule.id, tx.id, i.now);
        }),
      payDebt: (
        i: FxInput & {
          opId: string;
          id: string;
          transaction_id: string;
          debt_id: string;
          account_id: string;
          amount: number;
          date: string;
          now: string;
          note?: string;
        },
      ) =>
        atomic(async () => {
          const debt = await get<Debt>('debts', i.debt_id);
          const { payment, transaction } = createDebtPayment(debt, await paymentsOf(debt.id), i);
          await checkLinks(transaction);
          await db.table('debt_payments').add(i.note ? { ...payment, note: i.note } : payment);
          await addTx(transaction);
          await syncDebt(debt);
          await log(i.opId, 'debt_payment', debt.id, transaction.id, i.now);
        }),
      /** التراجع يضيف قيوداً عكسية ولا يحذف التاريخ. */
      undo: (
        opId: string,
        ids: { transaction: string; replacement: string; payment: string },
        now: string,
      ) =>
        atomic(async () => {
          const op = await get<OperationLog>('operation_logs', opId);
          if (op.undone) throw new Error('Already undone');
          const tx = await get<Transaction>('transactions', op.transaction_id);
          if (op.kind === 'debt_payment') {
            const payments = await paymentsOf(op.target);
            const payment = payments.find((p) => p.linked_transaction_id === tx.id)!;
            const reversal = reverseDebtPayment(
              payment,
              payments,
              tx,
              { payment: ids.payment, transaction: ids.transaction },
              now,
            );
            await db.table('debt_payments').add(reversal.payment);
            await addTx(reversal.transaction);
            await syncDebt(await get<Debt>('debts', op.target));
          } else {
            const all = (await db.table('transactions').toArray()) as Transaction[];
            const [reversal] = correctTransaction(
              clean(tx),
              all,
              {},
              { reversal: ids.transaction, replacement: ids.replacement },
              now,
            );
            await addTx(reversal);
            if (op.kind === 'settlement')
              await db
                .table('planned_expenses')
                .where('id')
                .equals(op.target)
                .modify((p) => {
                  p.status = 'pending';
                  delete p.linked_transaction_id;
                });
          }
          await db.table('operation_logs').update(opId, { undone: true });
        }),
      /** تصحيح يدوي: قيد عكسي وبديل معاً. */
      correct: (
        id: string,
        changes: Parameters<typeof correctTransaction>[2],
        ids: { reversal: string; replacement: string },
        now: string,
      ) =>
        atomic(async () => {
          const original = await get<Transaction>('transactions', id);
          const all = (await db.table('transactions').toArray()) as Transaction[];
          const pair = correctTransaction(original, all, changes, ids, now);
          await checkLinks(pair[1], pair[1].type);
          await db.table('transactions').bulkAdd(pair);
        }),
    },
  };
}

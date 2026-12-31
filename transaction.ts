import { z } from 'zod';
import { isoDate } from '../../shared/utils/date';
import { currency, id, positive, rate, timestamp } from '../currency/schemas';
export const transactionSchema = z
  .object({
    id,
    type: z.enum(['income', 'expense', 'debt_payment']),
    amount: positive,
    currency,
    exchange_rate_to_base: rate,
    category_id: id.nullable(),
    account_id: id,
    date: isoDate,
    payee_or_source: z.string(),
    note: z.string(),
    recurring_rule_id: id.optional(),
    recurring_occurrence_date: isoDate.optional(),
    debt_id: id.optional(),
    debt_payment_id: id.optional(),
    reverses_id: id.optional(),
    created_at: timestamp,
    updated_at: timestamp,
  })
  .refine((t) => t.type === 'debt_payment' || t.category_id !== null, 'التصنيف مطلوب');
export type Transaction = Readonly<z.infer<typeof transactionSchema>>;

/** أثر المعاملة على الرصيد بوحدات عملتها الصغرى. */
export const signedAmount = (t: Transaction) =>
  (t.type === 'income' ? 1 : -1) * (t.reverses_id ? -1 : 1) * t.amount;

/** التصحيح: قيد عكسي ثم قيد بديل، والأصل لا يُمس. */
export function correctTransaction(
  original: Transaction,
  existing: readonly Transaction[],
  changes: Partial<
    Pick<
      Transaction,
      'amount' | 'exchange_rate_to_base' | 'category_id' | 'date' | 'note' | 'payee_or_source'
    >
  >,
  ids: { reversal: string; replacement: string },
  now: string,
): [Transaction, Transaction] {
  if (original.type === 'debt_payment') throw new Error('Use reverseDebtPayment');
  if (original.reverses_id || existing.some((t) => t.reverses_id === original.id))
    throw new Error('Already reversed');
  const stamp = { created_at: now, updated_at: now };
  return [
    transactionSchema.parse({ ...original, ...stamp, id: ids.reversal, reverses_id: original.id }),
    transactionSchema.parse({ ...original, ...changes, ...stamp, id: ids.replacement }),
  ];
}

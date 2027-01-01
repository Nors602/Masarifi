import { z } from 'zod';
import { isoDate, step } from '../../shared/utils/date';
import { assertRate } from '../currency/fx';
import { currency, id, positive, rate } from '../currency/schemas';
import { transactionSchema, type Transaction } from '../transactions/transaction';

export const debtSchema = z.object({
  id,
  creditor: z.string().trim().min(1),
  principal_amount: positive,
  currency,
  start_date: isoDate,
  due_date: isoDate.optional(),
  installment_amount: positive.optional(),
  installment_frequency: z.enum(['weekly', 'monthly', 'yearly']).optional(),
  first_installment_date: isoDate.optional(),
  status: z.enum(['active', 'settled', 'cancelled']),
  note: z.string().optional(),
});
export const debtPaymentSchema = z.object({
  id,
  debt_id: id,
  amount: positive,
  currency,
  exchange_rate_to_base: rate,
  date: isoDate,
  account_id: id,
  linked_transaction_id: id,
  note: z.string().optional(),
  reverses_id: id.optional(),
});
export type Debt = Readonly<z.infer<typeof debtSchema>>;
export type DebtPayment = Readonly<z.infer<typeof debtPaymentSchema>>;

export function debtSummary(debt: Debt, payments: readonly DebtPayment[], asOf = '9999-12-31') {
  let paid = 0;
  for (const p of payments) {
    if (p.debt_id !== debt.id || p.date > asOf) continue;
    if (p.currency !== debt.currency) throw new Error('Payment currency mismatch');
    paid += p.reverses_id ? -p.amount : p.amount;
  }
  const remaining = debt.principal_amount - paid;
  /** progress بأجزاء من عشرة آلاف (10000 = 100%). */
  const progress = Number((BigInt(paid) * 10000n) / BigInt(debt.principal_amount));
  return { paid, remaining, progress, settled: remaining === 0 };
}
export interface Installment {
  date: string;
  amount: number;
  unpaid: number;
}

/** أول قسط: first_installment_date وإلا بعد فترة من start_date. الأخير يأخذ الباقي، والدفعات تغطي الأقدم أولاً. */
export function installmentSchedule(
  debt: Debt,
  payments: readonly DebtPayment[],
  asOf?: string,
): Installment[] {
  let credit = debtSummary(debt, payments, asOf).paid;
  const f = debt.installment_frequency;
  const plan: { date: string; amount: number }[] = [];
  if (debt.installment_amount && f) {
    const anchor = debt.first_installment_date ?? step(debt.start_date, f, 1);
    let left = debt.principal_amount;
    for (let k = 0; left > 0; k++) {
      if (k >= 5000) throw new Error('Too many installments');
      const amount = Math.min(left, debt.installment_amount);
      plan.push({ date: step(anchor, f, k), amount });
      left -= amount;
    }
  } else if (debt.due_date) plan.push({ date: debt.due_date, amount: debt.principal_amount });
  return plan.map((i) => {
    const used = Math.min(credit, i.amount);
    credit -= used;
    return { ...i, unpaid: i.amount - used };
  });
}
export function createDebtPayment(
  debt: Debt,
  payments: readonly DebtPayment[],
  input: {
    id: string;
    transaction_id: string;
    amount: number;
    date: string;
    account_id: string;
    rate: string;
    base: string;
    now: string;
  },
): { payment: DebtPayment; transaction: Transaction } {
  if (debt.status !== 'active') throw new Error('Debt is not active');
  if (input.date < debt.start_date) throw new Error('Payment before debt start');
  if (input.amount > debtSummary(debt, payments).remaining) throw new Error('Overpayment');
  assertRate(debt.currency, input.base, input.rate);
  const common = {
    amount: input.amount,
    currency: debt.currency,
    exchange_rate_to_base: input.rate,
    date: input.date,
    account_id: input.account_id,
    debt_id: debt.id,
  };
  return {
    payment: debtPaymentSchema.parse({
      ...common,
      id: input.id,
      linked_transaction_id: input.transaction_id,
    }),
    transaction: transactionSchema.parse({
      ...common,
      id: input.transaction_id,
      type: 'debt_payment',
      category_id: null,
      payee_or_source: debt.creditor,
      note: '',
      debt_payment_id: input.id,
      created_at: input.now,
      updated_at: input.now,
    }),
  };
}
export function reverseDebtPayment(
  payment: DebtPayment,
  payments: readonly DebtPayment[],
  transaction: Transaction,
  ids: { payment: string; transaction: string },
  now: string,
) {
  if (payment.reverses_id || payments.some((p) => p.reverses_id === payment.id))
    throw new Error('Already reversed');
  if (transaction.id !== payment.linked_transaction_id) throw new Error('Wrong transaction');
  return {
    payment: debtPaymentSchema.parse({
      ...payment,
      id: ids.payment,
      reverses_id: payment.id,
      linked_transaction_id: ids.transaction,
    }),
    transaction: transactionSchema.parse({
      ...transaction,
      id: ids.transaction,
      reverses_id: transaction.id,
      debt_payment_id: ids.payment,
      created_at: now,
      updated_at: now,
    }),
  };
}

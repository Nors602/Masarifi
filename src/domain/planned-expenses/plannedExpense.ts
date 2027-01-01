import { z } from 'zod';
import { isoDate } from '../../shared/utils/date';
import { currency, id, positive } from '../currency/schemas';
export const plannedExpenseSchema = z.object({
  id,
  title: z.string().trim().min(1),
  amount: positive,
  currency,
  category_id: id,
  account_id: id,
  due_date: isoDate,
  status: z.enum(['pending', 'paid', 'cancelled']),
  linked_transaction_id: id.optional(),
  note: z.string().optional(),
});
export type PlannedExpense = Readonly<z.infer<typeof plannedExpenseSchema>>;

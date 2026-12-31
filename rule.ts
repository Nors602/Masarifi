import { z } from 'zod';
import { isoDate } from '../../shared/utils/date';
import { currency, id, positive, timestamp } from '../currency/schemas';
export const priceVersionSchema = z.object({
  id,
  recurring_rule_id: id,
  amount: positive,
  currency,
  effective_from: isoDate,
  reason: z.string().optional(),
});
/** from مشمول، وto هو يوم الاستئناف (غير مشمول). */
export const pauseSchema = z.object({ from: isoDate, to: isoDate.optional() });
export const recurringRuleSchema = z.object({
  id,
  title: z.string().trim().min(1),
  category_id: id,
  account_id: id,
  frequency: z.enum(['daily', 'weekly', 'monthly', 'yearly']),
  interval: z.number().int().positive(),
  day_of_month: z.number().int().min(1).max(31).optional(),
  start_date: isoDate,
  end_date: isoDate.optional(),
  status: z.enum(['active', 'paused', 'ended']),
  auto_materialize: z.boolean(),
  created_at: timestamp,
  updated_at: timestamp,
  pauses: z.array(pauseSchema),
  price_versions: z.array(priceVersionSchema),
});
export type PriceVersion = Readonly<z.infer<typeof priceVersionSchema>>;
export type RecurringRule = Readonly<z.infer<typeof recurringRuleSchema>>;

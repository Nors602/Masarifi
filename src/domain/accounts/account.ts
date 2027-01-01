import { z } from 'zod';
import { currency, id, minor, rate } from '../currency/schemas';
export const accountSchema = z.object({
  id,
  name: z.string().trim().min(1),
  currency,
  opening_balance: minor,
  opening_balance_exchange_rate_to_base: rate,
  is_archived: z.boolean(),
});
export type Account = Readonly<z.infer<typeof accountSchema>>;

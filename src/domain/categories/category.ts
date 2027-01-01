import { z } from 'zod';
import { id } from '../currency/schemas';
export const categorySchema = z.object({
  id,
  name: z.string().trim().min(1),
  kind: z.enum(['income', 'expense']),
  is_archived: z.boolean(),
});
export type Category = Readonly<z.infer<typeof categorySchema>>;

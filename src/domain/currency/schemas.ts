import { z } from 'zod';
import { DECIMALS } from './money';
export const id = z.string().min(1);
export const currency = z.string().refine((c) => c in DECIMALS, 'عملة غير مدعومة');
export const minor = z.number().int().safe();
export const positive = minor.positive();
export const rate = z
  .string()
  .regex(/^\d+(\.\d+)?$/)
  .refine((r) => /[1-9]/.test(r), 'يجب أن يكون موجباً');
export const timestamp = z.string().datetime();

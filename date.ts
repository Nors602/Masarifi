import { z } from 'zod';
/** تواريخ تقويمية YYYY-MM-DD بحساب UTC، دون أثر للمنطقة الزمنية. */
const fmt = (d: Date) => d.toISOString().slice(0, 10);
const utc = (y: number, m: number, d: number) => {
  const x = new Date(0);
  x.setUTCFullYear(y, m, d);
  return x;
};
const parts = (s: string) => s.split('-').map(Number) as [number, number, number];
export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const [y, m, d] = parts(s);
    return fmt(utc(y, m - 1, d)) === s;
  }, 'تاريخ غير صالح');
export const addDays = (s: string, n: number) => {
  const [y, m, d] = parts(s);
  return fmt(utc(y, m - 1, d + n));
};
/** يقيّد اليوم بنهاية الشهر مع الحفاظ على اليوم المقصود. */
export const addMonths = (s: string, n: number, day = parts(s)[2]) => {
  const [y, m] = parts(s);
  const last = utc(y, m + n, 0).getUTCDate();
  return fmt(utc(y, m - 1 + n, Math.min(day, last)));
};
export const monthEnd = (s: string) => addMonths(s, 0, 31);
export const monthStart = (s: string) => `${s.slice(0, 7)}-01`;
export type Frequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
/** الموعد رقم k (يبدأ من 0) محسوباً دائماً من المرساة، فلا يتراكم الانزياح. */
export const step = (anchor: string, f: Frequency, k: number, day?: number) =>
  f === 'daily'
    ? addDays(anchor, k)
    : f === 'weekly'
      ? addDays(anchor, 7 * k)
      : addMonths(anchor, f === 'monthly' ? k : 12 * k, day);

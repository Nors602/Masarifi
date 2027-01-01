import { toBase } from '../currency/fx';
import { Money } from '../currency/money';
import type { Account } from '../accounts/account';
import type { Category } from '../categories/category';
import type { Transaction } from './transaction';

const HEADER = [
  'التاريخ',
  'النوع',
  'المبلغ',
  'العملة',
  'سعر الصرف',
  'المبلغ بالعملة الأساسية',
  'التصنيف',
  'الحساب',
  'الجهة',
  'ملاحظة',
];
const TYPES = { income: 'دخل', expense: 'مصروف', debt_payment: 'سداد دين' };
/** يمنع جداول البيانات من تنفيذ النص كمعادلة. */
const text = (s: string) => (/^[=+\-@\t\r]/.test(s) ? `'${s}` : s);
const cell = (s: string) => `"${s.replace(/"/g, '""')}"`;
const plain = (m: Money) => m.format().split(' ')[0]!.replace(/,/g, '');

export function toCsv(
  txs: readonly Transaction[],
  accounts: readonly Account[],
  categories: readonly Category[],
  base: string,
) {
  const rows = [...txs]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((t) => {
      const amount = Money.ofMinor((t.reverses_id ? -1 : 1) * t.amount, t.currency);
      return [
        t.date,
        TYPES[t.type],
        plain(amount),
        t.currency,
        t.exchange_rate_to_base,
        plain(toBase(amount, t.exchange_rate_to_base, base)),
        text(categories.find((c) => c.id === t.category_id)?.name ?? ''),
        text(accounts.find((a) => a.id === t.account_id)?.name ?? ''),
        text(t.payee_or_source),
        text(t.note),
      ];
    });
  return '\uFEFF' + [HEADER, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}

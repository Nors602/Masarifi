import { toBase } from '../currency/fx';
import { Money } from '../currency/money';
import type { Transaction } from './transaction';
export interface TxFilter {
  text: string;
  type: string;
  category: string;
  account: string;
  from: string;
  to: string;
  min: string;
  max: string;
  sort: string;
}
export function filterTransactions(txs: readonly Transaction[], f: TxFilter, base: string) {
  const value = (t: Transaction) =>
    toBase(Money.ofMinor(t.amount, t.currency), t.exchange_rate_to_base, base);
  const limit = (s: string) => (/^\d+(\.\d+)?$/.test(s) ? Money.parse(s, base) : null);
  const min = limit(f.min),
    max = limit(f.max),
    q = f.text.trim().toLowerCase();
  return txs
    .filter(
      (t) =>
        (!q || `${t.payee_or_source} ${t.note}`.toLowerCase().includes(q)) &&
        (!f.type || t.type === f.type) &&
        (!f.category || t.category_id === f.category) &&
        (!f.account || t.account_id === f.account) &&
        (!f.from || t.date >= f.from) &&
        (!f.to || t.date <= f.to) &&
        (!min || value(t).compare(min) >= 0) &&
        (!max || value(t).compare(max) <= 0),
    )
    .sort((a, b) =>
      f.sort === 'amount'
        ? value(b).compare(value(a))
        : f.sort === 'oldest'
          ? a.date.localeCompare(b.date)
          : b.date.localeCompare(a.date),
    );
}

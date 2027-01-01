import { Money } from '../currency/money';
import { signedAmount, type Transaction } from '../transactions/transaction';
import type { Account } from './account';
export const accountBalance = (a: Account, txs: readonly Transaction[], asOf: string) =>
  txs
    .filter((t) => t.account_id === a.id && t.date <= asOf)
    .reduce(
      (sum, t) => sum.add(Money.ofMinor(signedAmount(t), t.currency)),
      Money.ofMinor(a.opening_balance, a.currency),
    );

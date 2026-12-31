import { Money, decimalsOf, divRound, parseDecimal } from './money';
export function assertRate(currency: string, base: string, rate: string) {
  const [n, d] = parseDecimal(rate);
  if (n <= 0n) throw new Error('Exchange rate must be positive');
  if (currency === base && n !== d) throw new Error('Base currency rate must be 1');
}
/** rate = وحدات العملة الأساسية مقابل وحدة أجنبية واحدة. */
export function toBase(amount: Money, rate: string, base: string): Money {
  assertRate(amount.currency, base, rate);
  const [n, d] = parseDecimal(rate);
  return Money.ofMinor(
    divRound(
      amount.minor * n * 10n ** BigInt(decimalsOf(base)),
      d * 10n ** BigInt(decimalsOf(amount.currency)),
    ),
    base,
  );
}

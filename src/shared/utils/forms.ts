import { Money } from '../../domain/currency/money';

export function toLatinDigits(value: string) {
  return value.replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 1632));
}

export function amountToMinor(value: string, currency: string) {
  return Money.parse(toLatinDigits(value).replace(/,/g, ''), currency).toMinorNumber();
}

export const DECIMALS: Readonly<Record<string, number>> = {
  SYP: 2,
  USD: 2,
  EUR: 2,
  TRY: 2,
  SAR: 2,
  AED: 2,
  JPY: 0,
  JOD: 3,
  KWD: 3,
};

export function decimalsOf(currency: string): number {
  const d = DECIMALS[currency];
  if (d === undefined) throw new Error(`Unsupported currency: ${currency}`);
  return d;
}
/** عدد عشري نصي إلى كسر صحيح. */
export function parseDecimal(s: string): [bigint, bigint] {
  const m = /^(-?)(\d+)(?:\.(\d+))?$/.exec(s);
  if (!m) throw new Error(`Invalid decimal: ${s}`);
  const frac = m[3] ?? '';
  return [BigInt(`${m[1]}${m[2]}${frac}`), 10n ** BigInt(frac.length)];
}
/** سياسة التقريب الوحيدة: النصف يبتعد عن الصفر. */
export function divRound(n: bigint, d: bigint): bigint {
  if (d === 0n) throw new Error('Division by zero');
  const neg = n < 0n !== d < 0n;
  const a = n < 0n ? -n : n;
  const b = d < 0n ? -d : d;
  const q = a / b + ((a % b) * 2n >= b ? 1n : 0n);
  return neg ? -q : q;
}
export class Money {
  private constructor(
    readonly minor: bigint,
    readonly currency: string,
  ) {
    decimalsOf(currency);
  }
  static ofMinor(minor: number | bigint, currency: string) {
    if (typeof minor === 'number' && !Number.isSafeInteger(minor))
      throw new Error('Minor units must be a safe integer');
    return new Money(BigInt(minor), currency);
  }
  static parse(value: string, currency: string) {
    const [n, d] = parseDecimal(value);
    return new Money(divRound(n * 10n ** BigInt(decimalsOf(currency)), d), currency);
  }
  static zero(currency: string) {
    return new Money(0n, currency);
  }
  private same(o: Money) {
    if (o.currency !== this.currency)
      throw new Error(`Currency mismatch: ${this.currency}/${o.currency}`);
  }
  add(o: Money) {
    this.same(o);
    return new Money(this.minor + o.minor, this.currency);
  }
  subtract(o: Money) {
    this.same(o);
    return new Money(this.minor - o.minor, this.currency);
  }
  multiply(factor: string) {
    const [n, d] = parseDecimal(factor);
    return new Money(divRound(this.minor * n, d), this.currency);
  }
  divide(divisor: string) {
    const [n, d] = parseDecimal(divisor);
    return new Money(divRound(this.minor * d, n), this.currency);
  }
  compare(o: Money): -1 | 0 | 1 {
    this.same(o);
    return this.minor < o.minor ? -1 : this.minor > o.minor ? 1 : 0;
  }
  toMinorNumber() {
    const n = Number(this.minor);
    if (!Number.isSafeInteger(n)) throw new Error('Amount out of safe range');
    return n;
  }
  format() {
    const d = decimalsOf(this.currency);
    const a = (this.minor < 0n ? -this.minor : this.minor).toString().padStart(d + 1, '0');
    const int = a.slice(0, a.length - d).replace(/\B(?=(\d{3})+$)/g, ',');
    return `${this.minor < 0n ? '-' : ''}${int}${d ? `.${a.slice(-d)}` : ''} ${this.currency}`;
  }
}

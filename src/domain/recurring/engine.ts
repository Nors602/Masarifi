import { step } from '../../shared/utils/date';
import { assertRate } from '../currency/fx';
import { transactionSchema, type Transaction } from '../transactions/transaction';
import { priceVersionSchema, type PriceVersion, type RecurringRule } from './rule';

export interface Occurrence {
  id: string;
  rule: RecurringRule;
  date: string;
  price: PriceVersion | null;
}

export function resolvePriceAt(rule: RecurringRule, date: string): PriceVersion | null {
  let best: PriceVersion | null = null;
  for (const v of rule.price_versions)
    if (
      v.recurring_rule_id === rule.id &&
      v.effective_from <= date &&
      (!best || v.effective_from > best.effective_from)
    )
      best = v;
  return best;
}
export function generateOccurrences(rule: RecurringRule, from: string, to: string): Occurrence[] {
  if (!Number.isInteger(rule.interval) || rule.interval < 1) throw new Error('Invalid interval');
  const out: Occurrence[] = [];
  const end = rule.end_date && rule.end_date < to ? rule.end_date : to;
  for (let k = 0; ; k++) {
    const date = step(rule.start_date, rule.frequency, k * rule.interval, rule.day_of_month);
    if (date > end) return out;
    if (date < from || date < rule.start_date) continue;
    if (rule.pauses.some((p) => date >= p.from && (!p.to || date < p.to))) continue;
    out.push({ id: `${rule.id}:${date}`, rule, date, price: resolvePriceAt(rule, date) });
  }
}
const materializedIds = (txs: readonly Transaction[]) =>
  new Set(
    txs
      .filter((t) => t.recurring_rule_id)
      .map((t) => `${t.recurring_rule_id}:${t.recurring_occurrence_date}`),
  );

export function projectRecurring(
  rules: readonly RecurringRule[],
  txs: readonly Transaction[],
  from: string,
  to: string,
): Occurrence[] {
  const done = materializedIds(txs);
  return rules
    .flatMap((r) => generateOccurrences(r, from, to))
    .filter((o) => !done.has(o.id))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
}
export function materialize(
  o: Occurrence,
  txs: readonly Transaction[],
  type: 'income' | 'expense',
  fx: { rate: string; base: string },
  newId: string,
  now: string,
): Transaction {
  if (materializedIds(txs).has(o.id)) throw new Error('Already materialized');
  if (!o.price) throw new Error('Missing price');
  assertRate(o.price.currency, fx.base, fx.rate);
  return transactionSchema.parse({
    id: newId,
    type,
    amount: o.price.amount,
    currency: o.price.currency,
    exchange_rate_to_base: fx.rate,
    category_id: o.rule.category_id,
    account_id: o.rule.account_id,
    date: o.date,
    payee_or_source: o.rule.title,
    note: '',
    recurring_rule_id: o.rule.id,
    recurring_occurrence_date: o.date,
    created_at: now,
    updated_at: now,
  });
}
const lastMaterialized = (rule: RecurringRule, txs: readonly Transaction[]) =>
  txs.reduce(
    (max, t) =>
      t.recurring_rule_id === rule.id && t.recurring_occurrence_date! > max
        ? t.recurring_occurrence_date!
        : max,
    '',
  );

export function addPriceVersion(
  rule: RecurringRule,
  v: PriceVersion,
  txs: readonly Transaction[],
): RecurringRule {
  priceVersionSchema.parse(v);
  if (v.recurring_rule_id !== rule.id) throw new Error('Wrong rule');
  if (rule.price_versions.some((x) => x.effective_from === v.effective_from))
    throw new Error('Price versions are immutable');
  if (v.effective_from <= lastMaterialized(rule, txs)) throw new Error('Retroactive price change');
  return { ...rule, price_versions: [...rule.price_versions, v] };
}
export function pauseRule(
  rule: RecurringRule,
  from: string,
  txs: readonly Transaction[],
): RecurringRule {
  if (rule.status !== 'active') throw new Error('Rule is not active');
  if (from <= lastMaterialized(rule, txs) || rule.pauses.some((p) => !p.to || from < p.to))
    throw new Error('Retroactive or overlapping pause');
  return { ...rule, status: 'paused', pauses: [...rule.pauses, { from }] };
}
export function resumeRule(rule: RecurringRule, on: string): RecurringRule {
  const open = rule.pauses.find((p) => !p.to);
  if (rule.status !== 'paused' || !open || on < open.from) throw new Error('Cannot resume');
  return {
    ...rule,
    status: 'active',
    pauses: rule.pauses.map((p) => (p === open ? { ...p, to: on } : p)),
  };
}

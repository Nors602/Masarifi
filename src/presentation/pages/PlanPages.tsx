import { useState } from 'react';
import { Plus } from 'lucide-react';
import { projectRecurring } from '../../domain/recurring/engine';
import type { RecurringRule } from '../../domain/recurring/rule';
import { Money } from '../../domain/currency/money';
import { repos } from '../../app/providers/data';
import { useAppData } from '../../app/providers/data';
import { Button, Card, EmptyState, Field, MoneyText, PageHeader, SelectField } from '../components/ui';
import { FormModal } from '../components/FormModal';
import { amountToMinor } from '../../shared/utils/forms';

const today = () => new Date().toISOString().slice(0, 10);
const id = () => crypto.randomUUID();

export function UpcomingPage() {
  const { data, reload } = useAppData();
  const [open, setOpen] = useState(false);
  const [settling, setSettling] = useState<(typeof data.planned)[number] | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [dueDate, setDueDate] = useState(today());
  const [settleDate, setSettleDate] = useState(today());
  const [settleAmount, setSettleAmount] = useState('');

  async function create() {
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account) throw new Error('اختر الحساب.');
    await repos.plannedExpenses.create({
      id: id(),
      title,
      amount: amountToMinor(amount, account.currency),
      currency: account.currency,
      category_id: categoryId,
      account_id: accountId,
      due_date: dueDate,
      status: 'pending',
    });
    setOpen(false);
    setTitle('');
    setAmount('');
    await reload();
  }

  async function settle() {
    if (!settling) return;
    const account = data.accounts.find((item) => item.id === settling.account_id);
    if (!account) throw new Error('لم يعد الحساب موجوداً.');
    await repos.operations.settle({
      opId: id(),
      transaction_id: id(),
      planned_id: settling.id,
      amount: amountToMinor(settleAmount, settling.currency),
      date: settleDate,
      now: new Date().toISOString(),
      rate: account.currency === data.base ? '1' : data.rates[account.currency] ?? '',
      base: data.base,
    });
    setSettling(null);
    await reload();
  }

  return <>
    <PageHeader title="المصروفات القادمة" description="خطط للمدفوعات القادمة" actions={
      <Button onClick={() => setOpen(true)}><Plus size={18} />إضافة مصروف قادم</Button>
    } />
    <div className="card-grid">
      {data.planned.filter((item) => item.status === 'pending').map((item) => <Card key={item.id}>
        <div className="row-between"><h2>{item.title}</h2><span className="badge upcoming">قادم</span></div>
        <p>{item.due_date} · <MoneyText>{Money.ofMinor(item.amount, item.currency).format()}</MoneyText></p>
        <Button onClick={() => { setSettling(item); setSettleAmount(Money.ofMinor(item.amount, item.currency).format().split(' ')[0]!.replace(/,/g, '')); setSettleDate(today()); }}>تسديد</Button>
      </Card>)}
    </div>
    {!data.planned.some((item) => item.status === 'pending') && <Card><EmptyState>لا توجد مصروفات قادمة.</EmptyState></Card>}
    {open && <FormModal title="إضافة مصروف قادم" onClose={() => setOpen(false)} onSubmit={create}>
      <Field label="العنوان" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
      <SelectField label="الحساب" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
        <option value="">اختر حساباً</option>{data.accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectField>
      <SelectField label="التصنيف" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
        <option value="">اختر تصنيفاً</option>{data.categories.filter((item) => item.kind === 'expense').map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectField>
      <Field label="المبلغ" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required />
      <Field label="تاريخ الاستحقاق" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} required />
    </FormModal>}
    {settling && <FormModal title={`تسديد · ${settling.title}`} onClose={() => setSettling(null)} onSubmit={settle} submitLabel="حفظ">
      <Field label="المبلغ" value={settleAmount} onChange={(e) => setSettleAmount(e.target.value)} inputMode="decimal" required />
      <Field label="التاريخ" type="date" value={settleDate} onChange={(e) => setSettleDate(e.target.value)} required />
    </FormModal>}
  </>;
}

export function RecurringPage() {
  const { data, reload } = useAppData();
  const [open, setOpen] = useState(false);
  const [priceRule, setPriceRule] = useState<RecurringRule | null>(null);
  const [approval, setApproval] = useState<{ rule: RecurringRule; date: string } | null>(null);
  const [title, setTitle] = useState('');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<RecurringRule['frequency']>('monthly');
  const [startDate, setStartDate] = useState(today());
  const [priceAmount, setPriceAmount] = useState('');
  const [effectiveFrom, setEffectiveFrom] = useState(today());

  const from = today();
  const until = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
  const pending = projectRecurring(data.rules, data.transactions, from, until);

  async function create() {
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account) throw new Error('اختر الحساب.');
    const now = new Date().toISOString();
    const rule: RecurringRule = {
      id: id(),
      title,
      category_id: categoryId,
      account_id: accountId,
      frequency,
      interval: 1,
      start_date: startDate,
      status: 'active',
      auto_materialize: false,
      created_at: now,
      updated_at: now,
      pauses: [],
      price_versions: [{
        id: id(),
        recurring_rule_id: '',
        amount: amountToMinor(amount, account.currency),
        currency: account.currency,
        effective_from: startDate,
      }],
    };
    const validRule = { ...rule, price_versions: rule.price_versions.map((price) => ({ ...price, recurring_rule_id: rule.id })) };
    await repos.recurring.create(validRule);
    setOpen(false);
    setTitle('');
    setAmount('');
    await reload();
  }

  async function materialize() {
    if (!approval) return;
    const account = data.accounts.find((item) => item.id === approval.rule.account_id);
    const category = data.categories.find((item) => item.id === approval.rule.category_id);
    if (!account || !category) throw new Error('تعذّر العثور على الحساب أو التصنيف.');
    await repos.operations.materialize({
      opId: id(),
      transaction_id: id(),
      rule_id: approval.rule.id,
      date: approval.date,
      now: new Date().toISOString(),
      rate: account.currency === data.base ? '1' : data.rates[account.currency] ?? '',
      base: data.base,
    });
    setApproval(null);
    await reload();
  }

  async function addPrice() {
    if (!priceRule) return;
    const account = data.accounts.find((item) => item.id === priceRule.account_id);
    if (!account) throw new Error('لم يعد الحساب موجوداً.');
    await repos.recurring.addPrice({
      id: id(),
      recurring_rule_id: priceRule.id,
      amount: amountToMinor(priceAmount, account.currency),
      currency: account.currency,
      effective_from: effectiveFrom,
    });
    setPriceRule(null);
    setPriceAmount('');
    await reload();
  }

  return <>
    <PageHeader title="المتكررات" description="تابع الدخل والمصروفات الدورية" actions={
      <Button onClick={() => setOpen(true)}><Plus size={18} />إضافة قاعدة متكررة</Button>
    } />
    <h2 className="section-heading">بانتظار الاعتماد ({pending.length})</h2>
    {pending.length ? <div className="card-grid">{pending.map((occurrence) => {
      const category = data.categories.find((item) => item.id === occurrence.rule.category_id);
      return <Card key={occurrence.id}>
        <div className="row-between"><h3>{occurrence.rule.title}</h3><span>{occurrence.date}</span></div>
        <p>{occurrence.price ? Money.ofMinor(occurrence.price.amount, occurrence.price.currency).format() : 'السعر غير محدد'}</p>
        <Button disabled={!occurrence.price} onClick={() => setApproval({ rule: occurrence.rule, date: occurrence.date })}>اعتماد</Button>
        {!category && <p role="alert">التصنيف غير موجود.</p>}
      </Card>;
    })}</div> : <Card><EmptyState>لا توجد معاملات بانتظار الاعتماد.</EmptyState></Card>}
    <h2 className="section-heading">القواعد</h2>
    <div className="card-grid">
      {data.rules.map((rule) => <Card key={rule.id}>
        <div className="row-between"><h2>{rule.title}</h2><span className={`badge ${rule.status}`}>{rule.status === 'active' ? 'نشطة' : rule.status === 'paused' ? 'متوقفة' : 'منتهية'}</span></div>
        <p>{rule.frequency === 'monthly' ? 'شهرياً' : rule.frequency === 'weekly' ? 'أسبوعياً' : rule.frequency === 'yearly' ? 'سنوياً' : 'يومياً'} · تبدأ {rule.start_date}</p>
        <Button variant="secondary" onClick={() => { setPriceRule(rule); setPriceAmount(''); setEffectiveFrom(today()); }}>سعر جديد</Button>
        <details><summary>سجل الأسعار</summary>
          {rule.price_versions.map((price) => <p key={price.id}>{price.effective_from} · {Money.ofMinor(price.amount, price.currency).format()}</p>)}
        </details>
      </Card>)}
    </div>
    {!data.rules.length && <Card><EmptyState>لا توجد معاملات متكررة.</EmptyState></Card>}
    {open && <FormModal title="إضافة قاعدة متكررة" onClose={() => setOpen(false)} onSubmit={create}>
      <Field label="العنوان" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus />
      <SelectField label="الحساب" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
        <option value="">اختر حساباً</option>{data.accounts.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectField>
      <SelectField label="التصنيف" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
        <option value="">اختر تصنيفاً</option>{data.categories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </SelectField>
      <Field label="المبلغ" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required />
      <SelectField label="التكرار" value={frequency} onChange={(e) => setFrequency(e.target.value as RecurringRule['frequency'])}>
        <option value="daily">يومي</option><option value="weekly">أسبوعي</option><option value="monthly">شهري</option><option value="yearly">سنوي</option>
      </SelectField>
      <Field label="تاريخ البداية" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
    </FormModal>}
    {approval && <FormModal title={`اعتماد · ${approval.rule.title}`} onClose={() => setApproval(null)} onSubmit={materialize}>
      <p>سيُسجل المبلغ بتاريخ {approval.date} ضمن الحساب المرتبط.</p>
    </FormModal>}
    {priceRule && <FormModal title={`سعر جديد · ${priceRule.title}`} onClose={() => setPriceRule(null)} onSubmit={addPrice}>
      <Field label="السعر الجديد" value={priceAmount} onChange={(e) => setPriceAmount(e.target.value)} inputMode="decimal" required />
      <Field label="يسري من" type="date" value={effectiveFrom} onChange={(e) => setEffectiveFrom(e.target.value)} required />
    </FormModal>}
  </>;
}

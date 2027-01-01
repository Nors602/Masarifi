import { useState } from 'react';
import { Plus } from 'lucide-react';
import { debtSummary, type Debt } from '../../domain/debts/debt';
import { Money } from '../../domain/currency/money';
import { repos } from '../../app/providers/data';
import { useAppData } from '../../app/providers/data';
import { Button, Card, EmptyState, Field, MoneyText, PageHeader, SelectField } from '../components/ui';
import { FormModal } from '../components/FormModal';
import { amountToMinor } from '../../shared/utils/forms';

const today = () => new Date().toISOString().slice(0, 10);
const id = () => crypto.randomUUID();

export function DebtsPage() {
  const { data, reload } = useAppData();
  const [newDebt, setNewDebt] = useState(false);
  const [paymentDebt, setPaymentDebt] = useState<Debt | null>(null);
  const [creditor, setCreditor] = useState('');
  const [principal, setPrincipal] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(today());

  async function createDebt() {
    const debt: Debt = {
      id: id(),
      creditor,
      principal_amount: amountToMinor(principal, data.base),
      currency: data.base,
      start_date: today(),
      ...(dueDate ? { due_date: dueDate } : {}),
      status: 'active',
    };
    await repos.debts.create(debt);
    setNewDebt(false);
    setCreditor('');
    setPrincipal('');
    setDueDate('');
    await reload();
  }

  async function pay() {
    if (!paymentDebt) return;
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account) throw new Error('اختر الحساب المصدر.');
    if (account.currency !== paymentDebt.currency) throw new Error('يجب أن تطابق عملة الحساب عملة الدين.');
    await repos.operations.payDebt({
      opId: id(),
      id: id(),
      transaction_id: id(),
      debt_id: paymentDebt.id,
      account_id: accountId,
      amount: amountToMinor(amount, paymentDebt.currency),
      date,
      now: new Date().toISOString(),
      rate: paymentDebt.currency === data.base ? '1' : data.rates[paymentDebt.currency] ?? '',
      base: data.base,
    });
    setPaymentDebt(null);
    setAmount('');
    await reload();
  }

  return (
    <>
      <PageHeader title="الديون" description="تابع ما لك وما عليك" actions={
        <Button onClick={() => setNewDebt(true)}><Plus size={18} />إضافة دين</Button>
      } />
      <div className="card-grid">
        {data.debts.map((debt) => {
          const summary = debtSummary(debt, data.payments);
          return <Card key={debt.id}>
            <div className="row-between"><h2>{debt.creditor}</h2><span className={`badge ${debt.status}`}>{debt.status === 'settled' ? 'مسدد بالكامل' : debt.status === 'cancelled' ? 'ملغي' : 'نشط'}</span></div>
            <p>الأصل: <MoneyText>{Money.ofMinor(debt.principal_amount, debt.currency).format()}</MoneyText></p>
            <p>المتبقي: <MoneyText>{Money.ofMinor(summary.remaining, debt.currency).format()}</MoneyText></p>
            {debt.status === 'active' && <Button onClick={() => { setPaymentDebt(debt); setAmount(Money.ofMinor(summary.remaining, debt.currency).format().split(' ')[0]!.replace(/,/g, '')); setDate(today()); setAccountId(''); }}>تسجيل دفعة</Button>}
          </Card>;
        })}
      </div>
      {!data.debts.length && <Card><EmptyState>لا توجد ديون مسجلة.</EmptyState></Card>}
      {newDebt && <FormModal title="إضافة دين" onClose={() => setNewDebt(false)} onSubmit={createDebt}>
        <Field label="الدائن" value={creditor} onChange={(e) => setCreditor(e.target.value)} required autoFocus />
        <Field label="أصل الدين" value={principal} onChange={(e) => setPrincipal(e.target.value)} inputMode="decimal" required />
        <Field label="تاريخ الاستحقاق" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
      </FormModal>}
      {paymentDebt && <FormModal title={`تسجيل دفعة · ${paymentDebt.creditor}`} onClose={() => setPaymentDebt(null)} onSubmit={pay}>
        <Field label="المبلغ" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required />
        <SelectField label="الحساب المصدر" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
          <option value="">اختر حساباً</option>{data.accounts.filter((account) => account.currency === paymentDebt.currency).map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}
        </SelectField>
        <Field label="التاريخ" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </FormModal>}
    </>
  );
}

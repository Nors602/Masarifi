import { useState } from 'react';
import { Plus } from 'lucide-react';
import { accountBalance } from '../../domain/accounts/balance';
import type { Account } from '../../domain/accounts/account';
import type { Category } from '../../domain/categories/category';
import { Money } from '../../domain/currency/money';
import { signedAmount, type Transaction } from '../../domain/transactions/transaction';
import { repos } from '../../app/providers/data';
import { useAppData } from '../../app/providers/data';
import { Button, Card, EmptyState, Field, MoneyText, PageHeader, SelectField } from '../components/ui';
import { FormModal } from '../components/FormModal';
import { amountToMinor } from '../../shared/utils/forms';

const today = () => new Date().toISOString().slice(0, 10);
const id = () => crypto.randomUUID();
const currencies = ['SYP', 'USD', 'EUR', 'TRY', 'SAR', 'AED', 'JPY', 'JOD', 'KWD'];

export function AccountsPage() {
  const { data, reload } = useAppData();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const [name, setName] = useState('');
  const [currency, setCurrency] = useState(data.base);
  const [balance, setBalance] = useState('0');
  const [rate, setRate] = useState('1');

  async function create() {
    const account: Account = {
      id: id(),
      name,
      currency,
      opening_balance: amountToMinor(balance || '0', currency),
      opening_balance_exchange_rate_to_base: currency === data.base ? '1' : rate,
      is_archived: false,
    };
    await repos.accounts.create(account);
    setOpen(false);
    setName('');
    setBalance('0');
    await reload();
  }

  return (
    <>
      <PageHeader title="الحسابات" description="أرصدتك وحساباتك المالية" actions={
        <Button onClick={() => { setError(''); setOpen(true); }}><Plus size={18} />إضافة حساب</Button>
      } />
      {error && <p role="alert">{error}</p>}
      <div className="card-grid">
        {data.accounts.map((account) => {
          const value = accountBalance(account, data.transactions, '9999-12-31');
          return (
            <Card key={account.id}>
              <div className="row-between"><h2>{account.name}</h2><span className="badge">{account.currency}</span></div>
              <MoneyText className="large-amount">{value.format()}</MoneyText>
              <p className="muted">الرصيد الحالي</p>
            </Card>
          );
        })}
      </div>
      {!data.accounts.length && <Card><EmptyState>لا توجد حسابات بعد.</EmptyState></Card>}
      {open && <FormModal title="إضافة حساب" onClose={() => setOpen(false)} onSubmit={create}>
        <Field label="اسم الحساب" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        <SelectField label="العملة" value={currency} onChange={(e) => { setCurrency(e.target.value); setRate(e.target.value === data.base ? '1' : data.rates[e.target.value] ?? '1'); }}>
          {currencies.map((item) => <option key={item}>{item}</option>)}
        </SelectField>
        <Field label="الرصيد الافتتاحي" value={balance} onChange={(e) => setBalance(e.target.value)} inputMode="decimal" />
        {currency !== data.base && <Field label="سعر الصرف للعملة الأساسية" value={rate} onChange={(e) => setRate(e.target.value)} required />}
      </FormModal>}
    </>
  );
}

export function CategoriesPage() {
  const { data, reload } = useAppData();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [kind, setKind] = useState<Category['kind']>('expense');

  async function create() {
    await repos.categories.create({ id: id(), name, kind, is_archived: false });
    setOpen(false);
    setName('');
    await reload();
  }

  return (
    <>
      <PageHeader title="التصنيفات" description="رتّب دخلك ومصروفاتك" actions={
        <Button onClick={() => setOpen(true)}><Plus size={18} />إضافة تصنيف</Button>
      } />
      <div className="card-grid">
        {data.categories.map((category) => <Card key={category.id}>
          <div className="row-between"><h2>{category.name}</h2><span className={`badge ${category.kind}`}>{category.kind === 'income' ? 'دخل' : 'مصروف'}</span></div>
        </Card>)}
      </div>
      {!data.categories.length && <Card><EmptyState>لا توجد تصنيفات بعد.</EmptyState></Card>}
      {open && <FormModal title="إضافة تصنيف" onClose={() => setOpen(false)} onSubmit={create}>
        <Field label="اسم التصنيف" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
        <SelectField label="النوع" value={kind} onChange={(e) => setKind(e.target.value as Category['kind'])}>
          <option value="expense">مصروف</option><option value="income">دخل</option>
        </SelectField>
      </FormModal>}
    </>
  );
}

export function TransactionsPage() {
  const { data, reload } = useAppData();
  const [open, setOpen] = useState(false);
  const [type, setType] = useState<'income' | 'expense'>('expense');
  const [accountId, setAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [source, setSource] = useState('');
  const [note, setNote] = useState('');

  const availableCategories = data.categories.filter((category) => category.kind === type);
  const availableAccounts = data.accounts.filter((account) => !account.is_archived);
  async function create() {
    const account = data.accounts.find((item) => item.id === accountId);
    if (!account) throw new Error('اختر الحساب.');
    const now = new Date().toISOString();
    const transaction: Transaction = {
      id: id(),
      type,
      amount: amountToMinor(amount, account.currency),
      currency: account.currency,
      exchange_rate_to_base: account.currency === data.base ? '1' : data.rates[account.currency] ?? '',
      category_id: categoryId,
      account_id: accountId,
      date,
      payee_or_source: source,
      note,
      created_at: now,
      updated_at: now,
    };
    await repos.transactions.create(transaction);
    setOpen(false);
    setAmount('');
    setSource('');
    setNote('');
    await reload();
  }
  const sorted = [...data.transactions].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <>
      <PageHeader title="المعاملات" description={`${data.transactions.length} معاملات مسجلة`} actions={
        <Button onClick={() => setOpen(true)}><Plus size={18} />إضافة معاملة</Button>
      } />
      {!availableAccounts.length && <p className="notice">أضف حساباً قبل تسجيل المعاملات.</p>}
      <Card>
        {sorted.length ? <div className="table-wrap"><table>
          <thead><tr><th>التاريخ</th><th>الجهة</th><th>التصنيف</th><th>الحساب</th><th>النوع</th><th>المبلغ</th></tr></thead>
          <tbody>{sorted.map((tx) => {
            const account = data.accounts.find((item) => item.id === tx.account_id);
            const category = data.categories.find((item) => item.id === tx.category_id);
            const direction = tx.type === 'income' ? 1 : -1;
            const signed = direction * (tx.reverses_id ? -1 : 1);
            return <tr key={tx.id}>
              <td>{tx.date}</td><td>{tx.payee_or_source || '—'}</td><td>{category?.name ?? (tx.type === 'debt_payment' ? 'سداد دين' : '—')}</td>
              <td>{account?.name ?? '—'}</td><td>{tx.type === 'income' ? 'دخل' : tx.type === 'expense' ? 'مصروف' : 'سداد دين'}</td>
              <td><MoneyText className={signed > 0 ? 'income-text' : 'expense-text'}>{Money.ofMinor(signedAmount(tx), tx.currency).format()}</MoneyText></td>
            </tr>;
          })}</tbody>
        </table></div> : <EmptyState>لا توجد معاملات بعد.</EmptyState>}
      </Card>
      {open && <FormModal title="إضافة معاملة" onClose={() => setOpen(false)} onSubmit={create}>
        <SelectField label="النوع" value={type} onChange={(e) => { const next = e.target.value as 'income' | 'expense'; setType(next); setCategoryId(data.categories.find((c) => c.kind === next)?.id ?? ''); }}>
          <option value="expense">مصروف</option><option value="income">دخل</option>
        </SelectField>
        <SelectField label="الحساب" value={accountId} onChange={(e) => setAccountId(e.target.value)} required>
          <option value="">اختر حساباً</option>{availableAccounts.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.currency}</option>)}
        </SelectField>
        <SelectField label="التصنيف" value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required>
          <option value="">اختر تصنيفاً</option>{availableCategories.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
        </SelectField>
        <Field label="المبلغ" value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" required />
        <Field label="التاريخ" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
        <Field label="الجهة" value={source} onChange={(e) => setSource(e.target.value)} />
        <Field label="ملاحظة" value={note} onChange={(e) => setNote(e.target.value)} />
      </FormModal>}
    </>
  );
}

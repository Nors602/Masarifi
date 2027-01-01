import { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Link } from 'react-router-dom';
import {
  expenseTotalsByCategory,
  monthlySeries,
  reportRange,
  transactionTotals,
  upcomingAlerts,
  type ReportPeriod,
} from '../../domain/dashboard/insights';
import { computeDashboardMetrics, type FinancialState } from '../../domain/dashboard/metrics';
import { Money } from '../../domain/currency/money';
import { signedAmount } from '../../domain/transactions/transaction';
import { useAppData } from '../../app/providers/data';
import { Card, EmptyState, MoneyText, PageHeader, SelectField } from '../components/ui';

const today = () => new Date().toISOString().slice(0, 10);
const periods: { value: ReportPeriod; label: string }[] = [
  { value: 'day', label: 'يومي' },
  { value: 'week', label: 'أسبوعي' },
  { value: 'month', label: 'شهري' },
  { value: 'year', label: 'سنوي' },
];

export function DashboardPage() {
  const { data } = useAppData();
  const [period, setPeriod] = useState<ReportPeriod>('month');
  const date = today();
  const range = reportRange(date, period);
  const state: FinancialState = {
    baseCurrency: data.base,
    currentRates: data.rates,
    accounts: data.accounts,
    categories: data.categories,
    transactions: data.transactions,
    recurringRules: data.rules,
    plannedExpenses: data.planned,
    debts: data.debts,
    debtPayments: data.payments,
  };
  let result: {
    metrics: ReturnType<typeof computeDashboardMetrics> | null;
    totals: ReturnType<typeof transactionTotals> | null;
    alerts: ReturnType<typeof upcomingAlerts>;
    categories: ReturnType<typeof expenseTotalsByCategory>;
    series: ReturnType<typeof monthlySeries>;
    error: string;
  };
  try {
    result = {
      metrics: computeDashboardMetrics(state, date),
      totals: transactionTotals(state, range.from, range.to),
      alerts: upcomingAlerts(state, date, data.alertDays),
      categories: expenseTotalsByCategory(state, range.from, range.to),
      series: monthlySeries(state, date),
      error: '',
    };
  } catch (cause) {
    result = {
      metrics: null,
      totals: null,
      alerts: [],
      categories: [],
      series: [],
      error: cause instanceof Error ? cause.message : 'تعذّر حساب الملخص المالي.',
    };
  }

  const recent = [...data.transactions]
    .sort((a, b) => b.date.localeCompare(a.date) || b.created_at.localeCompare(a.created_at))
    .slice(0, 5);

  return (
    <>
      <PageHeader
        title="الرئيسية"
        description="ملخص وضعك المالي اليوم"
        actions={
          <SelectField
            label="الفترة المالية"
            value={period}
            onChange={(event) => setPeriod(event.target.value as ReportPeriod)}
          >
            {periods.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </SelectField>
        }
      />
      {result.error && <p role="alert" className="notice">تعذّر حساب بعض المؤشرات: {result.error}</p>}
      {result.totals && (
        <div className="stats-grid">
          <Card>
            <p className="muted">الدخل · {periods.find((item) => item.value === period)?.label}</p>
            <MoneyText className="large-amount income-text">{result.totals.income.format()}</MoneyText>
          </Card>
          <Card>
            <p className="muted">المصروفات · {periods.find((item) => item.value === period)?.label}</p>
            <MoneyText className="large-amount expense-text">{result.totals.expense.format()}</MoneyText>
          </Card>
          <Card>
            <p className="muted">صافي التدفق النقدي</p>
            <MoneyText className="large-amount">{result.totals.net.format()}</MoneyText>
          </Card>
          {result.metrics && <>
            <Card><p className="muted">الرصيد الحالي</p><MoneyText className="large-amount">{result.metrics.actualBalance.format()}</MoneyText></Card>
            <Card><p className="muted">الرصيد المتوقع نهاية الشهر</p><MoneyText className="large-amount">{result.metrics.projectedEndOfMonth.format()}</MoneyText></Card>
            <Card><p className="muted">الديون المتبقية</p><MoneyText className="large-amount">{result.metrics.remainingDebt.format()}</MoneyText></Card>
            <Card><p className="muted">مصروفات مخططة هذا الشهر</p><MoneyText>{result.metrics.pendingPlannedThisMonth.add(result.metrics.pendingRecurringThisMonth).format()}</MoneyText></Card>
          </>}
        </div>
      )}
      <div className="dashboard-columns">
        <Card>
          <h2>مصروفات حسب التصنيف</h2>
          <p className="muted">{range.from} — {range.to}</p>
          {result.categories.length ? <ul className="list">
            {result.categories.map((item) => <li key={item.name}><strong>{item.name}</strong><MoneyText>{item.amount.format()}</MoneyText></li>)}
          </ul> : <EmptyState>لا توجد مصروفات مسجلة في هذه الفترة.</EmptyState>}
        </Card>
        <Card>
          <h2>القادمة</h2>
          {result.alerts.length ? <ul className="list">
            {result.alerts.slice(0, 8).map((alert) => <li key={alert.key}>
              <div><strong>{alert.title}</strong><small>{alert.date} · {alert.level === 'overdue' ? 'متأخر' : alert.level === 'soon' ? 'قريب' : 'قادم'}</small></div>
              <MoneyText>{Money.ofMinor(alert.amount, alert.currency).format()}</MoneyText>
            </li>)}
          </ul> : <EmptyState>لا توجد استحقاقات قريبة.</EmptyState>}
        </Card>
      </div>
      <div className="dashboard-columns">
        <Card>
          <h2>الدخل والمصروفات خلال الأشهر الستة الماضية</h2>
          <p className="muted">القيم بعملة {data.base}</p>
          <div className="chart-wrap" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={result.series}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(value, name) => [`${Number(value).toLocaleString()} ${data.base}`, name]} />
                <Legend />
                <Bar dataKey="income" name="الدخل" fill="var(--semantic-income)" />
                <Bar dataKey="expense" name="المصروفات" fill="var(--semantic-expense)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <table className="visually-hidden">
            <caption>بيانات الدخل والمصروفات الشهرية بعملة {data.base}</caption>
            <thead><tr><th>الشهر</th><th>الدخل</th><th>المصروفات</th></tr></thead>
            <tbody>{result.series.map((item) => <tr key={item.month}><th>{item.month}</th><td>{item.income}</td><td>{item.expense}</td></tr>)}</tbody>
          </table>
        </Card>
        <Card>
          <h2>تطور الرصيد</h2>
          <p className="muted">القيم بعملة {data.base}</p>
          <div className="chart-wrap" aria-hidden="true">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={result.series}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="month" />
                <YAxis />
                <Tooltip formatter={(value) => [`${Number(value).toLocaleString()} ${data.base}`, `الرصيد (${data.base})`]} />
                <Line type="monotone" dataKey="balance" name={`الرصيد (${data.base})`} stroke="var(--accent-primary)" />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <table className="visually-hidden">
            <caption>الرصيد الشهري بعملة {data.base}</caption>
            <thead><tr><th>الشهر</th><th>الرصيد</th></tr></thead>
            <tbody>{result.series.map((item) => <tr key={item.month}><th>{item.month}</th><td>{item.balance}</td></tr>)}</tbody>
          </table>
        </Card>
      </div>
      <Card className="recent-card">
        <div className="row-between">
          <h2>أحدث المعاملات</h2>
          <Link to="/transactions">عرض الكل</Link>
        </div>
        {recent.length ? <ul className="list">
          {recent.map((transaction) => {
            const category = data.categories.find((item) => item.id === transaction.category_id);
            const signed = signedAmount(transaction);
            return <li key={transaction.id}>
              <div>
                <strong>{transaction.payee_or_source || category?.name || 'معاملة'}</strong>
                <small>{transaction.date} · {transaction.type === 'income' ? 'دخل' : transaction.type === 'expense' ? 'مصروف' : 'سداد دين'}</small>
              </div>
              <MoneyText className={signed > 0 ? 'income-text' : 'expense-text'}>
                {Money.ofMinor(signed, transaction.currency).format()}
              </MoneyText>
            </li>;
          })}
        </ul> : <EmptyState>لا توجد معاملات مسجلة بعد.</EmptyState>}
      </Card>
      {!data.accounts.length && <Card><EmptyState>سيظهر هنا ملخص أموالك بعد إضافة حساباتك.</EmptyState></Card>}
    </>
  );
}

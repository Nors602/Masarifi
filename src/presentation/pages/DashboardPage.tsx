import { computeDashboardMetrics, type FinancialState } from '../../domain/dashboard/metrics';
import { expenseByCategory, upcomingAlerts } from '../../domain/dashboard/insights';
import { Money } from '../../domain/currency/money';
import { useAppData } from '../../app/providers/data';
import { Card, EmptyState, MoneyText, PageHeader } from '../components/ui';

const today = () => new Date().toISOString().slice(0, 10);

export function DashboardPage() {
  const { data } = useAppData();
  const date = today();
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
    alerts: ReturnType<typeof upcomingAlerts>;
    categories: ReturnType<typeof expenseByCategory>;
    error: string;
  };
  try {
    result = {
      metrics: computeDashboardMetrics(state, date),
      alerts: upcomingAlerts(state, date, data.alertDays),
      categories: expenseByCategory(state, date),
      error: '',
    };
  } catch (cause) {
    result = {
      metrics: null,
      alerts: [],
      categories: [],
      error: cause instanceof Error ? cause.message : 'تعذّر حساب الملخص المالي.',
    };
  }

  return (
    <>
      <PageHeader title="الرئيسية" description="ملخص وضعك المالي اليوم" />
      {result.error && <p role="alert" className="notice">تعذّر حساب بعض المؤشرات: {result.error}</p>}
      {result.metrics && <div className="stats-grid">
        <Card><p className="muted">الرصيد الحالي</p><MoneyText className="large-amount">{result.metrics.actualBalance.format()}</MoneyText></Card>
        <Card><p className="muted">الرصيد المتوقع نهاية الشهر</p><MoneyText className="large-amount">{result.metrics.projectedEndOfMonth.format()}</MoneyText></Card>
        <Card><p className="muted">الديون المتبقية</p><MoneyText className="large-amount">{result.metrics.remainingDebt.format()}</MoneyText></Card>
        <Card><p className="muted">مصروفات مخططة هذا الشهر</p><MoneyText>{result.metrics.pendingPlannedThisMonth.add(result.metrics.pendingRecurringThisMonth).format()}</MoneyText></Card>
      </div>}
      <div className="dashboard-columns">
        <Card>
          <h2>القادمة</h2>
          {result.alerts.length ? <ul className="list">
            {result.alerts.slice(0, 8).map((alert) => <li key={alert.key}>
              <div><strong>{alert.title}</strong><small>{alert.date} · {alert.level === 'overdue' ? 'متأخر' : alert.level === 'soon' ? 'قريب' : 'قادم'}</small></div>
              <MoneyText>{Money.ofMinor(alert.amount, alert.currency).format()}</MoneyText>
            </li>)}
          </ul> : <EmptyState>لا توجد استحقاقات قريبة.</EmptyState>}
        </Card>
        <Card>
          <h2>مصروفات حسب التصنيف هذا الشهر</h2>
          {result.categories.length ? <ul className="list">
            {result.categories.map((item) => <li key={item.name}><strong>{item.name}</strong><MoneyText>{Money.parse(String(item.value), data.base).format()}</MoneyText></li>)}
          </ul> : <EmptyState>لا توجد مصروفات مسجلة هذا الشهر.</EmptyState>}
        </Card>
      </div>
      {!data.accounts.length && <Card><EmptyState>سيظهر هنا ملخص أموالك بعد إضافة حساباتك.</EmptyState></Card>}
    </>
  );
}

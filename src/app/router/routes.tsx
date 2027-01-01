import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppLayout } from '../layouts/AppLayout';
import { DashboardPage } from '../../presentation/pages/DashboardPage';
import { AccountsPage, CategoriesPage, TransactionsPage } from '../../presentation/pages/DataPages';
import { DebtsPage } from '../../presentation/pages/DebtsPage';
import { RecurringPage, UpcomingPage } from '../../presentation/pages/PlanPages';
import { SettingsPage } from '../../presentation/pages/SettingsPage';

const configuredBase = import.meta.env.BASE_URL.replace(/\/$/, '');
const basename =
  window.location.pathname === configuredBase ||
  window.location.pathname.startsWith(`${configuredBase}/`)
    ? configuredBase
    : '/';

export function AppRoutes() {
  return (
    <BrowserRouter basename={basename}>
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<DashboardPage />} />
          <Route path="transactions" element={<TransactionsPage />} />
          <Route path="upcoming" element={<UpcomingPage />} />
          <Route path="recurring" element={<RecurringPage />} />
          <Route path="debts" element={<DebtsPage />} />
          <Route path="accounts" element={<AccountsPage />} />
          <Route path="categories" element={<CategoriesPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<DashboardPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}

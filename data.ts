import { useCallback, useEffect, useState } from 'react';
import {
  addSeed,
  exportBackup,
  importBackup,
  parseBackup,
  removeSeed,
} from '../../infrastructure/backup/backup';
import { createDb } from '../../infrastructure/database/db';
import { createRepositories } from '../../infrastructure/repositories/repositories';

const db = createDb();
export const repos = createRepositories(db);
export const backup = {
  export: () => exportBackup(db, new Date().toISOString()),
  parse: parseBackup,
  import: (tables: ReturnType<typeof parseBackup>) => importBackup(db, tables),
  addSeed: (today: string) => addSeed(db, today),
  removeSeed: () => removeSeed(db),
  schemaVersion: () => db.verno,
};
async function load() {
  const [accounts, categories, transactions, settings, planned, rules, debts, payments, logs] =
    await Promise.all([
      repos.accounts.getAll(),
      repos.categories.getAll(),
      repos.transactions.getAll(),
      repos.settings.getAll(),
      repos.plannedExpenses.getAll(),
      repos.recurring.getAll(),
      repos.debts.getAll(),
      repos.debtPayments.getAll(),
      repos.operationLogs.getAll(),
    ]);
  const setting = (id: string) => settings.find((s) => s.id === id)?.value;
  const rates = Object.fromEntries(
    settings.filter((s) => s.id.startsWith('rate:')).map((s) => [s.id.slice(5), s.value]),
  );
  return {
    accounts,
    categories,
    transactions,
    planned,
    rules,
    debts,
    payments,
    logs,
    rates,
    base: setting('baseCurrency') ?? 'SYP',
    alertDays: Number(setting('alertDays') ?? 7),
  };
}
export async function saveSetting(id: string, value: string) {
  if (await repos.settings.getById(id)) await repos.settings.update(id, { value });
  else await repos.settings.create({ id, value });
}
export type Data = Awaited<ReturnType<typeof load>>;
export function useData() {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const reload = useCallback(
    () => load().then(setData, () => setError('تعذّر فتح قاعدة البيانات. أعد تحميل الصفحة.')),
    [],
  );
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, reload };
}

// @vitest-environment node
import 'fake-indexeddb/auto';
import { expect, test } from 'vitest';
import { toCsv } from '../../src/domain/transactions/csv';
import {
  addSeed,
  exportBackup,
  importBackup,
  parseBackup,
  removeSeed,
} from '../../src/infrastructure/backup/backup';
import { createDb } from '../../src/infrastructure/database/db';

const now = '2027-01-01T00:00:00Z';
test('round-trip, validation, rollback, seed, CSV', async () => {
  const db = createDb('backup');
  await addSeed(db, '2027-01-01');
  const json = await exportBackup(db, now);
  const tables = parseBackup(json);
  await importBackup(db, tables);
  expect(await exportBackup(db, now)).toBe(json);

  const broken = (change: (f: ReturnType<typeof JSON.parse>) => void) => {
    const f = JSON.parse(json);
    change(f);
    return JSON.stringify(f);
  };
  expect(() => parseBackup('{')).toThrow();
  expect(() => parseBackup(broken((f) => (f.schemaVersion = 9)))).toThrow('Unsupported');
  expect(() => parseBackup(broken((f) => f.data.accounts.push(f.data.accounts[0])))).toThrow(
    'duplicate',
  );
  expect(() => parseBackup(broken((f) => (f.data.accounts = [])))).toThrow('missing reference');

  await expect(
    importBackup(db, { ...tables, accounts: [tables.accounts[0]!, tables.accounts[0]!] }),
  ).rejects.toThrow();
  expect(await exportBackup(db, now)).toBe(json);

  const t = { ...tables.transactions[0]!, payee_or_source: '=SUM(A1)', note: 'قال "نعم"، ثم' };
  const csv = toCsv([t], tables.accounts, tables.categories, 'SYP');
  expect(csv.startsWith('\uFEFF"التاريخ"')).toBe(true);
  expect(csv).toContain(`"'=SUM(A1)","قال ""نعم""، ثم"`);

  await db.table('accounts').add({ ...tables.accounts[0]!, id: 'real' });
  await removeSeed(db);
  expect(await db.table('accounts').toCollection().primaryKeys()).toEqual(['real']);
});

import { expect, test } from '@playwright/test';

test('account, category, expense persist after reload', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  const save = async () => {
    await dialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(dialog).toBeHidden();
  };
  await page.goto('/accounts');
  await page.getByRole('button', { name: 'إضافة حساب' }).click();
  await dialog.getByLabel('اسم الحساب').fill('نقد');
  await dialog.getByLabel('الرصيد الافتتاحي').fill('1000');
  await save();
  await page.goto('/categories');
  await page.getByRole('button', { name: 'إضافة تصنيف' }).click();
  await dialog.getByLabel('اسم التصنيف').fill('طعام');
  await dialog.getByLabel('النوع').selectOption('expense');
  await save();
  await page.goto('/transactions');
  await page.getByRole('button', { name: 'إضافة معاملة' }).click();
  await dialog.getByLabel('الحساب').selectOption({ index: 1 });
  await dialog.getByLabel('التصنيف').selectOption({ index: 1 });
  await dialog.getByLabel('المبلغ').fill('٢٥٠');
  await save();
  await expect(page.getByText('250.00 SYP').first()).toBeVisible();
  await page.goto('/accounts');
  await page.reload();
  await expect(page.getByText('750.00 SYP')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('750.00 SYP').first()).toBeVisible();
  await expect(page.getByText('250.00 SYP').first()).toBeVisible();
});

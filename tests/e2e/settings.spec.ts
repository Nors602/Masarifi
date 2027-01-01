import { expect, test } from '@playwright/test';

test('export, import and theme persist', async ({ page }) => {
  await page.goto('/settings');
  await page.getByRole('button', { name: 'إضافة', exact: true }).click();
  await expect(page.getByText('أضيفت بيانات تجريبية.')).toBeVisible();
  const [json] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير JSON' }).click(),
  ]);
  const file = await json.path();
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'تصدير CSV' }).click(),
  ]);
  expect(csv.suggestedFilename()).toMatch(/\.csv$/);
  await page.getByRole('button', { name: 'حذف التجريبي فقط' }).click();
  await expect(page.getByText('حذفت البيانات التجريبية.')).toBeVisible();
  await page.getByLabel('استيراد نسخة JSON').setInputFiles(file);
  await page.getByRole('dialog').getByRole('button', { name: 'استيراد' }).click();
  await expect(page.getByText('تم الاستيراد.')).toBeVisible();
  await page.getByRole('button', { name: /الوضع/ }).click();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByText(/معاملات 2/)).toBeVisible();
});

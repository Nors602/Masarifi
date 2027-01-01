import { expect, test } from '@playwright/test';

test('partial then full debt payment updates dashboard', async ({ page }) => {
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
  await page.goto('/debts');
  await page.getByRole('button', { name: 'إضافة دين' }).click();
  await dialog.getByLabel('الدائن').fill('أحمد');
  await dialog.getByLabel('أصل الدين').fill('300');
  await save();
  for (const amount of ['100', '200']) {
    await page.getByRole('button', { name: 'تسجيل دفعة' }).click();
    await dialog.getByLabel(/المبلغ/).fill(amount);
    await dialog.getByLabel(/الحساب المصدر/).selectOption({ index: 1 });
    await save();
  }
  await expect(page.getByText('مسدد بالكامل')).toBeVisible();
  await page.goto('/');
  await expect(page.getByText('700.00 SYP').first()).toBeVisible();
});

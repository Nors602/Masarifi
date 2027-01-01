import { expect, test } from '@playwright/test';

test('settle planned expense and materialize recurring', async ({ page }) => {
  const dialog = page.getByRole('dialog');
  const save = async () => {
    await dialog.getByRole('button', { name: 'حفظ' }).click();
    await expect(dialog).toBeHidden();
  };
  const add = async (path: string, button: string) => {
    await page.goto(path);
    await page.getByRole('button', { name: button }).click();
  };
  const pick = async (label: string) => dialog.getByLabel(label).selectOption({ index: 1 });
  await add('/accounts', 'إضافة حساب');
  await dialog.getByLabel('اسم الحساب').fill('نقد');
  await save();
  await add('/categories', 'إضافة تصنيف');
  await dialog.getByLabel('اسم التصنيف').fill('فواتير');
  await dialog.getByLabel('النوع').selectOption('expense');
  await save();
  await add('/upcoming', 'إضافة مصروف قادم');
  await dialog.getByLabel('العنوان').fill('كهرباء');
  await pick('الحساب');
  await pick('التصنيف');
  await dialog.getByLabel('المبلغ').fill('100');
  await save();
  await page.getByRole('button', { name: 'تسديد' }).click();
  await save();
  await add('/recurring', 'إضافة قاعدة متكررة');
  await dialog.getByLabel('العنوان').fill('إنترنت');
  await pick('الحساب');
  await pick('التصنيف');
  await dialog.getByLabel('المبلغ').fill('50');
  await save();
  await page.getByRole('button', { name: 'اعتماد' }).click();
  await save();
  await expect(page.getByText('بانتظار الاعتماد (0)')).toBeVisible();
  await page.getByRole('button', { name: 'سعر جديد' }).click();
  await dialog.getByLabel(/السعر الجديد/).fill('60');
  await dialog.getByLabel('يسري من').fill('2099-01-01');
  await save();
  await page.getByText('سجل الأسعار').click();
  await expect(page.getByText('60.00 SYP')).toBeVisible();
  await page.goto('/accounts');
  await page.reload();
  await expect(page.getByText('-150.00 SYP')).toBeVisible();
});

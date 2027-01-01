import { expect, test } from '@playwright/test';

test('dashboard reports financial totals for the selected period', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'الدخل والمصروفات خلال الأشهر الستة الماضية' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'أحدث المعاملات' })).toBeVisible();
  await expect(page.getByText('لا توجد معاملات مسجلة بعد.')).toBeVisible();

  const period = page.getByRole('combobox', { name: 'الفترة المالية' });
  await period.selectOption('week');
  await expect(page.getByText('الدخل · أسبوعي')).toBeVisible();
  await expect(page.getByText('المصروفات · أسبوعي')).toBeVisible();
});

test('dashboard charts fit a narrow RTL viewport', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'تطور الرصيد' })).toBeVisible();
  expect(await page.locator('body').evaluate((body) => body.scrollWidth <= window.innerWidth)).toBe(true);
});

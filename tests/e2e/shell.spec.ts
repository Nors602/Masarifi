import { expect, test } from '@playwright/test';

test('desktop: sidebar on the right, navigation, theme', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
  const box = await page.locator('aside').boundingBox();
  expect(box!.x).toBeGreaterThan(600);
  await page.getByRole('link', { name: 'الحسابات' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الحسابات');
  await page.getByRole('button', { name: /الوضع/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
});
test('mobile: more menu', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 740 });
  await page.goto('/');
  await page.getByRole('button', { name: 'المزيد' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'الديون' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('الديون');
});

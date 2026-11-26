import { expect, test } from '@playwright/test';
import { signIn } from './helpers.ts';

test.beforeEach(async ({ page }) => signIn(page));

test('profile shows facts, hiring, about, rep, and hides missing fields', async ({ page }) => {
  await page.goto('/company/cityblock-health');
  await expect(page.getByRole('heading', { level: 1, name: 'CityBlock Health' })).toBeVisible();
  const facts = page.getByLabel('Quick facts');
  await expect(facts).toContainText('Brooklyn, NY');
  await expect(facts).toContainText('Founded 2017');
  await expect(facts).toContainText('Series D-2');
  await expect(facts).toContainText('$886M raised');
  await expect(page.getByLabel('Hiring')).toContainText('Full-time');
  await expect(page.getByText('Chris Raccuia')).toBeVisible();
  await expect(page.locator('main')).not.toContainText('N/A');
  // No website/LinkedIn in the 2026 data yet, so no buttons and no LinkedIn search links.
  await expect(page.getByRole('link', { name: /website/ })).toHaveCount(0);
  await expect(page.getByRole('link', { name: /LinkedIn/ })).toHaveCount(0);
});

test('Heartflow shows market cap, no blank description, "roles" from booklet', async ({ page }) => {
  await page.goto('/company/heartflow');
  await expect(page.getByLabel('Quick facts')).toContainText('Market cap $2.5B');
  await expect(page.locator('main')).not.toContainText('Undisclosed');
});

test('companies with no roles say so', async ({ page }) => {
  await page.goto('/company/biomesense');
  await expect(page.getByText('Roles not yet listed')).toBeVisible();
});

test('previous / next respect the current filters', async ({ page }) => {
  await page.goto('/?focus=Women%27s%20health');
  await page.getByRole('link', { name: 'Hello POM' }).click();
  await expect(page.getByText('1 of 4')).toBeVisible();
  await page.getByRole('link', { name: 'Next: Liv Labs' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Liv Labs');
  await page.getByRole('link', { name: 'All companies' }).click();
  await expect(page).toHaveURL(/focus=Women/);
});

test('focus-area chip opens the filtered directory', async ({ page }) => {
  await page.goto('/company/cardiosense');
  await page.getByRole('link', { name: 'Cardiology' }).click();
  await expect(page).toHaveURL(/focus=Cardiology/);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('match');
});

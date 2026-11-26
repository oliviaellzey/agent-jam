import { expect, test } from '@playwright/test';
import { KELLOGG, signIn } from './helpers.ts';

test('signed-out visitors see only the login page', async ({ page }) => {
  await page.goto('/company/cardiosense');
  await expect(page.getByText('Kellogg students only')).toBeVisible();
  await expect(page.getByText('Friday, January 22, 2027')).toBeVisible();
  await expect(page.getByText(/stores only your email/)).toBeVisible();
  await expect(page.getByText('Cardiosense')).toHaveCount(0);
});

test('non-Kellogg emails are rejected with a clear message', async ({ page }) => {
  await page.goto('/');
  for (const email of ['someone@gmail.com', 'x@northwestern.edu', 'x@kellogg.northwestern.edu.evil.com']) {
    await page.getByLabel('Kellogg email').fill(email);
    await page.getByRole('button', { name: 'Email me a sign-in code' }).click();
    await expect(page.getByRole('alert')).toContainText('This guide is for Kellogg students');
    await expect(page.getByLabel('Sign-in code')).toHaveCount(0);
  }
});

test('wrong code is rejected; right code signs in; session persists; sign out works', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Kellogg email').fill(KELLOGG);
  await page.getByRole('button', { name: 'Email me a sign-in code' }).click();
  await page.getByLabel('Sign-in code').fill('000000');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('didn’t work');

  await signIn(page);
  await page.reload();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('33 companies');

  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByText('Kellogg students only')).toBeVisible();
});

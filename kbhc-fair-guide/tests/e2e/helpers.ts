import { expect, type Page } from '@playwright/test';

export const KELLOGG = 'student@kellogg.northwestern.edu';

export async function signIn(page: Page, email = KELLOGG) {
  await page.goto('/');
  await page.getByLabel('Kellogg email').fill(email);
  await page.getByRole('button', { name: 'Email me a sign-in code' }).click();
  await page.getByLabel('Sign-in code').fill('123456');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('33 companies are waiting to meet you');
}

export const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1000) < 768;

export const cards = (page: Page) => page.getByRole('list', { name: 'Companies' }).locator('article');

import { expect, test } from '@playwright/test';
import { cards, isPhone, signIn } from './helpers.ts';

test.beforeEach(async ({ page }) => signIn(page));

test('all 33 companies show with name, HQ, stage, booth and star', async ({ page }) => {
  await expect(cards(page)).toHaveCount(33);
  const first = cards(page).first();
  await expect(first).toContainText('Articulate Labs');
  await expect(first).toContainText('Chicago, IL');
  await expect(first).toContainText('Seed · $5.8M');
  await expect(first).toContainText('Booth 1');
  await expect(first.getByRole('button', { name: 'Star Articulate Labs' })).toBeVisible();
});

test('no horizontal scrolling on any page', async ({ page }) => {
  for (const path of ['/', '/company/cityblock-health', '/map', '/my-list', '/guide']) {
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, path).toBeLessThanOrEqual(0);
  }
});

test('filter by role: live count, chip, URL state, back button, clear all', async ({ page }) => {
  if (isPhone(page)) {
    await page.getByRole('button', { name: /^Filters/ }).click();
    const sheet = page.getByRole('dialog');
    await sheet.getByRole('button', { name: 'Roles hiring' }).click();
    await sheet.getByLabel('Summer internship').check();
    await expect(sheet.getByRole('button', { name: 'Show 21 companies' })).toBeVisible();
    await sheet.getByRole('button', { name: 'Show 21 companies' }).click();
  } else {
    await page.getByRole('complementary', { name: 'Filters' }).getByLabel('Summer internship').check();
  }
  await expect(cards(page)).toHaveCount(21);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('21 companies match');
  await expect(page).toHaveURL(/role=summer/);
  await expect(page.getByRole('button', { name: 'Remove filter: Summer internship' })).toBeVisible();

  await page.goBack();
  await expect(cards(page)).toHaveCount(33);
  await page.goForward();
  await expect(cards(page)).toHaveCount(21);
  await page.getByRole('button', { name: 'Clear all' }).click();
  await expect(cards(page)).toHaveCount(33);
});

test('filters combine: AND across groups, OR within a group', async ({ page }) => {
  const count = async (url: string) => {
    await page.goto(url);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('match');
    return cards(page).count();
  };
  const both = await count('/?role=summer|full_time&loc=chicago-area');
  const either = await count('/?role=summer|full_time');
  const summer = await count('/?role=summer');
  expect(both).toBeGreaterThan(0);
  expect(either).toBeGreaterThan(both); // AND across groups narrows
  expect(either).toBeGreaterThan(summer); // OR within a group widens
});

test('zero results shows a friendly message and undoes the last filter', async ({ page }) => {
  await page.goto('/?loc=st-ut&stage=Seed');
  await expect(page.getByText('No matches yet. Try loosening a filter.')).toBeVisible();
  await page.getByRole('button', { name: 'Undo last filter' }).click();
  await expect(cards(page).first()).toBeVisible();
});

test('search names and keywords; sort by booth and funding', async ({ page }) => {
  await page.getByLabel('Search companies').fill('hydrocephalus');
  await expect(cards(page)).toHaveCount(1);
  await expect(cards(page).first()).toContainText('MadSci');
  await expect(page).toHaveURL(/q=hydrocephalus/);
  await page.getByLabel('Search companies').fill('');
  await page.getByLabel('Sort companies').selectOption('funding');
  await expect(cards(page).first()).toContainText('CityBlock Health');
  await page.getByLabel('Sort companies').selectOption('booth');
  await expect(cards(page).first()).toContainText('Booth 1');
});

test('surprise me opens a company that matches the filters', async ({ page }) => {
  await page.goto('/?focus=Women%27s%20health');
  await page.getByRole('button', { name: /Surprise me/ }).click();
  await expect(page).toHaveURL(/\/company\/(hello-pom|liv-labs|oula-health|partum-health)/);
});

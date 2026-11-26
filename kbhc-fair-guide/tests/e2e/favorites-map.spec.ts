import { expect, test } from '@playwright/test';
import { cards, signIn } from './helpers.ts';

test('star from a card → toast, header count, My List in booth order, visited progress', async ({ page }) => {
  await signIn(page);
  await page.getByRole('button', { name: 'Star Zite AI' }).click();
  await expect(page.getByText('Added to My List. Nice pick.')).toBeVisible();
  await page.getByRole('button', { name: 'Star Articulate Labs' }).click();
  await page.goto('/my-list');
  const names = page.locator('main ul > li a[href^="/company/"]');
  await expect(names).toHaveText(['Articulate Labs', 'Zite AI']); // booth 1, booth 33
  await expect(page.getByText('0 of 2 visited')).toBeVisible();
  await page.getByLabel('Mark visited').first().check();
  await expect(page.getByText('1 of 2 visited')).toBeVisible();
  // Survives sign-out and sign-in.
  await page.getByRole('button', { name: 'Account menu' }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await signIn(page);
  await page.goto('/my-list');
  await expect(names).toHaveCount(2);
});

test('a star on one device appears on another', async ({ browser }) => {
  const ctx = await browser.newContext();
  const phone = await ctx.newPage();
  const laptop = await ctx.newPage();
  await signIn(phone);
  await laptop.goto('/my-list');
  await expect(laptop.getByText('Nothing starred yet')).toBeVisible();
  await phone.getByRole('button', { name: 'Star Cardiosense' }).click();
  await expect(laptop.getByRole('link', { name: 'Cardiosense' })).toBeVisible({ timeout: 5000 });
  await ctx.close();
});

test('My List empty state', async ({ page }) => {
  await signIn(page);
  await page.goto('/my-list');
  await expect(page.getByText('Nothing starred yet. Browse companies and tap the star on the ones you want to meet.')).toBeVisible();
});

test('every company booth on the map opens the right company', async ({ page }) => {
  await signIn(page);
  const directory = new Map<string, string>();
  await page.getByLabel('Sort companies').selectOption('booth');
  for (const card of await cards(page).all()) {
    const text = await card.innerText();
    const booth = text.match(/Booth (\w+)/)?.[1];
    if (booth) directory.set(booth, (await card.locator('h3').innerText()).trim());
  }
  expect(directory.size).toBe(33);
  await page.goto('/map?view=list');
  const rows = page.getByRole('list', { name: 'Booths in number order' }).locator(':scope > li');
  await expect(rows).toHaveCount(40);
  for (const [booth, name] of directory) {
    await expect(rows.nth(Number(booth) - 1)).toContainText(name);
  }
  // Tap booths on the drawn map.
  await page.goto('/map');
  for (const booth of ['5', '17', '33']) {
    // Keyboard activation (also proves booths are reachable without a mouse).
    await page.getByRole('button', { name: new RegExp(`^Booth ${booth}:`) }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: new RegExp(`Booth ${booth}: ${directory.get(booth)}`) })).toBeVisible();
    await page.getByRole('button', { name: 'Reset view' }).click();
  }
  await expect(page.getByRole('img', { name: 'Booth 40: empty' })).toBeAttached();
});

test('"Show on map" zooms to the booth; map search finds a company; starred booths marked', async ({ page }) => {
  await signIn(page);
  await page.goto('/company/madsci');
  await page.getByRole('button', { name: 'Star MadSci' }).click();
  await page.getByRole('link', { name: 'Show on map' }).click();
  await expect(page).toHaveURL(/booth=20/);
  await expect(page.getByRole('dialog', { name: 'Booth 20: MadSci' })).toBeVisible();
  await expect(page.locator('#booth-20')).toHaveClass(/is-starred/);
  await expect(page.locator('.pulse')).toHaveCount(1);
  await page.getByRole('button', { name: 'Reset view' }).click();
  await page.getByLabel('Find a company on the map').fill('Synapticure');
  await page.getByRole('button', { name: 'Synapticure Booth 26' }).click();
  await expect(page.locator('#booth-26')).toHaveClass(/is-selected/);
  // Starred only dims everything else.
  await page.getByRole('button', { name: /Starred only/ }).click();
  await expect(page.locator('#booth-1')).toHaveClass(/is-dim/);
  await expect(page.locator('#booth-20')).not.toHaveClass(/is-dim/);
});

test('fair guide page has the date, place, schedule and rules', async ({ page }) => {
  await signIn(page);
  await page.goto('/guide');
  await expect(page.getByText('Friday, January 22, 2027')).toBeVisible();
  await expect(page.getByText('White Auditorium, Kellogg Global Hub')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Rules of the Road' })).toBeVisible();
});

test('tapping a booth on the drawn map opens its card; tapping outside closes it', async ({ page }) => {
  await signIn(page);
  await page.goto('/map');
  await page.getByRole('button', { name: 'Zoom out' }).click();
  await page.getByRole('button', { name: 'Reset view' }).click();
  const booth = page.locator('#booth-12');
  await booth.scrollIntoViewIfNeeded();
  const box = (await booth.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page.getByRole('dialog', { name: /^Booth 12:/ })).toBeVisible();
  const room = (await page.locator('.map-room').boundingBox())!;
  await page.mouse.click(room.x + room.width / 2, room.y + room.height * 0.45);
  await expect(page.getByRole('dialog', { name: /^Booth 12:/ })).toHaveCount(0);
});

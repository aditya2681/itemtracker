import { test, expect } from '@playwright/test';

test('long dropdown scrolls by wheel and keyboard and selects the last item', async ({ page }) => {
 await page.goto('/tests/fixtures/choice.html');
 const input = page.getByRole('combobox', {name: 'Item'});
 await page.getByRole('button', {name: 'Show Item choices'}).click();
 const list = page.getByRole('listbox');
 await expect(list).toBeVisible();
 const bounds = await list.boundingBox();
 expect(bounds).not.toBeNull();
 await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
 await page.mouse.wheel(0, 10000);
 await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
 await expect(page.getByRole('option', {name: /Item 40/})).toBeInViewport();
 await page.getByRole('option', {name: /Item 40/}).click();
 await expect(page.getByTestId('selection')).toHaveText('39');
 await expect(page.getByLabel('Quantity')).toBeFocused();
 await expect(page.getByLabel('Quantity')).toBeEditable();
 await expect(page.getByRole('listbox')).toHaveCount(0);
 await page.getByRole('button', {name: 'Show Item choices'}).click();
 await input.fill('Item 02');
 await expect(page.getByRole('option', {name: /Item 02/})).toBeVisible();
 await input.press('ArrowDown');
 await input.press('Enter');
 await expect(page.getByTestId('selection')).toHaveText('1');
 await expect(page.getByLabel('Quantity')).toBeFocused();
 await page.keyboard.type('12');
 await expect(page.getByLabel('Quantity')).toHaveValue('12');
});

test('touch swipes scroll the dropdown without scrolling the page or choosing an item', async ({ browser }) => {
 const context = await browser.newContext({viewport: {width: 360, height: 640}, isMobile: true, hasTouch: true});
 const page = await context.newPage();
 await page.goto('/tests/fixtures/choice.html');
 await page.getByRole('button', {name: 'Show Item choices'}).tap();
 const list = page.getByRole('listbox');
 await expect(list).toBeVisible();
 const box = (await list.boundingBox())!;
 const pageScroll = await page.evaluate(() => window.scrollY);
 const client = await context.newCDPSession(page);
 const x = Math.round(box.x + box.width / 2);
 const y = Math.round(box.y + box.height * 0.8);
 await client.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x, y}]});
 for (let step = 1; step <= 8; step++) await client.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x, y: y - step * Math.min(20, box.height * 0.07)}]});
 await client.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []});
 await expect.poll(() => list.evaluate(el => el.scrollTop)).toBeGreaterThan(0);
 expect(await page.evaluate(() => window.scrollY)).toBe(pageScroll);
 await expect(page.getByTestId('selection')).toHaveText('');
 await expect(list).toBeVisible();
 const option = list.getByRole('option').nth(5);
 const selectedText = await option.locator('strong').innerText();
 await option.tap();
 await expect(page.getByRole('combobox', {name: 'Item'})).toHaveValue(selectedText);
 await expect(page.getByLabel('Quantity')).toBeFocused();
 await expect(page.getByLabel('Quantity')).toBeEditable();
 await expect(page.getByLabel('Quantity')).toHaveAttribute('inputmode', 'decimal');
 await context.close();
});

test('keyboard viewport hides fixed bars and restores them after closing', async ({ page }) => {
 await page.goto('/tests/fixtures/choice.html');
 const nav = page.getByRole('navigation', {name: 'Main navigation'});
 const save = page.getByRole('button', {name: 'Save purchase'});
 await expect(nav).toBeVisible();
 await expect(save).toBeVisible();
 const input = page.getByRole('combobox', {name: 'Item'});
 await input.focus();
 await page.evaluate(() => {
  const viewport = window.visualViewport!;
  Object.defineProperty(viewport, 'height', {configurable: true, value: window.innerHeight - 300});
  viewport.dispatchEvent(new Event('resize'));
 });
 await expect(nav).toBeHidden();
 await expect(save).toBeHidden();
 await expect(input).toBeFocused();
 await page.evaluate(() => {
  const viewport = window.visualViewport!;
  Object.defineProperty(viewport, 'height', {configurable: true, value: window.innerHeight});
  viewport.dispatchEvent(new Event('resize'));
 });
 await expect(nav).toBeVisible();
 await expect(save).toBeVisible();
});

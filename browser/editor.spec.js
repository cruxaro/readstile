import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFile } from 'node:fs/promises';

test('renders the sample, edits a caption, and reopens the downloaded order', async ({ page }, info) => {
  await page.goto('/');
  await page.getByRole('button', { name:'Open sample' }).click();
  await expect(page.locator('#surface')).toBeVisible();
  const bitmap = await page.locator('canvas').evaluate(canvas => {
    const x = Math.round(canvas.width * .9);
    return [...canvas.getContext('2d').getImageData(x, 30, 1, 1).data];
  });
  expect(bitmap[0]).toBeLessThan(60);
  const list = page.locator('#regions');
  await list.getByRole('button', { name:/Figure 1/ }).click();
  await page.getByLabel('Role', { exact:true }).selectOption('caption');
  await page.getByLabel('Text', { exact:true }).fill('Shelter distances from the walking survey.');
  const positionBefore = await list.getByRole('button').allTextContents();
  await page.getByRole('button', { name:'Move later' }).click();
  const positionAfter = await list.getByRole('button').allTextContents();
  expect(positionAfter).not.toEqual(positionBefore);
  expect(positionAfter.some(text => text.includes('Shelter distances from the walking survey.'))).toBe(true);
  await page.screenshot({ path: info.outputPath('desktop.png'), fullPage: true });

  await page.getByLabel('Text', { exact:true }).fill('Shelter distances from the walking survey. Reviewed.');
  const report = page.waitForEvent('download');
  await page.getByRole('button', { name:'Export order' }).click();
  const saved = await report;
  const payload = await readFile(await saved.path());
  const doc = JSON.parse(payload);
  expect(doc.pages).toHaveLength(2);
  expect(doc.pages[0].regions.some(region => region.role === 'caption' && region.text.endsWith('Reviewed.'))).toBe(true);

  await page.getByRole('button', { name:'Open sample' }).click();
  await expect(page.locator('#surface')).toBeVisible();
  await expect(list.getByText(/Shelter distances/)).toHaveCount(0);
  await page.locator('#review-file').setInputFiles({ name:'review.json', mimeType:'application/json', buffer:payload });
  await expect(page.getByRole('status')).toHaveText('Review opened.');
  expect(await list.getByRole('button').allTextContents()).toEqual(positionAfter.map(text => text.replace('walking survey.','walking survey. Reviewed.')));
  await page.getByRole('button', { name:'Next page' }).click();
  await expect(list.getByRole('button', { name:/second shift/ })).toBeVisible();
});

test('imports a PDF at 390 pixels, adds a manual sidebar, and has no scanned accessibility violations', async ({ page }, info) => {
  await page.setViewportSize({ width:390, height:844 });
  await page.goto('/');
  await page.locator('#pdf-file').setInputFiles('examples/pier-watch.pdf');
  await expect(page.getByRole('heading', { level:1 })).toHaveText('pier-watch.pdf');
  await expect(page.locator('#surface')).toBeVisible();
  await page.getByRole('button', { name:'Add region' }).click();
  await page.getByLabel('Role', { exact:true }).selectOption('sidebar');
  await page.getByLabel('Text', { exact:true }).fill('Manual sidebar text.');
  await page.getByRole('button', { name:'Apply edits' }).click();
  await expect(page.locator('#regions').getByText('Manual sidebar text.')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  const results = await new AxeBuilder({ page }).withTags(['wcag2a','wcag2aa','wcag21a','wcag21aa']).analyze();
  expect(results.violations).toEqual([]);
  await page.screenshot({ path: info.outputPath('narrow.png'), fullPage: true });
});

test('draws a missing region on the rendered page and records its normalized bounds', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name:'Open sample' }).click();
  const surface = page.locator('#surface');
  await expect(surface).toBeVisible();
  await page.getByRole('button', { name:'Draw region' }).click();
  const box = await surface.boundingBox();
  await page.mouse.move(box.x + box.width * .53, box.y + box.height * .33);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * .9, box.y + box.height * .46, { steps:4 });
  await page.mouse.up();
  await expect(page.getByLabel('Text', { exact:true })).toBeFocused();
  expect(Number(await page.locator('#left').inputValue())).toBeCloseTo(53, 0);
  await page.getByLabel('Text', { exact:true }).fill('Corrected scan annotation.');
  await page.getByRole('button', { name:'Apply edits' }).click();
  await expect(page.locator('#regions').getByText('Corrected scan annotation.')).toBeVisible();
});

test('keeps the edited review when a replacement PDF cannot render', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Open sample' }).click();
  await expect(page.locator('#surface')).toBeVisible();
  await page.getByRole('button', { name: 'Add region' }).click();
  await page.getByLabel('Text', { exact: true }).fill('Keep this review if replacement fails.');
  await page.getByRole('button', { name: 'Apply edits' }).click();
  await page.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...args) {
      if (kind === '2d' && this.id === 'page-image') return null;
      return original.call(this, kind, ...args);
    };
  });

  page.once('dialog', dialog => dialog.accept());
  await page.locator('#pdf-file').setInputFiles('examples/pier-watch.pdf');
  await expect(page.getByRole('status')).toHaveClass(/issue/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Pier Watch');
  await expect(page.locator('#surface')).toBeVisible();
  await expect(page.locator('#regions').getByText('Keep this review if replacement fails.')).toBeVisible();
});

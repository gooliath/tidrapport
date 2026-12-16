import { expect, test } from '@playwright/test';
import { expectNoHorizontalOverflow, register, start, tab } from './helpers';

test('manifest och ikoner för installation', async ({ page, request }) => {
  await start(page, { onboard: false });
  const href = await page.locator('link[rel="manifest"]').getAttribute('href');
  expect(href).toBeTruthy();
  const manifest = await (await request.get(href!)).json();
  expect(manifest.display).toBe('standalone');
  expect(manifest.lang).toBe('sv-SE');
  expect(manifest.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(['192x192', '512x512']));
  for (const icon of manifest.icons) expect((await request.get(icon.src)).ok()).toBe(true);
  expect((await request.get('icons/apple-touch-icon.png')).ok()).toBe(true);
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
});

test('fungerar helt offline efter första besöket och behåller data', async ({ page, context }) => {
  await start(page);
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // Låt service workern ta kontroll över sidan.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
  await register(page, 'Villa Andersson', 'Registrerad online');

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByTestId('stat-today')).toHaveText('8 h');
  await register(page, 'Eriksson', 'Registrerad offline', { hours: '2' });
  await tab(page, 'Exportera');
  await expect(page.getByTestId('report-preview')).toContainText('Registrerad offline');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF' }).click()]);
  expect(pdf.suggestedFilename()).toMatch(/\.pdf$/);
  await context.setOffline(false);
});

test('ingen horisontell scroll i någon vy', async ({ page }) => {
  await start(page);
  await register(page, 'Ett ovanligt långt projektnamn för en arbetsplats i Umeå', 'En lång beskrivning '.repeat(10));
  for (const t of ['Idag', 'Kalender', 'Projekt', 'Exportera'] as const) {
    await tab(page, t);
    await expectNoHorizontalOverflow(page);
  }
  await page.getByRole('radio', { name: 'Valfritt intervall' }).click();
  await expectNoHorizontalOverflow(page);
  await tab(page, 'Kalender');
  await page.getByRole('button', { name: 'Sök registreringar' }).click();
  await expectNoHorizontalOverflow(page);
  await page.goto('./#/installningar');
  await expectNoHorizontalOverflow(page);
});

test('flikmenyn ligger fast längst ner och har stora tryckytor', async ({ page }) => {
  await start(page);
  const nav = page.getByRole('navigation', { name: 'Huvudmeny' });
  const box = await nav.boundingBox();
  const vp = page.viewportSize()!;
  expect(Math.round(box!.y + box!.height)).toBe(vp.height);
  for (const b of await nav.getByRole('button').all()) {
    const bb = await b.boundingBox();
    expect(bb!.height).toBeGreaterThanOrEqual(44);
    expect(bb!.width).toBeGreaterThanOrEqual(44);
  }
});

test('mörkt läge kan väljas', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Inställningar' }).click();
  await page.getByRole('radio', { name: 'Mörkt' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('radio', { name: 'Ljust' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('startskärmen visas vid start och tonas sedan bort', async ({ page, request }) => {
  await page.goto('./');
  const splash = page.getByTestId('splash');
  await expect(splash).toBeVisible();
  await expect(splash.getByRole('heading', { name: 'Purra & Jojjes' })).toBeAttached();
  await expect(splash).toBeHidden({ timeout: 5000 });
  await expect(page.getByRole('heading', { name: 'Välkommen till Tidrapport' })).toBeVisible();
  const links = await page.locator('link[rel="apple-touch-startup-image"]').evaluateAll((els) => els.map((e) => e.getAttribute('href')!));
  expect(links.length).toBe(12);
  for (const href of links) expect((await request.get(href)).ok()).toBe(true);
});

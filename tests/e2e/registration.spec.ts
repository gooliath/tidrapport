import { expect, test } from '@playwright/test';
import { register, start, tab } from './helpers';

test('onboarding visas bara första gången', async ({ page }) => {
  await start(page, { onboard: false });
  await expect(page.getByRole('heading', { name: 'Välkommen till Tidrapport' })).toBeVisible();
  await page.getByRole('button', { name: 'Fortsätt' }).click();
  await page.getByLabel('Ditt namn').fill('Patrik Gustavsson');
  await page.getByRole('button', { name: 'Fortsätt' }).click();
  await expect(page.getByRole('heading', { name: 'Lägg till på hemskärmen' })).toBeVisible();
  await expect(page.getByRole('list').getByText('Lägg till på hemskärmen')).toBeVisible();
  await page.getByRole('button', { name: 'Kom igång' }).click();
  await expect(page.getByText('Hej Patrik!')).toBeVisible();
  await page.reload();
  await expect(page.getByText('Hej Patrik!')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Välkommen till Tidrapport' })).toBeHidden();
});

test('startsidan visar datum, vecka och summeringar', async ({ page }) => {
  await start(page);
  await expect(page.getByRole('heading', { name: 'Onsdag' })).toBeVisible();
  await expect(page.getByText('Vecka 51 · 16 december 2026')).toBeVisible();
  await register(page, 'Villa Andersson', 'Monterat innerväggar och isolerat.');
  await expect(page.getByTestId('stat-today')).toHaveText('8 h');
  await expect(page.getByTestId('stat-week')).toHaveText('8 h');
  await expect(page.getByTestId('stat-month')).toHaveText('8 h');
});

test('registrera flera arbetsplatser samma dag med kvartssteg och manuell tid', async ({ page }) => {
  await start(page);
  await register(page, 'Villa Andersson', 'Förmiddag: reglar', { hours: '4' });
  // Förslaget för nästa registrering är återstoden av arbetsdagen (4 h); minus två kvartar = 3,5 h.
  await register(page, 'Eriksson', 'Eftermiddag: kök', { minus: 2 });
  await register(page, 'Lagret', 'Hämtat material', { hours: '0:45' });
  await expect(page.getByTestId('stat-today')).toHaveText('8,25 h');
  const list = page.getByRole('region', { name: 'Dagens registreringar' }).or(page.locator('section', { has: page.locator('#today-title') }));
  await expect(list.getByText('Villa Andersson')).toBeVisible();
  await expect(list.getByText('3,5 h')).toBeVisible();
  await expect(list.getByText('0,75 h')).toBeVisible();
  // Projektrutan töms efter varje registrering.
  await expect(page.getByLabel('Arbetsplats eller projekt')).toHaveValue('');
});

test('redigera, radera och ångra radering', async ({ page }) => {
  await start(page);
  await register(page, 'Villa Andersson', 'Gipsat');
  await page.getByRole('button', { name: /Villa Andersson.*Gipsat/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Redigera registrering' });
  await sheet.getByLabel('Utfört arbete').fill('Gipsat väggar och tak');
  await sheet.getByRole('button', { name: 'Öka 15 minuter' }).click();
  await sheet.getByRole('button', { name: 'Spara ändringar' }).click();
  await expect(page.getByText('Ändringarna sparades.')).toBeVisible();
  await expect(page.getByTestId('stat-today')).toHaveText('8,25 h');

  await page.getByRole('button', { name: /Gipsat väggar och tak/ }).click();
  await page.getByRole('dialog', { name: 'Redigera registrering' }).getByRole('button', { name: 'Radera registrering' }).click();
  await expect(page.getByText('Registreringen raderades.')).toBeVisible();
  await expect(page.getByTestId('stat-today')).toHaveText('0 h');
  await page.getByRole('button', { name: 'Ångra' }).click();
  await expect(page.getByTestId('stat-today')).toHaveText('8,25 h');
  await page.reload();
  await expect(page.getByTestId('stat-today')).toHaveText('8,25 h');
});

test('pågående formulär sparas automatiskt', async ({ page }) => {
  await start(page);
  await page.getByLabel('Arbetsplats eller projekt').fill('Villa Andersson');
  await page.getByLabel('Utfört arbete').fill('Halvskriven beskrivning');
  await page.waitForTimeout(600);
  await page.reload();
  await expect(page.getByLabel('Utfört arbete')).toHaveValue('Halvskriven beskrivning');
  await expect(page.getByLabel('Arbetsplats eller projekt')).toHaveValue('Villa Andersson');
});

test('kopiera föregående dags registrering', async ({ page }) => {
  await start(page);
  // Registrera igår via datumfältet.
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-15');
  await register(page, 'Villa Andersson', 'Gipsat väggar och tak.');
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-16');
  await page.getByRole('button', { name: 'Kopiera föregående dag' }).click();
  await expect(page.getByLabel('Utfört arbete')).toHaveValue('Gipsat väggar och tak.');
  await page.getByRole('button', { name: 'Spara registrering' }).click();
  await expect(page.getByTestId('stat-today')).toHaveText('8 h');
  await expect(page.getByTestId('stat-week')).toHaveText('16 h');
});

test('data finns kvar efter omstart', async ({ page, context }) => {
  await start(page);
  await register(page, 'Villa Andersson', 'Väggar');
  await page.close();
  const again = await context.newPage();
  await again.clock.setFixedTime(new Date('2026-12-16T09:00:00+01:00'));
  await again.goto('./');
  await expect(again.getByTestId('stat-today')).toHaveText('8 h');
  await tab(again, 'Projekt');
  await expect(again.getByRole('button', { name: /Villa Andersson/ })).toBeVisible();
});

test('registrering med 0 timmar', async ({ page }) => {
  await start(page);
  await register(page, 'Villa Andersson', 'Besiktning, ingen debiterbar tid', { hours: '0' });
  await expect(page.getByTestId('stat-today')).toHaveText('0 h');
  await expect(page.getByRole('button', { name: /Villa Andersson.*Besiktning.*0 h/ })).toBeVisible();
  await tab(page, 'Kalender');
  await expect(page.locator('[data-date="2026-12-16"]')).toHaveClass(/has-entries/);
  await tab(page, 'Exportera');
  await page.getByRole('radio', { name: 'Idag' }).click();
  await expect(page.getByTestId('report-preview')).toContainText('Besiktning, ingen debiterbar tid\n0 timmar');
});

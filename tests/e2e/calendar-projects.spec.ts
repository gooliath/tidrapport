import { expect, test } from '@playwright/test';
import { register, start, tab } from './helpers';

test('kalendern visar timmar, veckonummer och saknade arbetsdagar', async ({ page }) => {
  await start(page);
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-14');
  await register(page, 'Villa Andersson', 'Väggar');
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-16');
  await register(page, 'Villa Andersson', 'Tak', { hours: '7,5' });
  await tab(page, 'Kalender');
  await expect(page.getByTestId('month-title')).toHaveText('December 2026');
  await expect(page.getByText('15,5 h denna månad')).toBeVisible();
  const mon = page.locator('[data-date="2026-12-14"]');
  await expect(mon).toHaveClass(/has-entries/);
  await expect(mon).toContainText('8');
  await expect(page.locator('[data-date="2026-12-15"]')).toHaveClass(/is-missing/);
  await expect(page.locator('[data-date="2026-12-13"]')).not.toHaveClass(/is-missing/); // söndag
  await expect(page.locator('[data-date="2026-12-17"]')).not.toHaveClass(/is-missing/); // framtid
  await expect(page.getByRole('rowheader', { name: /Vecka 51: 15,5 h/ }).or(page.locator('.cal-week[title="Vecka 51: 15,5 h"]'))).toBeVisible();
  await expect(page.locator('.cal-week-no', { hasText: '53' })).toBeVisible();

  await mon.click();
  await expect(page.getByRole('heading', { name: 'Måndag 14 december 2026' })).toBeVisible();
  await page.getByRole('button', { name: /Villa Andersson.*Väggar/ }).click();
  await expect(page.getByRole('dialog', { name: 'Redigera registrering' })).toBeVisible();
  await page.getByRole('dialog').getByRole('button', { name: 'Stäng' }).click();

  // Lägg till på en tidigare dag direkt från kalendern.
  await page.locator('[data-date="2026-12-15"]').click();
  await page.getByRole('button', { name: /Lägg till registrering/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Ny registrering' });
  await sheet.getByLabel('Arbetsplats eller projekt').fill('Eriksson');
  await sheet.getByRole('button', { name: 'Spara registrering' }).click();
  await expect(page.locator('[data-date="2026-12-15"]')).toHaveClass(/has-entries/);

  await page.getByRole('button', { name: 'Föregående månad' }).click();
  await expect(page.getByTestId('month-title')).toHaveText('November 2026');
  await page.getByRole('button', { name: 'Nästa månad' }).click();
  await page.getByRole('button', { name: 'Nästa månad' }).click();
  await expect(page.getByTestId('month-title')).toHaveText('Januari 2027');
  await expect(page.locator('.cal-week-no').first()).toHaveText('53');
});

test('sök och filtrera tidigare registreringar', async ({ page }) => {
  await start(page);
  await register(page, 'Villa Andersson', 'Monterat innerväggar');
  await register(page, 'Eriksson', 'Monterat kök', { hours: '2' });
  await tab(page, 'Kalender');
  await page.getByRole('button', { name: 'Sök registreringar' }).click();
  await page.getByRole('searchbox', { name: 'Sök' }).fill('kök');
  await expect(page.getByRole('heading', { name: '1 registrering' })).toBeVisible();
  await page.getByRole('searchbox', { name: 'Sök' }).fill('monterat');
  await expect(page.getByRole('heading', { name: '2 registreringar' })).toBeVisible();
  await page.getByLabel('Projekt').selectOption({ label: 'Villa Andersson' });
  await expect(page.getByRole('heading', { name: '1 registrering' })).toBeVisible();
  await page.getByLabel('Från').fill('2026-12-17');
  await expect(page.getByRole('heading', { name: '0 registreringar' })).toBeVisible();
});

test('projektregister med sammanställning och arkivering', async ({ page }) => {
  await start(page);
  await register(page, 'Villa Andersson', 'Väggar');
  await tab(page, 'Projekt');
  await page.getByRole('button', { name: 'Nytt projekt' }).click();
  const create = page.getByRole('dialog', { name: 'Nytt projekt' });
  await create.getByRole('button', { name: 'Skapa projekt' }).click();
  await expect(create.getByRole('alert')).toHaveText('Projektnamn måste anges.');
  await create.getByLabel('Projektnamn').fill('Brf Solsidan');
  await create.getByLabel('Kund (valfritt)').fill('Brf Solsidan');
  await create.getByLabel('Adress (valfritt)').fill('Storgatan 1, Umeå');
  await create.getByRole('button', { name: 'Skapa projekt' }).click();
  await expect(page.getByRole('button', { name: /Brf Solsidan/ })).toBeVisible();

  await page.getByRole('button', { name: /Villa Andersson/ }).click();
  const detail = page.getByRole('dialog', { name: 'Villa Andersson' });
  await expect(detail.getByText('Totalt')).toBeVisible();
  await expect(detail.getByText('December 2026')).toBeVisible();
  await detail.getByRole('button', { name: 'Avsluta' }).click();
  await expect(page.getByText('Projektet arkiverades. Historiken finns kvar.')).toBeVisible();
  await detail.getByRole('button', { name: 'Stäng' }).click();
  await page.getByRole('button', { name: /Arkiverade projekt \(1\)/ }).click();
  await expect(page.getByRole('button', { name: /Villa Andersson.*8 h/ })).toBeVisible();
  // Historiken finns kvar
  await tab(page, 'Idag');
  await expect(page.getByTestId('stat-today')).toHaveText('8 h');
});

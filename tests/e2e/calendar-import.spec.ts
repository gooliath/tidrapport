import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { start, tab } from './helpers';

const ics = fileURLToPath(new URL('../fixtures/kalender.ics', import.meta.url));

test('importera tider från en kalenderfil med förhandsgranskning och dubblettskydd', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Inställningar' }).click();
  await page.getByTestId('ics-file-input').setInputFiles(ics);
  const sheet = page.getByRole('dialog', { name: 'Importera från kalendern' });
  await expect(sheet.getByText(/händelser från 12 nov 2026/)).toBeVisible();
  await expect(sheet.getByRole('checkbox', { name: /Torsdag 12\/11 Rödaberg/ })).toBeChecked();
  await expect(sheet.getByText('Flyttat sopor till sorterasäckar', { exact: false })).toBeVisible();
  // Tiden "8tim" i anteckningarna används, inte klockslaget 10–11.
  await expect(sheet.getByRole('checkbox', { name: /Torsdag 12\/11 Rödaberg/ }).locator('..')).toContainText('8 h');

  // Välj bort en händelse.
  await sheet.getByRole('checkbox', { name: /Tisdag 17\/11 Lagret/ }).uncheck();
  // 12 förslag totalt, ett bortvalt.
  await expect(sheet.getByRole('button', { name: /^Importera 11 / })).toBeVisible();
  await sheet.getByRole('button', { name: /^Importera 11 / }).click();
  await expect(page.getByText(/11 registreringar .* importerades/)).toBeVisible();

  // Samma fil igen: allt finns redan.
  await page.getByTestId('ics-file-input').setInputFiles(ics);
  await expect(sheet.getByText(/11 finns redan i appen/)).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Importera 1 / })).toBeVisible();
  await sheet.getByRole('button', { name: 'Stäng' }).click();

  await page.getByRole('button', { name: 'Tillbaka' }).click();
  await tab(page, 'Kalender');
  await page.getByRole('button', { name: 'Föregående månad' }).click();
  await expect(page.locator('[data-date="2026-11-12"]')).toHaveClass(/has-entries/);
  await page.locator('[data-date="2026-11-12"]').click();
  await expect(page.getByRole('button', { name: /Rödaberg.*Flyttat sopor.*8 h/ })).toBeVisible();
  await tab(page, 'Projekt');
  await expect(page.getByRole('button', { name: /Brf Solsidan.*40 h/ })).toBeVisible();
});

test('en fil som inte är en kalender ger ett tydligt fel', async ({ page }) => {
  await start(page);
  await page.getByRole('button', { name: 'Inställningar' }).click();
  await page.getByTestId('ics-file-input').setInputFiles({ name: 'x.ics', mimeType: 'text/calendar', buffer: Buffer.from('hej') });
  await expect(page.getByRole('alert')).toHaveText('Filen är inte en kalenderfil (.ics).');
});

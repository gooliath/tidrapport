import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { register, start, tab } from './helpers';

test.beforeEach(async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
});

async function seed(page: import('@playwright/test').Page) {
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-14');
  await register(page, 'Villa Andersson', 'Monterat innerväggar och isolerat.');
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-15');
  await register(page, 'Villa Andersson', 'Gipsat väggar och tak.');
  await page.getByLabel('Datum', { exact: true }).fill('2026-12-16');
  await register(page, 'Eriksson', 'Monterat kök och passbitar.', { hours: '7,5' });
}

test('förhandsgranskning och kopiering av veckorapport', async ({ page }) => {
  await start(page);
  await seed(page);
  await tab(page, 'Exportera');
  const preview = page.getByTestId('report-preview');
  await expect(preview).toContainText('TIDRAPPORT – VECKA 51, 2026');
  await expect(preview).toContainText('Måndag 14/12\nVilla Andersson\nMonterat innerväggar och isolerat.\n8 timmar');
  await expect(preview).toContainText('Onsdag 16/12\nEriksson\nMonterat kök och passbitar.\n7,5 timmar');
  await expect(preview).toContainText('Totalt: 23,5 timmar');
  await expect(page.getByTestId('export-total')).toHaveText('3 st · 23,5 h');

  await page.getByRole('button', { name: 'Kopiera' }).click();
  await expect(page.getByText('Rapporten kopierades.')).toBeVisible();
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  expect(clip).toContain('Totalt: 23,5 timmar');
  // Kopiering markerar aldrig automatiskt som rapporterad – bara en fråga visas.
  await expect(page.getByText('Har du skickat rapporten?')).toBeVisible();
  await expect(page.getByText('23,5 h ej rapporterade totalt')).toBeVisible();
});

test('periodval och projektfilter', async ({ page }) => {
  await start(page);
  await seed(page);
  await tab(page, 'Exportera');
  await page.getByRole('radio', { name: 'Idag' }).click();
  await expect(page.getByTestId('report-preview')).toContainText('TIDRAPPORT – ONSDAG 16 DECEMBER 2026');
  await expect(page.getByTestId('export-total')).toHaveText('1 st · 7,5 h');
  await page.getByRole('radio', { name: 'Igår' }).click();
  await expect(page.getByTestId('export-total')).toHaveText('1 st · 8 h');
  await page.getByRole('radio', { name: 'Förra veckan' }).click();
  await expect(page.getByTestId('export-total')).toHaveText('0 st · 0 h');
  await expect(page.getByRole('button', { name: 'PDF' })).toBeDisabled();
  await page.getByRole('radio', { name: 'Denna månad' }).click();
  await expect(page.getByTestId('report-preview')).toContainText('TIDRAPPORT – DECEMBER 2026');
  await page.getByRole('button', { name: 'Villa Andersson' }).click();
  await expect(page.getByTestId('export-total')).toHaveText('2 st · 16 h');
  await expect(page.getByTestId('report-preview')).toContainText('Projekt: Villa Andersson');
  await page.getByRole('radio', { name: 'Valfritt intervall' }).click();
  await page.getByLabel('Från').fill('2026-12-15');
  await page.getByLabel('Till').fill('2026-12-16');
  await expect(page.getByTestId('export-total')).toHaveText('1 st · 8 h');
  await expect(page.getByTestId('report-preview')).toContainText('15/12–16/12 2026');
});

test('startsidan visar ingen ruta om orapporterade timmar', async ({ page }) => {
  await start(page);
  await register(page, 'Villa Andersson', 'Väggar');
  await expect(page.getByText(/ej rapporterade/)).toHaveCount(0);
});

test('anteckningar tas bara med när det väljs', async ({ page }) => {
  await start(page);
  const form = page.locator('section', { has: page.locator('#quick-title') });
  await form.getByRole('button', { name: 'Anteckning' }).click();
  await form.getByLabel('Övrig anteckning').fill('Hämtade gips');
  await register(page, 'Villa Andersson', 'Väggar');
  await tab(page, 'Exportera');
  await expect(page.getByTestId('report-preview')).not.toContainText('Hämtade gips');
  await page.getByText('Ta med övriga anteckningar').click();
  await expect(page.getByTestId('report-preview')).toContainText('Anteckning: Hämtade gips');
});

test('parkeringskostnad registreras, redigeras och summeras i exporten', async ({ page }) => {
  await start(page);
  const form = page.locator('section', { has: page.locator('#quick-title') });
  await form.getByRole('button', { name: 'Parkering' }).click();
  await form.getByLabel('Parkering').fill('abc');
  await form.getByLabel('Arbetsplats eller projekt').fill('Villa Andersson');
  await form.getByRole('button', { name: 'Spara registrering' }).click();
  await expect(form.getByRole('alert')).toContainText('parkeringskostnaden');
  await form.getByLabel('Parkering').fill('45');
  await register(page, 'Villa Andersson', 'Väggar');
  await expect(page.getByText('Parkering 45 kr')).toBeVisible();
  await register(page, 'Eriksson', 'Kök', { hours: '2' });

  await page.getByRole('button', { name: /Villa Andersson.*Parkering 45 kr/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Redigera registrering' });
  await expect(sheet.getByLabel('Parkering')).toHaveValue('45');
  await sheet.getByLabel('Parkering').fill('62,50');
  await sheet.getByRole('button', { name: 'Spara ändringar' }).click();
  await expect(page.getByText('Parkering 62,50 kr')).toBeVisible();

  await tab(page, 'Exportera');
  await expect(page.getByTestId('report-preview')).toContainText('Väggar\n8 timmar\nParkering: 62,50 kr');
  await expect(page.getByTestId('report-preview')).toContainText('Parkering totalt: 62,50 kr');
  await expect(page.getByTestId('export-total')).toHaveText('2 st · 10 h · 62,50 kr');
});

test('export till PDF och CSV skapar filer lokalt', async ({ page }) => {
  await start(page);
  await seed(page);
  await tab(page, 'Exportera');
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'PDF' }).click()]);
  expect(pdf.suggestedFilename()).toBe('tidrapport-2026-12-14_2026-12-20.pdf');
  expect(readFileSync(await pdf.path()).subarray(0, 5).toString()).toBe('%PDF-');

  const [csv] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Excel (CSV)' }).click()]);
  expect(csv.suggestedFilename()).toBe('tidrapport-2026-12-14_2026-12-20.csv');
  const text = readFileSync(await csv.path(), 'utf8');
  expect(text.charCodeAt(0)).toBe(0xfeff);
  expect(text).toContain('2026-12-16;Onsdag;51;Eriksson;Monterat kök och passbitar.;7,5;450;;Nej');
  expect(text).toContain('Totalt;;;;;23,5;1410;;');
});

test('e-post och SMS öppnar respektive app utan att markera som rapporterad', async ({ page }) => {
  await start(page);
  await seed(page);
  await tab(page, 'Exportera');
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.getByRole('button', { name: 'E-post' }).click();
  await expect(page.getByText('Har du skickat rapporten?')).toBeVisible();
  await page.getByRole('button', { name: 'Inte än' }).click();
  await page.getByRole('button', { name: 'SMS' }).click();
  await expect(page.getByText('Har du skickat rapporten?')).toBeVisible();
  expect(errors).toEqual([]);
  await expect(page.getByText('Inga markerade rapporteringsperioder ännu.')).toBeVisible();
});

test('markera som rapporterad, ändring efter rapport och historik', async ({ page }) => {
  await start(page);
  await seed(page);
  await tab(page, 'Exportera');
  await page.getByRole('button', { name: 'Markera som rapporterat' }).click();
  await page.getByRole('dialog', { name: 'Markera som rapporterad' }).getByRole('button', { name: 'Markera som rapporterad' }).click();
  await expect(page.getByText('23,5 h markerade som rapporterade.')).toBeVisible();
  await expect(page.getByText('Allt är rapporterat')).toBeVisible();
  await expect(page.getByRole('button', { name: /Vecka 51, 2026.*3 registreringar/ })).toBeVisible();

  // Ändra en rapporterad registrering.
  await tab(page, 'Idag');
  await page.getByRole('button', { name: /Eriksson.*Rapporterad/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Redigera registrering' });
  await expect(sheet.getByText('Registreringen är rapporterad.', { exact: false })).toBeVisible();
  await sheet.getByRole('button', { name: 'Öka 15 minuter' }).click();
  await sheet.getByRole('button', { name: 'Spara ändringar' }).click();
  await expect(page.getByRole('button', { name: /Eriksson.*Ändrad efter rapport/ })).toBeVisible();

  await tab(page, 'Exportera');
  await expect(page.getByText('7,75 h ej rapporterade totalt')).toBeVisible();
  await page.getByRole('switch', { name: 'Endast ej rapporterade' }).check();
  await expect(page.getByTestId('export-total')).toHaveText('1 st · 7,75 h');

  await page.getByRole('button', { name: /Vecka 51, 2026.*3 registreringar/ }).click();
  await expect(page.getByText('1 registreringar har ändrats efter rapporteringen')).toBeVisible();
  await page.getByRole('button', { name: 'Ångra markeringen' }).click();
  await page.getByRole('dialog', { name: 'Ångra markering?' }).getByRole('button', { name: 'Ångra markering' }).click();
  await expect(page.getByText('Inga markerade rapporteringsperioder ännu.')).toBeVisible();
});

test('säkerhetskopiering och återställning med dubblettskydd', async ({ page, browser }) => {
  await start(page);
  await seed(page);
  await page.getByRole('button', { name: 'Inställningar' }).click();
  await expect(page.getByText('Ingen säkerhetskopia har skapats ännu.')).toBeVisible();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Skapa säkerhetskopia' }).click()]);
  expect(dl.suggestedFilename()).toMatch(/^tidrapport-sakerhetskopia-2026-12-16-\d{4}\.json$/);
  const file = await dl.path();
  const json = JSON.parse(readFileSync(file, 'utf8'));
  expect(json.app).toBe('tidrapport');
  expect(json.counts.entries).toBe(3);
  await expect(page.getByText('Senaste säkerhetskopia:')).toBeVisible();

  // Importera samma fil igen: inga dubbletter.
  await page.getByTestId('backup-file-input').setInputFiles(file);
  await page.getByRole('button', { name: 'Slå samman med befintlig data' }).click();
  await expect(page.getByText('Import klar: 0 nya registreringar, 3 dubbletter hoppades över.')).toBeVisible();

  // Ogiltig fil avvisas.
  await page.getByTestId('backup-file-input').setInputFiles({ name: 'fel.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"annat"}') });
  await expect(page.getByText('Filen är inte en säkerhetskopia från Tidrapport.')).toBeVisible();
  await page.getByRole('button', { name: 'OK' }).click();

  // Återställ på en "ny telefon".
  const ctx = await browser.newContext();
  const fresh = await ctx.newPage();
  await start(fresh);
  await fresh.getByRole('button', { name: 'Inställningar' }).click();
  await fresh.getByTestId('backup-file-input').setInputFiles(file);
  await fresh.getByRole('button', { name: 'Ersätt all data' }).click();
  await fresh.getByRole('dialog', { name: 'Ersätt all data?' }).getByRole('button', { name: 'Ersätt all data' }).click();
  await expect(fresh.getByText('All data återställdes från säkerhetskopian.')).toBeVisible();
  await fresh.getByRole('button', { name: 'Tillbaka' }).click();
  await expect(fresh.getByTestId('stat-week')).toHaveText('23,5 h');
  await ctx.close();
});

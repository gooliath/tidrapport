import { expect, type Page } from '@playwright/test';

/** Fast datum så att veckonummer och summeringar blir förutsägbara. Timers fungerar som vanligt. */
export const TODAY = new Date('2026-12-16T09:00:00+01:00');

export async function start(page: Page, { onboard = true }: { onboard?: boolean } = {}) {
  await page.clock.setFixedTime(TODAY);
  await page.goto('./');
  if (onboard) await completeOnboarding(page);
}

export async function completeOnboarding(page: Page, name = 'Patrik Gustavsson') {
  await page.getByRole('button', { name: 'Fortsätt' }).click();
  await page.getByLabel('Ditt namn').fill(name);
  await page.getByRole('button', { name: 'Fortsätt' }).click();
  await page.getByRole('button', { name: 'Kom igång' }).click();
  await expect(page.getByRole('dialog', { name: 'Introduktion' })).toBeHidden();
}

export async function register(page: Page, project: string, description: string, opts: { minus?: number; plus?: number; hours?: string } = {}) {
  const form = page.locator('#quick-title').locator('..');
  await form.getByLabel('Arbetsplats eller projekt').fill(project);
  await form.getByLabel('Utfört arbete').fill(description);
  if (opts.hours) {
    await form.getByRole('button', { name: /Arbetad tid .* Tryck för att skriva in/ }).click();
    await form.getByLabel('Arbetad tid i timmar').fill(opts.hours);
    await form.getByLabel('Arbetad tid i timmar').press('Enter');
  }
  for (let i = 0; i < (opts.minus ?? 0); i++) await form.getByRole('button', { name: 'Minska 15 minuter' }).click();
  for (let i = 0; i < (opts.plus ?? 0); i++) await form.getByRole('button', { name: 'Öka 15 minuter' }).click();
  await form.getByRole('button', { name: 'Spara registrering' }).click();
  // Formuläret töms när registreringen har sparats.
  await expect(form.getByLabel('Utfört arbete')).toHaveValue('');
}

export async function tab(page: Page, name: 'Idag' | 'Kalender' | 'Projekt' | 'Exportera') {
  await page.getByRole('navigation', { name: 'Huvudmeny' }).getByRole('button', { name }).click();
}

export async function expectNoHorizontalOverflow(page: Page) {
  // Jämför med enhetens bredd: i mobilläge kan window.innerWidth växa om något är för brett.
  const width = page.viewportSize()!.width;
  const widest = await page.evaluate(() => {
    let max = document.documentElement.scrollWidth;
    for (const el of document.querySelectorAll('main *, nav *')) {
      if (el.parentElement?.closest('.chips:not(.chips-wrap)')) continue; // horisontellt scrollbar rad
      const r = el.getBoundingClientRect();
      if (r.width > 0) max = Math.max(max, Math.ceil(r.right));
    }
    return { max, inner: window.innerWidth };
  });
  expect(widest.inner).toBe(width);
  expect(widest.max).toBeLessThanOrEqual(width);
}

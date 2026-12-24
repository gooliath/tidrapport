import { expect, test, type Page } from '@playwright/test';
import { expectNoHorizontalOverflow, start } from './helpers';

const KEY = `B${'A'.repeat(86)}`;

interface Call {
  method: string;
  path: string;
  body: { workdays?: number[]; endpoint?: string } | null;
}

/** Ersätter webbläsarens notistjänst och påminnelsetjänsten, som kräver internet. */
async function mockPush(page: Page, { permission = 'granted' }: { permission?: NotificationPermission } = {}) {
  await page.addInitScript((answer) => {
    let current = localStorage.getItem('test-permission') ?? 'default';
    Object.defineProperty(Notification, 'permission', { get: () => current });
    Notification.requestPermission = async () => {
      current = answer;
      localStorage.setItem('test-permission', answer);
      return answer;
    };
    const make = (key: ArrayBuffer) => ({
      endpoint: 'https://web.push.apple.com/telefon',
      options: { applicationServerKey: key },
      toJSON: () => ({ endpoint: 'https://web.push.apple.com/telefon', keys: { p256dh: 'p', auth: 'a' } }),
      unsubscribe: async () => {
        localStorage.removeItem('test-sub');
        return true;
      },
    });
    const zeroKey = () => {
      const k = new Uint8Array(65);
      k[0] = 4;
      return k.buffer;
    };
    PushManager.prototype.getSubscription = async () => (localStorage.getItem('test-sub') ? make(zeroKey()) : null) as never;
    PushManager.prototype.subscribe = async () => {
      localStorage.setItem('test-sub', '1');
      return make(zeroKey()) as never;
    };
  }, permission);
  const calls: Call[] = [];
  let online = true;
  await page.context().route('https://paminnelser.test/**', async (route) => {
    if (!online) return route.abort();
    const req = route.request();
    const path = new URL(req.url()).pathname;
    const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    calls.push({ method: req.method(), path, body: req.postDataJSON() });
    return path === '/nyckel' ? route.fulfill({ headers, json: { key: KEY } }) : route.fulfill({ status: 204, headers });
  });
  return { calls, setOnline: (v: boolean) => (online = v) };
}

const saved = (calls: Call[], method: string) => calls.filter((c) => c.method === method && c.path === '/prenumeration');

test('påminnelsen slås av och på i inställningarna och följer arbetsdagarna', async ({ page }) => {
  const { calls } = await mockPush(page);
  await start(page);
  await page.getByRole('button', { name: 'Inställningar' }).click();
  const toggle = page.getByRole('switch', { name: /Påminn mig kl. 17.00/ });
  await expect(toggle).not.toBeChecked();

  await toggle.check();
  await expect(page.getByText('Du får en påminnelse kl. 17.00 på dina arbetsdagar.')).toBeVisible();
  expect(saved(calls, 'PUT').at(-1)!).toMatchObject({ body: { endpoint: 'https://web.push.apple.com/telefon', workdays: [1, 2, 3, 4, 5] } });
  await expectNoHorizontalOverflow(page);

  await page.getByRole('button', { name: 'Skicka en testnotis' }).click();
  await expect(page.getByText('Testnotisen är skickad.')).toBeVisible();

  await page.getByRole('button', { name: 'fre', exact: true }).click();
  await expect.poll(() => saved(calls, 'PUT').at(-1)?.body?.workdays).toEqual([1, 2, 3, 4]);

  await page.reload();
  await expect(toggle).toBeChecked();
  await toggle.uncheck();
  await expect(page.getByText('Påminnelsen är avstängd.')).toBeVisible();
  expect(saved(calls, 'DELETE')).toHaveLength(1);
  expect(await page.evaluate(() => localStorage.getItem('test-sub'))).toBeNull();
  await page.reload();
  await expect(toggle).not.toBeChecked();
});

test('avstängning utan internet slutförs nästa gång appen öppnas', async ({ page }) => {
  const { calls, setOnline } = await mockPush(page);
  await start(page);
  await page.getByRole('button', { name: 'Inställningar' }).click();
  const toggle = page.getByRole('switch', { name: /Påminn mig kl. 17.00/ });
  await toggle.check();
  await expect(page.getByRole('button', { name: 'Skicka en testnotis' })).toBeVisible();
  await expect.poll(() => saved(calls, 'PUT').length).toBeGreaterThan(0);
  setOnline(false);
  await toggle.uncheck();
  await expect(page.getByText(/stängs av helt nästa gång/)).toBeVisible();
  setOnline(true);
  await page.reload();
  await expect.poll(() => saved(calls, 'DELETE').length).toBe(1);
  await expect(toggle).not.toBeChecked();
});

test('nekade notiser förklaras', async ({ page }) => {
  await mockPush(page, { permission: 'denied' });
  await start(page);
  await page.getByRole('button', { name: 'Inställningar' }).click();
  await page.getByRole('switch', { name: /Påminn mig kl. 17.00/ }).click();
  await expect(page.getByRole('alert')).toContainText('Notiser är inte tillåtna');
  await expect(page.getByRole('switch', { name: /Påminn mig kl. 17.00/ })).not.toBeChecked();
});

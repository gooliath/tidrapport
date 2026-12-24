/**
 * Påminnelsen kl. 17.00. En webbapp på iPhone kan inte schemalägga egna notiser, så en liten
 * tjänst (paminnelser/) skickar dem. Den får bara notisadressen och arbetsdagarna, aldrig tider.
 */

const SERVICE_URL = (import.meta.env.VITE_PAMINNELSE_URL ?? '').replace(/\/+$/, '');
/** Valet gäller den här telefonen och följer därför inte med i säkerhetskopian. */
const FLAG = 'tidrapport-paminnelse';

export type ReminderSupport = 'ok' | 'needs-install' | 'unsupported';
export type EnableResult = 'on' | 'denied' | 'failed';

/** Falskt tills tjänstens adress har angetts vid bygget. Då visas inte inställningen. */
export const remindersConfigured = SERVICE_URL !== '';

export function reminderSupport(): ReminderSupport {
  if ('serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window) return 'ok';
  // iOS erbjuder bara notiser när appen öppnats från hemskärmen.
  return navigator.standalone === false ? 'needs-install' : 'unsupported';
}

export function remindersOn(): boolean {
  return localStorage.getItem(FLAG) === '1' && 'Notification' in window && Notification.permission === 'granted';
}

async function call(method: string, path: string, body?: unknown): Promise<Response> {
  const res = await fetch(`${SERVICE_URL}${path}`, {
    method,
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Påminnelsetjänsten svarade ${res.status}`);
  return res;
}

function sameKey(a: ArrayBuffer | null | undefined, b: Uint8Array): boolean {
  if (!a) return false;
  const bytes = new Uint8Array(a);
  return bytes.length === b.length && bytes.every((v, i) => v === b[i]);
}

async function subscribe(workdays: number[]): Promise<void> {
  const { key } = (await (await call('GET', '/nyckel')).json()) as { key: string };
  const applicationServerKey = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
  const registration = await navigator.serviceWorker.ready;
  let sub = await registration.pushManager.getSubscription();
  if (sub && !sameKey(sub.options.applicationServerKey, applicationServerKey)) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey });
  await call('PUT', '/prenumeration', { ...sub.toJSON(), workdays });
}

async function unsubscribe(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const sub = await registration?.pushManager?.getSubscription();
  if (!sub) return;
  // Tjänsten först: om det misslyckas finns prenumerationen kvar och nästa start försöker igen.
  await call('DELETE', '/prenumeration', { endpoint: sub.endpoint });
  await sub.unsubscribe();
}

// Åtgärder körs en i taget, så att snabba tryck av och på alltid slutar i det senast valda läget.
let queue: Promise<unknown> = Promise.resolve();
function inOrder<T>(fn: () => Promise<T>): Promise<T> {
  const next = queue.then(fn);
  queue = next.catch(() => undefined);
  return next;
}

/** Måste anropas direkt från ett tryck, annars visar iOS inte frågan om notiser. */
export async function enableReminders(workdays: number[]): Promise<EnableResult> {
  if ((await Notification.requestPermission()) !== 'granted') return 'denied';
  return inOrder(async () => {
    try {
      await subscribe(workdays);
      localStorage.setItem(FLAG, '1');
      return 'on';
    } catch (err) {
      console.error(err);
      return 'failed';
    }
  });
}

/** Returnerar falskt om avstängningen inte nådde fram än. Den görs då klar nästa gång appen öppnas med internet. */
export async function disableReminders(): Promise<boolean> {
  localStorage.removeItem(FLAG);
  return inOrder(async () => {
    try {
      await unsubscribe();
      return true;
    } catch (err) {
      console.error(err);
      return false;
    }
  });
}

/**
 * Körs vid start och när arbetsdagarna ändras. Förnyar en prenumeration som iOS har tappat,
 * uppdaterar arbetsdagarna och slutför en avstängning som gjordes offline.
 */
export async function syncReminders(workdays: number[]): Promise<void> {
  if (!remindersConfigured || reminderSupport() !== 'ok' || !navigator.onLine) return;
  await inOrder(() => (remindersOn() ? subscribe(workdays) : unsubscribe())).catch((err) => console.error(err));
}

export async function sendTestReminder(): Promise<boolean> {
  try {
    const registration = await navigator.serviceWorker.ready;
    const sub = await registration.pushManager.getSubscription();
    if (!sub) return false;
    await call('POST', '/test', { endpoint: sub.endpoint });
    return true;
  } catch (err) {
    console.error(err);
    return false;
  }
}

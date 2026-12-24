/**
 * Skickar påminnelsen kl. 17.00 svensk tid. Körs som en Cloudflare Worker.
 *
 * Det enda som sparas är telefonens notisadress och vilka veckodagar som är arbetsdagar.
 * Tidrapporterna finns bara i telefonen och skickas aldrig hit.
 */
import { shouldRemind } from './schedule';
import { createVapidKey, publicKeyOf, sendPush, type PushTarget } from './webpush';

interface Subscription extends PushTarget {
  workdays: number[];
}

interface Storage {
  get<T>(key: string): Promise<T | undefined>;
  put(key: string, value: unknown): Promise<void>;
  delete(key: string): Promise<boolean>;
  list<T>(options: { prefix: string }): Promise<Map<string, T>>;
}

interface Env {
  APP_URL: string;
  REGISTER: {
    idFromName(name: string): unknown;
    get(id: unknown): { fetch(request: Request | string, init?: RequestInit): Promise<Response> };
  };
}

/** Bara webbläsarnas egna notistjänster godtas, så att tjänsten inte kan användas för att anropa andra adresser. */
const PUSH_HOSTS = /^(?:[a-z0-9-]+\.)*(?:push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;
const MAX_SUBSCRIPTIONS = 40;
const TTL_SECONDS = 4 * 3600;

function isPushEndpoint(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > 1000) return false;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.port && PUSH_HOSTS.test(url.hostname);
  } catch {
    return false;
  }
}

export function parseSubscription(input: unknown): Subscription | null {
  const { endpoint, keys, workdays } = (input ?? {}) as Partial<Subscription>;
  if (!isPushEndpoint(endpoint)) return null;
  if (!/^[\w-]{87}$/.test(String(keys?.p256dh)) || !/^[\w-]{22}$/.test(String(keys?.auth))) return null;
  if (!Array.isArray(workdays) || workdays.length > 7 || !workdays.every((d) => Number.isInteger(d) && d >= 1 && d <= 7)) return null;
  return { endpoint, keys: { p256dh: keys!.p256dh, auth: keys!.auth }, workdays };
}

/** Deklarativt format (iOS 18.4+) som telefonen kan visa även om appens service worker inte startar. */
function message(appUrl: string, title: string, body: string): string {
  return JSON.stringify({
    web_push: 8030,
    notification: { title, body, lang: 'sv-SE', navigate: appUrl, tag: 'paminnelse' },
  });
}

/** Håller prenumerationerna och notisnyckeln. Det finns en enda instans, så att skrivningar aldrig krockar. */
export class Register {
  constructor(
    private state: { storage: Storage; blockConcurrencyWhile<T>(fn: () => Promise<T>): Promise<T> },
    private env: Env,
  ) {}

  private vapidKey(): Promise<JsonWebKey> {
    return this.state.blockConcurrencyWhile(async () => {
      const saved = await this.state.storage.get<JsonWebKey>('vapid');
      if (saved) return saved;
      const created = await createVapidKey();
      await this.state.storage.put('vapid', created);
      return created;
    });
  }

  private async send(sub: Subscription, title: string, body: string): Promise<boolean> {
    const payload = message(this.env.APP_URL, title, body);
    const key = await this.vapidKey();
    for (let attempt = 0; attempt < 3; attempt++) {
      if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, attempt * 2000));
      try {
        const res = await sendPush(sub, payload, key, this.env.APP_URL, TTL_SECONDS);
        if (res.ok) return true;
        console.error(`Notistjänsten svarade ${res.status}: ${(await res.text()).slice(0, 200)}`);
        if (res.status === 404 || res.status === 410) {
          await this.state.storage.delete(`sub:${sub.endpoint}`);
          return false;
        }
        if (res.status !== 429 && res.status < 500) return false;
      } catch (err) {
        console.error('Notistjänsten kunde inte nås', err);
      }
    }
    return false;
  }

  async fetch(request: Request): Promise<Response> {
    const { storage } = this.state;
    const path = new URL(request.url).pathname;

    if (request.method === 'GET' && path === '/nyckel') {
      return Response.json({ key: publicKeyOf(await this.vapidKey()) });
    }

    const input: unknown = await request.json().catch(() => null);

    if (request.method === 'POST' && path === '/skicka') {
      const now = new Date((input as { time: number }).time);
      const subs = [...(await storage.list<Subscription>({ prefix: 'sub:' })).values()].filter((s) => shouldRemind(now, s.workdays));
      await Promise.all(subs.map((s) => this.send(s, 'Dags att skriva dina tider', 'Registrera dagens arbete innan du glömmer det.')));
      return Response.json({ count: subs.length });
    }

    if (request.method === 'PUT' && path === '/prenumeration') {
      const sub = parseSubscription(input);
      if (!sub) return new Response('Ogiltig prenumeration', { status: 400 });
      const key = `sub:${sub.endpoint}`;
      if (!(await storage.get(key)) && (await storage.list({ prefix: 'sub:' })).size >= MAX_SUBSCRIPTIONS) {
        return new Response('Fullt', { status: 507 });
      }
      await storage.put(key, sub);
      return new Response(null, { status: 204 });
    }

    const endpoint = (input as { endpoint?: unknown } | null)?.endpoint;
    if (!isPushEndpoint(endpoint)) return new Response('Hittades inte', { status: 404 });

    if (request.method === 'DELETE' && path === '/prenumeration') {
      await storage.delete(`sub:${endpoint}`);
      return new Response(null, { status: 204 });
    }
    if (request.method === 'POST' && path === '/test') {
      const sub = await storage.get<Subscription>(`sub:${endpoint}`);
      if (!sub) return new Response('Hittades inte', { status: 404 });
      const ok = await this.send(sub, 'Notiserna fungerar', 'Du får en påminnelse kl. 17.00 på dina arbetsdagar.');
      return new Response(null, { status: ok ? 204 : 502 });
    }
    return new Response('Hittades inte', { status: 404 });
  }
}

const register = (env: Env) => env.REGISTER.get(env.REGISTER.idFromName('register'));

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = new URL(env.APP_URL).origin;
    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const path = new URL(request.url).pathname;
    // /skicka är bara till för schemat nedan och nås aldrig utifrån.
    if (request.headers.get('Origin') !== origin || !['/nyckel', '/prenumeration', '/test'].includes(path)) {
      return new Response('Hittades inte', { status: 404, headers: cors });
    }
    const res = await register(env).fetch(request);
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    return new Response(res.body, { status: res.status, headers });
  },

  async scheduled(event: { scheduledTime: number }, env: Env): Promise<void> {
    await register(env).fetch('https://register/skicka', { method: 'POST', body: JSON.stringify({ time: event.scheduledTime }) });
  },
};

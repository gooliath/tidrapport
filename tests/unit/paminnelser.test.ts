// @vitest-environment node
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { shouldRemind, swedishTime } from '../../paminnelser/schedule';
import { createVapidKey, encryptPayload, fromBase64Url, publicKeyOf, vapidHeader } from '../../paminnelser/webpush';
import { parseSubscription } from '../../paminnelser/worker';

const WEEKDAYS = [1, 2, 3, 4, 5];

describe('tidpunkt', () => {
  it('kl. 17 svensk tid både sommar och vinter, och bara en gång per dag', () => {
    expect(shouldRemind(new Date('2027-02-10T16:00:00Z'), WEEKDAYS)).toBe(true);
    expect(shouldRemind(new Date('2027-02-10T15:00:00Z'), WEEKDAYS)).toBe(false);
    expect(shouldRemind(new Date('2027-07-07T15:00:00Z'), WEEKDAYS)).toBe(true);
    expect(shouldRemind(new Date('2027-07-07T16:00:00Z'), WEEKDAYS)).toBe(false);
  });
  it('inte på helger eller röda dagar', () => {
    expect(shouldRemind(new Date('2027-02-13T16:00:00Z'), WEEKDAYS)).toBe(false);
    expect(shouldRemind(new Date('2026-12-25T16:00:00Z'), WEEKDAYS)).toBe(false);
  });
  it('räknar datum i svensk tid', () => {
    expect(swedishTime(new Date('2026-12-31T23:30:00Z'))).toEqual({ date: '2027-01-01', hour: 0 });
  });
});

describe('web push', () => {
  it('mottagaren kan dekryptera innehållet (RFC 8291)', async () => {
    const phone = createECDH('prime256v1');
    const phonePublic = phone.generateKeys();
    const auth = randomBytes(16);
    const text = 'Dags att skriva dina tider – åäö';
    const body = Buffer.from(await encryptPayload(text, { p256dh: phonePublic.toString('base64url'), auth: auth.toString('base64url') }));

    const salt = body.subarray(0, 16);
    expect(body.readUInt32BE(16)).toBe(4096);
    const sender = body.subarray(21, 21 + body[20]);
    const cipher = body.subarray(21 + body[20]);
    const derive = (key: Uint8Array, s: Uint8Array, info: Uint8Array, n: number) => Buffer.from(hkdfSync('sha256', key, s, info, n));
    const secret = derive(phone.computeSecret(sender), auth, Buffer.concat([Buffer.from('WebPush: info\0'), phonePublic, sender]), 32);
    const key = derive(secret, salt, Buffer.from('Content-Encoding: aes128gcm\0'), 16);
    const nonce = derive(secret, salt, Buffer.from('Content-Encoding: nonce\0'), 12);
    const decipher = createDecipheriv('aes-128-gcm', key, nonce);
    decipher.setAuthTag(cipher.subarray(-16));
    const plain = Buffer.concat([decipher.update(cipher.subarray(0, -16)), decipher.final()]);
    expect(plain.at(-1)).toBe(2);
    expect(plain.subarray(0, -1).toString()).toBe(text);
  });

  it('VAPID-signaturen är giltig för rätt mottagare', async () => {
    const jwk = await createVapidKey();
    const header = await vapidHeader('https://web.push.apple.com/abc', jwk, 'https://example.com/', 0);
    const [, token, k] = header.match(/^vapid t=(.+), k=(.+)$/)!;
    expect(k).toBe(publicKeyOf(jwk));
    const [head, claims, signature] = token.split('.');
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ aud: 'https://web.push.apple.com', exp: 43200, sub: 'https://example.com/' });
    const key = await crypto.subtle.importKey('raw', fromBase64Url(k), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
    expect(
      await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, fromBase64Url(signature), new TextEncoder().encode(`${head}.${claims}`)),
    ).toBe(true);
  });
});

describe('prenumerationer', () => {
  const valid = { endpoint: 'https://web.push.apple.com/abc', keys: { p256dh: 'B'.repeat(87), auth: 'a'.repeat(22) }, workdays: WEEKDAYS };
  it('godtar en giltig', () => expect(parseSubscription(valid)).toEqual(valid));
  it.each([
    ['okänd adress', { ...valid, endpoint: 'https://example.com/abc' }],
    ['liknande adress', { ...valid, endpoint: 'https://evilpush.apple.com.example.com/' }],
    ['okrypterad adress', { ...valid, endpoint: 'http://web.push.apple.com/abc' }],
    ['saknade nycklar', { ...valid, keys: undefined }],
    ['ogiltiga dagar', { ...valid, workdays: [0, 8] }],
    ['tomt', null],
  ])('avvisar %s', (_name, input) => expect(parseSubscription(input)).toBeNull());
});

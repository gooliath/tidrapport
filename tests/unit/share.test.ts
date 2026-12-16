import { describe, expect, it } from 'vitest';
import { mailtoUrl, smsUrl } from '../../src/lib/share';

describe('delningslänkar', () => {
  const text = 'TIDRAPPORT – VECKA 51, 2026\n\nMåndag 14/12\n8 timmar & mer';
  it('e-post kodar ämne och brödtext med radbrytningar och å, ä, ö', () => {
    const url = mailtoUrl('Tidrapport – vecka 51, 2026', text);
    expect(url.startsWith('mailto:?subject=Tidrapport%20%E2%80%93%20vecka%2051%2C%202026&body=')).toBe(true);
    expect(decodeURIComponent(url.split('&body=')[1])).toBe(text);
  });

  it('SMS använder iOS-formatet på iPhone', () => {
    const ios = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15';
    expect(smsUrl('Hej å', ios)).toBe('sms:&body=Hej%20%C3%A5');
    expect(smsUrl('Hej', 'Mozilla/5.0 (Linux; Android 14)')).toBe('sms:?body=Hej');
  });
});

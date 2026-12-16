/**
 * Delning och nedladdning. Använder Web Share API där det stöds och faller annars
 * tillbaka på urklipp, mailto:, sms: och vanlig filnedladdning.
 */

export type ShareResult = 'shared' | 'downloaded' | 'copied' | 'cancelled' | 'opened';

export function canShareText(): boolean {
  return typeof navigator !== 'undefined' && typeof navigator.share === 'function';
}

export function canShareFiles(file?: File): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') return false;
  const probe = file ?? new File(['x'], 'x.txt', { type: 'text/plain' });
  try {
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

function isAbort(err: unknown): boolean {
  return err instanceof DOMException && err.name === 'AbortError';
}

export async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* faller tillbaka nedan */
  }
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  ta.style.top = '0';
  document.body.appendChild(ta);
  ta.select();
  ta.setSelectionRange(0, text.length);
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  ta.remove();
  return ok;
}

export async function shareText(text: string, title: string): Promise<ShareResult> {
  if (canShareText()) {
    try {
      await navigator.share({ title, text });
      return 'shared';
    } catch (err) {
      if (isAbort(err)) return 'cancelled';
    }
  }
  return (await copyText(text)) ? 'copied' : 'cancelled';
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Delar en fil via delningsmenyn (t.ex. "Spara i Filer") eller laddar ner den. */
export async function shareFile(blob: Blob, filename: string, title: string): Promise<ShareResult> {
  const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
  if (canShareFiles(file)) {
    try {
      await navigator.share({ files: [file], title });
      return 'shared';
    } catch (err) {
      if (isAbort(err)) return 'cancelled';
    }
  }
  downloadBlob(blob, filename);
  return 'downloaded';
}

export function mailtoUrl(subject: string, body: string, to = ''): string {
  return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

/** iOS använder "sms:&body=", övriga plattformar "sms:?body=". */
export function smsUrl(body: string, ua: string = typeof navigator !== 'undefined' ? navigator.userAgent : ''): string {
  const ios = /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && typeof document !== 'undefined' && 'ontouchend' in document);
  return `sms:${ios ? '&' : '?'}body=${encodeURIComponent(body)}`;
}

export function openUrl(url: string): void {
  window.location.href = url;
}

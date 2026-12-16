// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { buildPdf } from '../../src/lib/pdf';
import { buildReportModel } from '../../src/lib/report';
import { entry, project } from './fixtures';

describe('PDF-export', () => {
  it('genererar en giltig PDF lokalt, även med många sidor', async () => {
    const p = project('Villa Åkesson');
    const entries = Array.from({ length: 80 }, (_, i) =>
      entry(`2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, p, 'Monterat väggar, gipsat tak och sågat passbitar till fönstersmygar. '.repeat(2), 450, { note: 'Övrigt' }),
    );
    const opts = { includeNotes: true, includeCustomer: true, nameLine: 'Patrik Gustavsson' };
    const model = buildReportModel(entries, [p], { range: { from: '2026-01-01', to: '2026-12-31' }, projectIds: [], onlyUnreported: false }, opts);
    const blob = buildPdf(model, opts);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const head = new TextDecoder().decode(bytes.slice(0, 5));
    expect(head).toBe('%PDF-');
    expect(blob.size).toBeGreaterThan(3000);
    const text = new TextDecoder('latin1').decode(bytes);
    expect((text.match(/\/Type \/Page\b/g) ?? []).length).toBeGreaterThan(2);
  });
});

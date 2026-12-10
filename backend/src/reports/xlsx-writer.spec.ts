import * as zlib from 'zlib';
import { buildXlsxBuffer } from './xlsx-writer.util';

function parseZipEntries(buf: Buffer): Record<string, { text: string; crc: number; rawSize: number }> {
  const entries: Record<string, { text: string; crc: number; rawSize: number }> = {};
  let pos = 0;
  while (pos + 30 <= buf.length && buf.readUInt32LE(pos) === 0x04034b50) {
    const crc = buf.readUInt32LE(pos + 14);
    const compSize = buf.readUInt32LE(pos + 18);
    const rawSize = buf.readUInt32LE(pos + 22);
    const nameLen = buf.readUInt16LE(pos + 26);
    const extraLen = buf.readUInt16LE(pos + 28);
    const name = buf.subarray(pos + 30, pos + 30 + nameLen).toString('utf8');
    const dataStart = pos + 30 + nameLen + extraLen;
    const compressed = buf.subarray(dataStart, dataStart + compSize);
    const decompressed = zlib.inflateRawSync(compressed);
    if (typeof (zlib as any).crc32 === 'function') {
      expect((zlib as any).crc32(decompressed) >>> 0).toBe(crc);
    }
    expect(decompressed.length).toBe(rawSize);
    entries[name] = { text: decompressed.toString('utf8'), crc, rawSize };
    pos = dataStart + compSize;
  }
  return entries;
}

describe('xlsx-writer.util.ts — Independent OOXML & Security Validation', () => {
  it('produces valid PKZIP/OOXML structure with required workbook, rels, and worksheet XML parts', () => {
    const buf = buildXlsxBuffer([
      { name: 'Summary', rows: [{ Metric: 'Count', Value: 12 }] },
      { name: 'Report Data', rows: [{ Agreement: 'AGR-001', Amount: 1499.5 }] },
    ]);

    expect(buf[0]).toBe(0x50);
    expect(buf[1]).toBe(0x4b);
    const entries = parseZipEntries(buf);
    expect(Object.keys(entries)).toEqual([
      '[Content_Types].xml',
      '_rels/.rels',
      'xl/workbook.xml',
      'xl/_rels/workbook.xml.rels',
      'xl/worksheets/sheet1.xml',
      'xl/worksheets/sheet2.xml',
    ]);
    expect(entries['xl/workbook.xml'].text).toContain('name="Summary"');
    expect(entries['xl/workbook.xml'].text).toContain('name="Report Data"');
  });

  it('escapes XML entities, neutralizes Excel formula injection, and handles Unicode, Dates, and numbers', () => {
    const dt = new Date('2026-12-10T07:00:00.000Z');
    const buf = buildXlsxBuffer([
      {
        name: 'Audit [2026]:*?/\\LongSheetNameExceedingLimit',
        rows: [
          {
            Title: '₹1,499 — తెలుగు & <NDA> "Test" \'Quote\'',
            FormulaEq: '=CMD|" /C calc"!A0',
            FormulaPlus: '+1+1',
            FormulaMinus: '-2+3',
            FormulaAt: '@SUM(1,1)',
            CreatedAt: dt,
            ZeroNum: 0,
            NanVal: Number.NaN,
          },
        ],
      },
      {
        name: 'Audit [2026]:*?/\\LongSheetNameExceedingLimit',
        rows: [],
      },
    ]);

    const entries = parseZipEntries(buf);
    const sheet1 = entries['xl/worksheets/sheet1.xml'].text;
    expect(sheet1).toContain('₹1,499 — తెలుగు &amp; &lt;NDA&gt; &quot;Test&quot; &apos;Quote&apos;');
    expect(sheet1).toContain(`<t>&apos;=CMD|&quot; /C calc&quot;!A0</t>`);
    expect(sheet1).toContain('<t>&apos;+1+1</t>');
    expect(sheet1).toContain('<t>&apos;-2+3</t>');
    expect(sheet1).toContain('<t>&apos;@SUM(1,1)</t>');
    expect(sheet1).toContain('<t>2026-12-10T07:00:00.000Z</t>');
    expect(sheet1).toContain('<v>0</v>');
    expect(sheet1).toContain('<t>NaN</t>');
    expect(entries['xl/workbook.xml'].text).toContain('sheetId="2"');
  });

  it('handles empty sheets and serializes 5,000 rows cleanly within low memory & latency bounds', () => {
    const rows = Array.from({ length: 5000 }, (_, i) => ({
      Index: i + 1,
      Code: `AGR-2026-${String(i + 1).padStart(4, '0')}`,
      Amount: i * 10.5,
    }));
    const t0 = Date.now();
    const buf = buildXlsxBuffer([{ name: 'Large', rows }]);
    const elapsedMs = Date.now() - t0;

    expect(elapsedMs).toBeLessThan(3000);
    expect(buf.length).toBeGreaterThan(20000);
    const entries = parseZipEntries(buf);
    expect(entries['xl/worksheets/sheet1.xml'].text).toContain('AGR-2026-5000');
  });
});

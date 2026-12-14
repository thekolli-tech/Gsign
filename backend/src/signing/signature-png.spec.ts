import * as zlib from 'zlib';
import { PDFDocument } from 'pdf-lib';
import { PdfGeneratorService } from '../documents/pdf-generator.service';
import { validateSignaturePngBuffer } from './signature-png.util';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

export function createTestTransparentPng(width = 60, height = 24): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA (transparent)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < width; x++) {
      const idx = y * stride + 1 + x * 4;
      raw[idx] = 15;
      raw[idx + 1] = 23;
      raw[idx + 2] = 42;
      raw[idx + 3] = y > height / 2 ? 255 : 0; // half transparent, half opaque
    }
  }
  const idat = zlib.deflateSync(raw);
  return Buffer.concat([
    signature,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', idat),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

describe('Signature PNG Validation & PDF Embedding', () => {
  it('accepts a valid transparent RGBA PNG and preserves alpha metadata', () => {
    const png = createTestTransparentPng(120, 40);
    const meta = validateSignaturePngBuffer(png);
    expect(meta.width).toBe(120);
    expect(meta.height).toBe(40);
    expect(meta.hasAlpha).toBe(true);
    expect(meta.byteSize).toBe(png.length);
  });

  it('rejects non-PNG files, tiny 1x1 pixels, and polyglot trailing payloads', () => {
    expect(() => validateSignaturePngBuffer(Buffer.from('not-a-png-file'))).toThrow();
    expect(() => validateSignaturePngBuffer(createTestTransparentPng(1, 1))).toThrow();
    const withTrailing = Buffer.concat([createTestTransparentPng(60, 24), Buffer.from('<script>alert(1)</script>')]);
    expect(() => validateSignaturePngBuffer(withTrailing)).toThrow();
  });

  it('embeds uploaded transparent PNG signature into final signed PDF', async () => {
    const png = createTestTransparentPng(100, 32);
    const dataUrl = `data:image/png;base64,${png.toString('base64')}`;

    const basePdf = await PDFDocument.create();
    basePdf.addPage([595.28, 841.89]);
    const baseBytes = Buffer.from(await basePdf.save());

    const pdfService = new PdfGeneratorService();
    const signedPdf = await pdfService.overlayFieldsOnOriginalPdf({
      originalPdfBytes: baseBytes,
      agreement: {
        id: 'agr-1',
        agreement_number: 'AGR-2026-0001',
        template_type: 'Service Agreement',
        department: 'Legal',
        document_hash: 'abc123',
      },
      tenantName: 'Genemax IT Solutions',
      consents: [{ recipient_id: 'rec-1', accepted: true }],
      recipients: [
        {
          id: 'rec-1',
          name: 'Asha Rao',
          email: 'asha@example.com',
          signing_order: 1,
          sign_method: 'uploaded_png',
          status: 'SIGNED',
        },
      ],
      signatures: [
        {
          recipient_id: 'rec-1',
          signature_data_url: dataUrl,
          signed_at: new Date().toISOString(),
        },
      ],
      fields: [
        {
          id: 'sig-1',
          type: 'Signature',
          label: 'Authorized Signature',
          page: 1,
          x: 60,
          y: 75,
          width: 24,
          height: 8,
          assignedRecipientEmail: 'asha@example.com',
        },
      ],
    });

    expect(signedPdf.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(signedPdf.length).toBeGreaterThan(baseBytes.length);
  });
});

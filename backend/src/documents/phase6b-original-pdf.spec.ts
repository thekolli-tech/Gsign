import { BadRequestException } from '@nestjs/common';
import * as crypto from 'crypto';
import * as zlib from 'zlib';
import { PDFDocument, StandardFonts, degrees } from 'pdf-lib';
import { DocumentsService } from './documents.service';
import { PdfGeneratorService } from './pdf-generator.service';

function extractPdfText(pdfBytes: Buffer): string {
  const raw = pdfBytes.toString('latin1');
  const chunks: string[] = [];
  const regex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const streamBuf = Buffer.from(match[1], 'latin1');
    let text = match[1];
    try {
      text = zlib.inflateSync(streamBuf).toString('latin1');
    } catch {
      // keep raw
    }
    text = text.replace(/<([0-9A-Fa-f]+)>/g, (_, hex: string) =>
      Buffer.from(hex, 'hex').toString('latin1'),
    );
    chunks.push(text);
  }
  return chunks.join('\n');
}

describe('Phase 6B — Original PDF Upload, Coordinate Mapping & Signature Overlay', () => {
  const pdfService = new PdfGeneratorService();
  const samplePngDataUrl =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

  async function buildRealMultiPagePdf(): Promise<Buffer> {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);

    // Page 1: Portrait A4
    const p1 = doc.addPage([595.28, 841.89]);
    p1.drawText('ORIGINAL_PAGE_1_MASTER_CONTRACT', { x: 48, y: 780, size: 12, font });

    // Page 2: Landscape A4
    const p2 = doc.addPage([841.89, 595.28]);
    p2.drawText('ORIGINAL_PAGE_2_SCHEDULE_A', { x: 48, y: 540, size: 12, font });

    // Page 3: Portrait rotated 90 degrees
    const p3 = doc.addPage([595.28, 841.89]);
    p3.setRotation(degrees(90));
    p3.drawText('ORIGINAL_PAGE_3_ROTATED_90', { x: 48, y: 760, size: 12, font });

    return Buffer.from(await doc.save());
  }

  it('inspects multi-page original PDFs (portrait, landscape, rotated) and rejects corrupted or non-PDF files', async () => {
    const origBytes = await buildRealMultiPagePdf();
    const meta = await pdfService.inspectPdfBuffer(origBytes);
    expect(meta.pageCount).toBe(3);
    expect(meta.pages[0].orientation).toBe('portrait');
    expect(meta.pages[1].orientation).toBe('landscape');
    expect(meta.pages[2].rotation).toBe(90);
    expect(meta.pages[2].orientation).toBe('landscape');

    await expect(pdfService.inspectPdfBuffer(Buffer.from('not a pdf'))).rejects.toThrow(BadRequestException);
    await expect(pdfService.inspectPdfBuffer(Buffer.from('%PDF-1.7\ncorrupted-junk'))).rejects.toThrow(
      BadRequestException,
    );
  });

  it('maps normalized coordinates accurately across portrait, landscape, and rotated pages', () => {
    const portrait = pdfService.mapNormalizedRectToPdfPage({
      pageWidth: 600,
      pageHeight: 800,
      rotation: 0,
      xPct: 10,
      yPct: 10,
      widthPct: 20,
      heightPct: 10,
    });
    expect(portrait.x).toBeCloseTo(60);
    expect(portrait.y).toBeCloseTo(640);
    expect(portrait.width).toBeCloseTo(120);
    expect(portrait.height).toBeCloseTo(80);

    const rot90 = pdfService.mapNormalizedRectToPdfPage({
      pageWidth: 600,
      pageHeight: 800,
      rotation: 90,
      xPct: 10,
      yPct: 10,
      widthPct: 20,
      heightPct: 10,
    });
    expect(rot90.rotateAngle).toBe(90);
    expect(rot90.width).toBeCloseTo(160); // 20% of visual width (800)
    expect(rot90.height).toBeCloseTo(60); // 10% of visual height (600)
  });

  it('overlays multiple recipients across pages 1, 2, 3 onto original PDF while preserving original vector text and original hash', async () => {
    const origBytes = await buildRealMultiPagePdf();
    const origSha256 = crypto.createHash('sha256').update(origBytes).digest('hex');

    const signedBytes = await pdfService.overlayFieldsOnOriginalPdf({
      originalPdfBytes: origBytes,
      agreement: { agreement_number: 'AGR-2026-6B01', status: 'Completed' },
      tenantName: 'Acme Corp',
      recipients: [
        { id: 'r1', name: 'Alice', email: 'alice@acme.in', signing_order: 1, status: 'signed', sign_method: 'basic_drawn' },
        { id: 'r2', name: 'Bob', email: 'bob@vendor.in', signing_order: 2, status: 'signed', sign_method: 'otp_verified' },
      ],
      signatures: [
        { recipient_id: 'r1', signature_data_url: samplePngDataUrl, signed_at: '2026-03-10T10:00:00Z' },
        { recipient_id: 'r2', signature_data_url: samplePngDataUrl, signed_at: '2026-03-10T11:00:00Z' },
      ],
      consents: [],
      fields: [
        { id: 'f1', type: 'Signature', label: 'Alice Sign', page: 1, x: 10, y: 75, width: 30, height: 10, assignedRecipientEmail: 'alice@acme.in', value: 'Alice' },
        { id: 'f2', type: 'Text Input', label: 'Bob Ref', page: 2, x: 15, y: 65, width: 28, height: 8, assignedRecipientEmail: 'bob@vendor.in', value: 'VENDOR-REF-99' },
        { id: 'f3', type: 'Checkbox', label: 'Page 3 Ack', page: 3, x: 20, y: 50, width: 28, height: 7, assignedRecipientEmail: 'bob@vendor.in', value: 'true' },
      ],
    });

    // Original buffer hash must remain completely unchanged
    expect(crypto.createHash('sha256').update(origBytes).digest('hex')).toBe(origSha256);
    // Final PDF must open cleanly in pdf-lib and retain all 3 original pages + text + overlaid fields
    const reloaded = await PDFDocument.load(signedBytes);
    expect(reloaded.getPageCount()).toBe(3);

    const text = extractPdfText(signedBytes);
    expect(text).toContain('ORIGINAL_PAGE_1_MASTER_CONTRACT');
    expect(text).toContain('ORIGINAL_PAGE_2_SCHEDULE_A');
    expect(text).toContain('ORIGINAL_PAGE_3_ROTATED_90');
    expect(text).toContain('VENDOR-REF-99');
    expect(text).toContain('[x] Checked');
  });

  it('uses original PDF bytes for Partially signed downloads and serves kind=original via DocumentsService', async () => {
    const origBytes = await buildRealMultiPagePdf();
    const origSha256 = crypto.createHash('sha256').update(origBytes).digest('hex');

    const dbMock: any = {
      executeWithTenantContext: jest.fn(async (_tid: string, fn: (c: any) => Promise<any>) =>
        fn({
          query: jest.fn(async (sql: string) => {
            if (sql.includes('FROM agreements')) {
              return {
                rows: [{
                  id: 'agr-1',
                  agreement_number: 'AGR-2026-6B02',
                  status: 'Partially signed',
                  document_hash: origSha256,
                  fields: [{
                    id: 'f-sig-alice',
                    type: 'Signature',
                    label: 'Alice Signature',
                    page: 1,
                    x: 10,
                    y: 75,
                    width: 32,
                    height: 10,
                    assignedRecipientEmail: 'alice@acme.in',
                  }],
                }],
              };
            }
            if (sql.includes('FROM document_versions')) {
              return {
                rows: [
                  {
                    version_id: 'v-orig',
                    document_id: 'd-orig',
                    file_name: 'master.pdf',
                    mime_type: 'application/pdf',
                    sha256_hash: origSha256,
                    storage_provider: 'local',
                    storage_bucket: 'gsign-private',
                    storage_key: 'tenant/agr/master.pdf',
                  },
                ],
              };
            }
            if (sql.includes('FROM tenants')) return { rows: [{ name: 'Acme Corp' }] };
            if (sql.includes('FROM signing_recipients')) {
              return {
                rows: [
                  { id: 'r1', name: 'Alice', email: 'alice@acme.in', signing_order: 1, status: 'signed', sign_method: 'basic_drawn' },
                  { id: 'r2', name: 'Bob', email: 'bob@vendor.in', signing_order: 2, status: 'PENDING', sign_method: 'otp_verified' },
                ],
              };
            }
            if (sql.includes('FROM signature_records')) {
              return { rows: [{ recipient_id: 'r1', signature_data_url: samplePngDataUrl, signed_at: '2026-03-10T10:00:00Z' }] };
            }
            return { rows: [] };
          }),
        }),
      ),
    };

    const storageMock: any = { getPrivateObjectBuffer: jest.fn(async () => origBytes) };
    const docService = new DocumentsService(dbMock, storageMock, pdfService);

    // 1. Original preview download preserves exact original SHA-256
    const origDl = await docService.prepareRecipientDocumentDownload({
      tenantId: 't-1',
      agreementId: 'agr-1',
      signingRequestId: 'req-1',
      recipientEmail: 'alice@acme.in',
      kind: 'original',
    });
    expect(origDl.sha256Hash).toBe(origSha256);
    expect(origDl.buffer.equals(origBytes)).toBe(true);

    // 2. Partial signed download overlays Alice's signature onto original PDF without marking Completed
    const partialDl = await docService.prepareRecipientDocumentDownload({
      tenantId: 't-1',
      agreementId: 'agr-1',
      signingRequestId: 'req-1',
      recipientEmail: 'alice@acme.in',
      kind: 'signed_pdf',
    });
    expect(partialDl.documentStatus).toBe('Partially signed');
    expect(partialDl.sha256Hash).toBe(crypto.createHash('sha256').update(partialDl.buffer).digest('hex'));
    const partialText = extractPdfText(partialDl.buffer);
    expect(partialText).toContain('ORIGINAL_PAGE_1_MASTER_CONTRACT');
    expect(partialText).toContain('Alice Signature:');
  });

  it('rejects missing Signature field coordinates instead of silent fallback', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([595, 842]);
    const origBytes = Buffer.from(await doc.save());

    await expect(
      pdfService.overlayFieldsOnOriginalPdf({
        originalPdfBytes: origBytes,
        agreement: { agreement_number: 'AGR-2026-6B1-ERR', status: 'Completed' },
        tenantName: 'Acme Corp',
        recipients: [
          { id: 'r1', name: 'Alice', email: 'alice@acme.in', signing_order: 1, status: 'signed', sign_method: 'basic_drawn' },
        ],
        signatures: [
          { recipient_id: 'r1', signature_data_url: samplePngDataUrl, signed_at: '2026-03-10T10:00:00Z' },
        ],
        consents: [],
        fields: [
          { id: 'f-txt', type: 'Text Input', label: 'Notes', page: 1, x: 10, y: 20, width: 30, height: 6 },
        ],
      }),
    ).rejects.toThrow(/requires explicit Signature field coordinates/i);
  });

  it('maps Letter portrait/landscape, 180/270 deg rotations, boundary rects, narrow text, and multi-recipient signatures', async () => {
    const doc = await PDFDocument.create();
    // Page 1: Letter portrait (612 x 792), 0 deg
    doc.addPage([612, 792]);
    // Page 2: Letter landscape (792 x 612), 180 deg
    const p2 = doc.addPage([792, 612]);
    p2.setRotation(degrees(180));
    // Page 3: A4 portrait (595 x 842), 270 deg
    const p3 = doc.addPage([595, 842]);
    p3.setRotation(degrees(270));
    const origBytes = Buffer.from(await doc.save());

    // Verify 180° and 270° boundary mappings
    const mapped180 = pdfService.mapNormalizedRectToPdfPage({
      pageWidth: 792,
      pageHeight: 612,
      rotation: 180,
      xPct: 0,
      yPct: 0,
      widthPct: 20,
      heightPct: 10,
    });
    expect(mapped180.rotateAngle).toBe(180);
    expect(mapped180.x).toBeCloseTo(792, 1);
    expect(mapped180.y).toBeCloseTo(61.2, 1);

    const mapped270 = pdfService.mapNormalizedRectToPdfPage({
      pageWidth: 595,
      pageHeight: 842,
      rotation: 270,
      xPct: 80,
      yPct: 90,
      widthPct: 20,
      heightPct: 10,
    });
    expect(mapped270.rotateAngle).toBe(270);
    expect(mapped270.x).toBeCloseTo(0, 1);
    expect(mapped270.y).toBeCloseTo(168.4, 1);

    // Overlay multi-recipient signatures + narrow text field
    const signedBytes = await pdfService.overlayFieldsOnOriginalPdf({
      originalPdfBytes: origBytes,
      agreement: { agreement_number: 'AGR-2026-6B1-MULTI', status: 'Completed' },
      tenantName: 'Acme Corp',
      recipients: [
        { id: 'r1', name: 'Alice', email: 'alice@acme.in', signing_order: 1, status: 'signed', sign_method: 'basic_drawn' },
        { id: 'r2', name: 'Bob', email: 'bob@vendor.in', signing_order: 2, status: 'signed', sign_method: 'otp_verified' },
      ],
      signatures: [
        { recipient_id: 'r1', signature_data_url: samplePngDataUrl, signed_at: '2026-03-10T10:00:00Z' },
        { recipient_id: 'r2', signature_data_url: samplePngDataUrl, signed_at: '2026-03-10T11:00:00Z' },
      ],
      consents: [],
      fields: [
        { id: 'f-s1', type: 'Signature', label: 'Party A Sign', page: 1, x: 5, y: 80, width: 28, height: 8, assignedRecipientEmail: 'alice@acme.in' },
        { id: 'f-s2', type: 'Signature', label: 'Party B Sign', page: 2, x: 10, y: 75, width: 28, height: 8, assignedRecipientEmail: 'bob@vendor.in' },
        { id: 'f-txt', type: 'Text Input', label: 'Code', page: 3, x: 10, y: 20, width: 10, height: 5, value: 'VERY-LONG-REFERENCE-IDENTIFIER-VALUE-THAT-MUST-TRUNCATE' },
      ],
    });

    const signedDoc = await PDFDocument.load(signedBytes);
    expect(signedDoc.getPageCount()).toBe(3);
    const text = extractPdfText(signedBytes);
    expect(text).toContain('Party A Sign:');
    expect(text).toContain('Party B Sign:');
    // Narrow box should truncate with ellipsis rather than overflowing full string
    expect(text).toContain('VERY-LONG-REF...');
    expect(text).not.toContain('VERY-LONG-REFERENCE-IDENTIFIER-VALUE-THAT-MUST-TRUNCATE');
  });
});

import { BadRequestException } from '@nestjs/common';
import * as mammoth from 'mammoth';

export interface ProcessedAiAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  kind: 'pdf' | 'image' | 'text';
  sizeBytes: number;
  extractedText?: string;
  dataUrl?: string;
}

const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
const MAX_TEXT_CHARS = 40000;

function isMostlyPrintableUtf8(buf: Buffer): boolean {
  const text = buf.toString('utf8');
  if (text.includes('\u0000')) return false;
  return true;
}

export async function validateAndProcessAiAttachment(file: {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}): Promise<ProcessedAiAttachment> {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException('Uploaded file is empty.');
  }
  if (file.size > MAX_ATTACHMENT_BYTES || file.buffer.length > MAX_ATTACHMENT_BYTES) {
    throw new BadRequestException('File exceeds maximum allowed size of 10 MB.');
  }

  const name = (file.originalname || 'attachment').trim();
  const lower = name.toLowerCase();
  const buf = file.buffer;

  // 1. PDF (%PDF-)
  if (lower.endsWith('.pdf') || file.mimetype === 'application/pdf') {
    if (!buf.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
      throw new BadRequestException('Invalid PDF file: failed magic-byte validation.');
    }
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: name,
      mimeType: 'application/pdf',
      kind: 'pdf',
      sizeBytes: buf.length,
      dataUrl: `data:application/pdf;base64,${buf.toString('base64')}`,
    };
  }

  // 2. Images (PNG, JPEG, WEBP)
  if (lower.endsWith('.png') || file.mimetype === 'image/png') {
    const isPng = buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
    if (!isPng) throw new BadRequestException('Invalid PNG image file.');
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: name,
      mimeType: 'image/png',
      kind: 'image',
      sizeBytes: buf.length,
      dataUrl: `data:image/png;base64,${buf.toString('base64')}`,
    };
  }

  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg') || file.mimetype === 'image/jpeg') {
    const isJpg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    if (!isJpg) throw new BadRequestException('Invalid JPEG image file.');
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: name,
      mimeType: 'image/jpeg',
      kind: 'image',
      sizeBytes: buf.length,
      dataUrl: `data:image/jpeg;base64,${buf.toString('base64')}`,
    };
  }

  if (lower.endsWith('.webp') || file.mimetype === 'image/webp') {
    const isWebp =
      buf.length >= 12 &&
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP';
    if (!isWebp) throw new BadRequestException('Invalid WEBP image file.');
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: name,
      mimeType: 'image/webp',
      kind: 'image',
      sizeBytes: buf.length,
      dataUrl: `data:image/webp;base64,${buf.toString('base64')}`,
    };
  }

  // 3. DOCX (ZIP magic PK\x03\x04 + mammoth text extraction)
  if (
    lower.endsWith('.docx') ||
    file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    const isZip = buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4b && buf[2] === 0x03 && buf[3] === 0x04;
    if (!isZip) {
      throw new BadRequestException('Invalid DOCX file: failed magic-byte validation.');
    }
    const result = await mammoth.extractRawText({ buffer: buf });
    const text = String(result.value || '').trim().slice(0, MAX_TEXT_CHARS);
    if (!text) {
      throw new BadRequestException('DOCX file contains no readable text.');
    }
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: name,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      kind: 'text',
      sizeBytes: buf.length,
      extractedText: text,
    };
  }

  // 4. TXT / CSV
  if (
    lower.endsWith('.txt') ||
    lower.endsWith('.csv') ||
    file.mimetype === 'text/plain' ||
    file.mimetype === 'text/csv'
  ) {
    if (!isMostlyPrintableUtf8(buf)) {
      throw new BadRequestException('Invalid text/CSV file encoding.');
    }
    const text = buf.toString('utf8').trim().slice(0, MAX_TEXT_CHARS);
    return {
      id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      fileName: name,
      mimeType: lower.endsWith('.csv') ? 'text/csv' : 'text/plain',
      kind: 'text',
      sizeBytes: buf.length,
      extractedText: text,
    };
  }

  throw new BadRequestException(
    'Unsupported file format. Supported formats: PDF, DOCX, TXT, CSV, PNG, JPEG, WEBP.',
  );
}

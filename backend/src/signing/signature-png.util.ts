import { BadRequestException } from '@nestjs/common';

export const MAX_SIGNATURE_PNG_BYTES = 2 * 1024 * 1024; // 2 MB
export const MIN_SIGNATURE_PNG_WIDTH = 20;
export const MAX_SIGNATURE_PNG_WIDTH = 4000;
export const MIN_SIGNATURE_PNG_HEIGHT = 10;
export const MAX_SIGNATURE_PNG_HEIGHT = 2000;

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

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

export interface ValidatedPngMetadata {
  width: number;
  height: number;
  bitDepth: number;
  colorType: number;
  hasAlpha: boolean;
  byteSize: number;
}

/**
 * Strictly validates a PNG buffer: magic bytes, IHDR dimensions, color type,
 * chunk framing, presence of IDAT & IEND, and absence of trailing polyglot bytes.
 */
export function validateSignaturePngBuffer(buffer: Buffer): ValidatedPngMetadata {
  if (!Buffer.isBuffer(buffer) || buffer.length < 67) {
    throw new BadRequestException('Uploaded signature must be a valid PNG image.');
  }
  if (buffer.length > MAX_SIGNATURE_PNG_BYTES) {
    throw new BadRequestException('Uploaded signature PNG exceeds the 2 MB maximum size limit.');
  }
  if (!buffer.subarray(0, 8).equals(PNG_MAGIC)) {
    throw new BadRequestException('Invalid PNG file signature. Only authentic PNG images are accepted.');
  }

  // First chunk must be IHDR (length = 13) with valid CRC-32
  const ihdrLen = buffer.readUInt32BE(8);
  const ihdrType = buffer.subarray(12, 16).toString('ascii');
  if (ihdrLen !== 13 || ihdrType !== 'IHDR' || buffer.length < 33) {
    throw new BadRequestException('Malformed PNG header (missing valid IHDR chunk).');
  }
  const expectedIhdrCrc = crc32(buffer.subarray(12, 29));
  const actualIhdrCrc = buffer.readUInt32BE(29);
  if (expectedIhdrCrc !== actualIhdrCrc) {
    throw new BadRequestException('Corrupted PNG header checksum (IHDR CRC mismatch).');
  }

  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  const bitDepth = buffer[24];
  const colorType = buffer[25];
  const compression = buffer[26];
  const filter = buffer[27];
  const interlace = buffer[28];

  if (
    width < MIN_SIGNATURE_PNG_WIDTH ||
    width > MAX_SIGNATURE_PNG_WIDTH ||
    height < MIN_SIGNATURE_PNG_HEIGHT ||
    height > MAX_SIGNATURE_PNG_HEIGHT
  ) {
    throw new BadRequestException(
      `Signature PNG dimensions (${width}x${height}) must be between ${MIN_SIGNATURE_PNG_WIDTH}x${MIN_SIGNATURE_PNG_HEIGHT} and ${MAX_SIGNATURE_PNG_WIDTH}x${MAX_SIGNATURE_PNG_HEIGHT} pixels.`,
    );
  }

  if (![1, 2, 4, 8, 16].includes(bitDepth) || ![0, 2, 3, 4, 6].includes(colorType)) {
    throw new BadRequestException('Unsupported PNG bit depth or color type.');
  }
  if (compression !== 0 || filter !== 0 || (interlace !== 0 && interlace !== 1)) {
    throw new BadRequestException('Invalid PNG compression, filter, or interlace metadata.');
  }

  let offset = 8;
  let hasIdat = false;
  let hasTrns = false;
  let sawIend = false;

  while (offset + 12 <= buffer.length) {
    const chunkLen = buffer.readUInt32BE(offset);
    const chunkType = buffer.subarray(offset + 4, offset + 8).toString('ascii');
    if (!/^[A-Za-z]{4}$/.test(chunkType)) {
      throw new BadRequestException('Corrupted PNG chunk structure.');
    }
    const nextOffset = offset + 12 + chunkLen;
    if (nextOffset > buffer.length) {
      throw new BadRequestException('Truncated PNG image data.');
    }
    if (chunkType === 'IDAT' && chunkLen > 0) {
      hasIdat = true;
    }
    if (chunkType === 'tRNS') {
      hasTrns = true;
    }
    offset = nextOffset;
    if (chunkType === 'IEND') {
      sawIend = true;
      break;
    }
  }

  if (!hasIdat || !sawIend || offset !== buffer.length) {
    throw new BadRequestException('Invalid or incomplete PNG stream (missing IDAT/IEND or unexpected trailing bytes).');
  }

  return {
    width,
    height,
    bitDepth,
    colorType,
    hasAlpha: colorType === 4 || colorType === 6 || hasTrns,
    byteSize: buffer.length,
  };
}

export function extractPngDataUrlBuffer(dataUrl: string): Buffer {
  const match = String(dataUrl || '').match(/^data:image\/png;base64,([A-Za-z0-9+/=]+)$/i);
  if (!match) {
    throw new BadRequestException('Uploaded signature must be a valid PNG data URL.');
  }
  return Buffer.from(match[1], 'base64');
}

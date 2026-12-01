import { BadRequestException } from '@nestjs/common';

export type InterviewFieldType =
  | 'full_name'
  | 'email'
  | 'mobile_number'
  | 'date_of_birth'
  | 'gender'
  | 'current_location'
  | 'educational_qualification'
  | 'college_university'
  | 'years_of_experience'
  | 'employment_status'
  | 'skills'
  | 'position_applied'
  | 'expected_salary'
  | 'notice_period'
  | 'resume_upload'
  | 'long_text'
  | 'short_text'
  | 'single_choice'
  | 'multiple_choice'
  | 'date'
  | 'yes_no'
  | 'custom';

export type InterviewFormStatus = 'draft' | 'published' | 'inactive' | 'closed';

export type InterviewSubmissionStatus =
  | 'New'
  | 'Reviewing'
  | 'Shortlisted'
  | 'Interview Scheduled'
  | 'Selected'
  | 'Rejected'
  | 'Archived';

export interface InterviewFormFieldDefinition {
  id: string;
  key: string;
  type: InterviewFieldType;
  label: string;
  placeholder?: string;
  help_text?: string;
  required: boolean;
  options?: string[];
  order: number;
}

export const INTERVIEW_SUBMISSION_STATUSES: InterviewSubmissionStatus[] = [
  'New',
  'Reviewing',
  'Shortlisted',
  'Interview Scheduled',
  'Selected',
  'Rejected',
  'Archived',
];

export const INTERVIEW_FORM_STATUSES: InterviewFormStatus[] = [
  'draft',
  'published',
  'inactive',
  'closed',
];

export const MAX_RESUME_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateResumeBuffer(
  buffer: Buffer,
  fileName: string,
  mimeType: string,
): { safeFileName: string; normalizedMime: string } {
  if (!buffer || buffer.length === 0) {
    throw new BadRequestException('Uploaded resume file is empty.');
  }
  if (buffer.length > MAX_RESUME_SIZE_BYTES) {
    throw new BadRequestException('Resume file size exceeds the 10 MB limit.');
  }

  const cleanName = String(fileName || 'resume.pdf')
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .slice(0, 120);
  const ext = cleanName.toLowerCase().split('.').pop() || '';
  const mime = String(mimeType || '').toLowerCase();

  // Check magic bytes
  const isPdfMagic = buffer.subarray(0, 5).toString('ascii') === '%PDF-';
  const isZipDocxMagic =
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    buffer[2] === 0x03 &&
    buffer[3] === 0x04;
  const isOleDocMagic =
    buffer.length >= 4 &&
    buffer[0] === 0xd0 &&
    buffer[1] === 0xcf &&
    buffer[2] === 0x11 &&
    buffer[3] === 0xe0;

  if (ext === 'pdf' || mime === 'application/pdf') {
    if (!isPdfMagic) {
      throw new BadRequestException('Uploaded PDF file failed magic-byte validation.');
    }
    return { safeFileName: cleanName.endsWith('.pdf') ? cleanName : `${cleanName}.pdf`, normalizedMime: 'application/pdf' };
  }

  if (
    ext === 'docx' ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  ) {
    if (!isZipDocxMagic) {
      throw new BadRequestException('Uploaded DOCX file failed magic-byte validation.');
    }
    return {
      safeFileName: cleanName.endsWith('.docx') ? cleanName : `${cleanName}.docx`,
      normalizedMime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    };
  }

  if (ext === 'doc' || mime === 'application/msword') {
    if (!isOleDocMagic) {
      throw new BadRequestException('Uploaded DOC file failed magic-byte validation.');
    }
    return { safeFileName: cleanName.endsWith('.doc') ? cleanName : `${cleanName}.doc`, normalizedMime: 'application/msword' };
  }

  throw new BadRequestException('Unsupported resume format. Only PDF, DOC, and DOCX files are accepted.');
}
